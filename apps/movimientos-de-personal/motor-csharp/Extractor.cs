using System.Numerics;
using System.Text.RegularExpressions;

namespace Lector.Core;

public sealed class ResultadoExtraccion
{
    public Dictionary<string, string> Datos { get; } = new();
    public List<string> Dudosos { get; set; } = new();
    public string Notas { get; set; } = "";
    /// <summary>De dónde sale cada dato y por qué es fiable (para mostrarlo junto al campo). No forma parte de la paridad con el Python.</summary>
    public Dictionary<string, string> Procedencia { get; } = new();
    /// <summary>Lo que el expediente no trae (L25): «dni_reverso», «numero_ss», «certificado_bancario», «documento_identidad». Aviso para quien revisa; no forma parte de la paridad con el Python.</summary>
    public List<string> Faltan { get; set; } = new();
}

/// <summary>Avisos de lo que falta en un expediente, a partir de los tipos de página y de los datos leídos.</summary>
public static class Faltantes
{
    public static List<string> Calcula(IReadOnlyList<Pagina> paginas, IReadOnlyDictionary<string, string> datos)
    {
        var f = new List<string>();
        bool Hay(string t) => paginas.Any(p => p.Tipo == t);
        // L38 (P-080): el permiso de conduccion y el resguardo de extranjeria aportan nombre, apellidos y fecha
        // de nacimiento, pero no son el documento de identidad de un alta. Se lee lo que llevan y se avisa igual
        // de que falta el DNI, el NIE o el pasaporte. Sin esto, reconocer bien el permiso (L37) TAPA el aviso y
        // el expediente parece completo sin estarlo.
        bool idPropio = Hay(Clasificador.DniAnverso) || Hay(Clasificador.DniReverso);
        bool tieneId = idPropio || Hay(Clasificador.PermisoConduccion) || Hay(Clasificador.ResolucionExtranjeria);
        if (Mejoras.L38_PermisoNoEsDocumentoIdentidad) tieneId = idPropio;
        if (!tieneId) f.Add("documento_identidad");
        else if (Hay(Clasificador.DniAnverso) && !Hay(Clasificador.DniReverso)) f.Add("dni_reverso");
        // «falta» = el expediente no trae el documento; «_ilegible» = hay documento pero no se pudo leer el dato (a mano)
        if (string.IsNullOrEmpty(datos.GetValueOrDefault("numero_ss"))) f.Add(Hay(Clasificador.SeguridadSocial) ? "numero_ss_ilegible" : "numero_ss");
        if (string.IsNullOrEmpty(datos.GetValueOrDefault("iban"))) f.Add(Hay(Clasificador.CertificadoBancario) ? "iban_ilegible" : "certificado_bancario");
        return f;
    }
}

/// <summary>
/// Reglas de extracción sobre páginas YA leídas (OCR hecho): identidad, banco, Seguridad Social, domicilio y cotejo.
/// Port de la parte lógica de <c>ocr_service.extract_from_documents</c>.
/// </summary>
public static partial class Extractor
{
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;

    public static ResultadoExtraccion Extrae(List<Pagina> paginas, Func<Pagina, List<string>>? releeBandas = null)
    {
        var datos = new Dictionary<string, string>(); var dudosos = new List<string>(); var notas = new List<string>();
        var proc = new Dictionary<string, string>();
        void Origen(string campo, Pagina? pag, string como) => proc[campo] = pag == null ? como : $"{Path.GetFileName(pag.Origen ?? "")} · {Clasificador.Describe(pag.Tipo)} · {como}";
        void SetDefault(string k, string v) { if (!datos.ContainsKey(k)) datos[k] = v; }
        List<Pagina> Para(string campo) => Clasificador.PaginasQueAportan(paginas, campo);

        var todas = paginas.SelectMany(p => p.Lineas).ToList();
        var fullText = string.Join("\n", todas);

        // ---- 2. Identidad: MRZ > permiso > resguardo > texto ----
        MrzResult? mrz = null; Pagina? paginaMrz = null; var origenesIdentidad = new List<string>();
        foreach (var pag in paginas)
        {
            if (pag.Tipo != Clasificador.DniReverso) continue;
            mrz = Mrz.ParseaDesdeTexto(pag.Lineas);
            if (mrz != null) { origenesIdentidad.Add(pag.Origen ?? ""); paginaMrz = pag; break; }
        }
        if (mrz == null && Mejoras.L11_Td3)
            foreach (var pag in paginas)
            {
                var td3 = MrzTd3.Parsea(pag.Lineas);
                if (td3 != null) { mrz = td3; origenesIdentidad.Add(pag.Origen ?? ""); paginaMrz = pag; break; }
            }
        if (mrz != null)
        {
            mrz = Mrz.RepararSeparadores(mrz, fullText);
            void Pon(string k, string? v) { if (!string.IsNullOrEmpty(v)) datos[k] = v; }
            Pon("primer_apellido", mrz.PrimerApellido); Pon("segundo_apellido", mrz.SegundoApellido); Pon("nombre", mrz.Nombre); Pon("sexo", mrz.Sexo);
            Pon("fecha_nacimiento", mrz.FechaNacimiento); Pon("nacionalidad", mrz.Nacionalidad); Pon("dni_nie", mrz.DniNie);
            Pon("numero_soporte", mrz.NumeroSoporte); Pon("validez_documento", mrz.ValidezDocumento);
            dudosos.AddRange(mrz.Dudosos);
            foreach (var c in new[] { "primer_apellido", "segundo_apellido", "nombre", "sexo", "fecha_nacimiento", "nacionalidad", "dni_nie", "numero_soporte", "validez_documento" })
                if (datos.ContainsKey(c)) Origen(c, paginaMrz, mrz.Dudosos.Contains(c) ? (mrz.Reparada && c is "primer_apellido" or "segundo_apellido" or "nombre" ? "banda MRZ con dígitos de control en las fechas; apellidos y nombre no los tienen: revisar" : c == "nacionalidad" ? "banda MRZ: el código de país no cuadra con la lista oficial, revisar" : "banda MRZ, el dígito de control NO cuadra") : "banda MRZ con dígitos de control");
            if (Mejoras.L12_Apellidos && !mrz.Dudosos.Contains("primer_apellido")) Fusion.AjustaApellidos(paginas, datos, notas);
            if (Mejoras.L29_ConfirmaNombres) Fusion.ConfirmaNombres(paginas, paginaMrz, datos, dudosos, notas);
            notas.Add(mrz.Reparada ? "Datos leídos de la banda MRZ (fechas con dígito de control; apellidos y nombre a revisar)." : "DNI/NIE leído del MRZ (con dígitos de control).");
        }
        else notas.Add("No se localizó el MRZ del DNI/NIE (revisar el anverso).");

        if (mrz == null)
        {
            foreach (var pag in Para("nombre"))
            {
                var permiso = Documentos.ParsePermisoConduccion(pag.Lineas);
                if (permiso.Count == 0) continue;
                foreach (var kv in permiso) { SetDefault(kv.Key, kv.Value); Origen(kv.Key, pag, kv.Key == "dni_nie" ? "letra de control correcta" : "texto del carné, sin dígito de control"); }
                dudosos.AddRange(permiso.Keys.Where(c => c != "dni_nie"));
                origenesIdentidad.Add(pag.Origen ?? "");
                notas.Add("Datos tomados del permiso de conducción: revisar nombre y apellidos.");
                break;
            }
        }
        if (mrz == null)
        {
            foreach (var pag in Para("nombre"))
            {
                if (pag.Tipo != Clasificador.ResolucionExtranjeria) continue;
                var res = Documentos.ParseResolucionExtranjeria(pag.Lineas);
                if (res.Count == 0) continue;
                foreach (var kv in res) { SetDefault(kv.Key, kv.Value); Origen(kv.Key, pag, kv.Key == "dni_nie" ? "letra de control correcta" : "texto del resguardo (reparto de nombre y apellidos a revisar)"); }
                dudosos.AddRange(res.Keys.Where(c => c != "dni_nie"));
                origenesIdentidad.Add(pag.Origen ?? "");
                notas.Add("Nombre tomado del resguardo de extranjería. Se ha leído de izquierda a derecha (nombre y después apellidos): revisa el reparto, sobre todo si el nombre es compuesto.");
                break;
            }
        }
        var deFusion = new HashSet<string>();
        if (Mejoras.L6_Fusion) Fusion.Aplica(paginas, datos, dudosos, notas, Origen, deFusion, mrz != null);
        if (!datos.ContainsKey("dni_nie"))
        {
            foreach (var pag in Para("dni_nie"))
            {
                var d = FindDniNieInText(pag.Lineas);
                if (d != null) { datos["dni_nie"] = d; Origen("dni_nie", pag, "letra de control correcta"); notas.Add("DNI/NIE tomado del texto (letra de control validada)."); break; }
            }
        }
        var vistos = new SortedDictionary<string, SortedSet<string>>(StringComparer.Ordinal);
        foreach (var pag in paginas)
        {
            var visto = FindDniNieInText(pag.Lineas);
            if (visto == null) continue;
            if (!vistos.TryGetValue(visto, out var set)) vistos[visto] = set = new(StringComparer.Ordinal);
            set.Add(Path.GetFileName(pag.Origen ?? ""));
        }
        if (vistos.Count > 1)
        {
            var detalle = string.Join("; ", vistos.Select(kv => $"{kv.Key} en {string.Join(", ", kv.Value.Where(x => x.Length > 0))}"));
            notas.Add($"Atención: se han visto varios números de documento ({detalle}). Comprueba que todos los archivos son del mismo candidato.");
        }

        // ---- 3. Banco ----
        var banco = Para("iban");
        foreach (var pag in banco)
        {
            var texto = string.Join("\n", pag.Lineas);
            var iban = FindIban(texto); var bic = FindBic(texto);
            if (iban != null) { datos["iban"] = iban; Origen("iban", pag, "IBAN válido (mod-97)"); notas.Add("IBAN validado (mod-97)."); }
            if (bic != null) SetDefault("swift_bic", bic);
            if (iban != null) break;
        }
        if (!datos.ContainsKey("iban") && releeBandas != null)
        {
            foreach (var pag in banco)
            {
                if (pag.Tipo != Clasificador.CertificadoBancario) continue;
                var banda = releeBandas(pag);
                if (banda.Count == 0) continue;
                var texto = string.Join("\n", banda);
                var iban = FindIban(texto); var bic = FindBic(texto);
                if (bic != null) SetDefault("swift_bic", bic);
                if (iban != null)
                {
                    datos["iban"] = iban; Origen("iban", pag, "IBAN válido (mod-97), segunda lectura por franjas");
                    pag.Lineas = pag.Lineas.Concat(banda).ToList();
                    notas.Add("IBAN validado (mod-97), leído en una segunda pasada del certificado.");
                    break;
                }
            }
        }

        // ---- 4. Seguridad Social ----
        foreach (var pag in Para("numero_ss"))
        {
            var ss = FindNuss(pag.Lineas);
            if (ss == null) continue;
            datos["numero_ss"] = ss; Origen("numero_ss", pag, Nuss.EsValido(ss) ? "dígito de control correcto" : "el dígito de control NO cuadra");
            if (Nuss.EsValido(ss)) notas.Add("Nº Seguridad Social validado (dígito de control).");
            else { dudosos.Add("numero_ss"); notas.Add("Nº Seguridad Social: el dígito de control NO cuadra, compruébalo contra el documento."); }
            break;
        }

        // L28: página de la Seguridad Social sin número legible → segunda lectura por franjas ampliadas. Solo se acepta con dígito de control correcto (mod 97).
        if (Mejoras.L28_NussRelee && !datos.ContainsKey("numero_ss") && releeBandas != null)
        {
            foreach (var pag in Para("numero_ss"))
            {
                if (pag.Tipo != Clasificador.SeguridadSocial && !(pag.Tipo == Clasificador.Desconocido && pag.Lineas.Count <= 20)) continue;   // también tarjetas cortas sin clasificar (p. ej. tarjeta sanitaria)
                var banda = releeBandas(pag);
                if (banda.Count == 0) continue;
                var texto = string.Join(" ", pag.Lineas.Concat(banda));
                string? hallado = null;
                // solo un número de exactamente 12 cifras (2+8+2, con o sin separadores) y que el texto hable de afiliación: un hueco de 12 cifras cualquiera cuadra por azar el 1 % de las veces
                foreach (Match m in Regex.Matches(texto, @"(?<!\d)\d{2}[\s/\-.]?\d{8}[\s/\-.]?\d{2}(?!\d)"))
                {
                    var digs = Regex.Replace(m.Value, @"\D", "");
                    if (Nuss.EsValido(digs) && Nuss.ProvinciaPlausible(digs)) { hallado = digs; break; }
                }
                if (hallado == null) continue;
                datos["numero_ss"] = hallado; Origen("numero_ss", pag, "dígito de control correcto, segunda lectura por franjas");
                notas.Add("Nº Seguridad Social validado (dígito de control), leído en una segunda pasada.");
                break;
            }
        }

        // L36: el nº de afiliación solo está en un recorte de nómina. Allí la etiqueta y el número van en líneas
        // distintas, así que FindNuss (que exige el número pegado a la etiqueta) y L28 (que descarta las nóminas)
        // no llegan. FindNussSuelto busca el número solo y solo lo da si cuadra el dígito de control (mod 97),
        // la provincia es plausible y en la página no hay más de un candidato válido. Sin dígito de control esto
        // sería un error silencioso: una nómina trae otras rachas largas de cifras.
        // Se limita a las páginas de nómina a propósito: en una página de la Seguridad Social ese hueco ya lo cubre L28.
        if (Mejoras.L36_NominaAportaSs && !datos.ContainsKey("numero_ss"))
        {
            foreach (var pag in Para("numero_ss"))
            {
                if (pag.Tipo != Clasificador.Nomina) continue;
                var suelto = FindNussSuelto(pag.Lineas);
                if (suelto == null) continue;
                datos["numero_ss"] = suelto;
                Origen("numero_ss", pag, "dígito de control correcto, leído en la nómina (no hay documento de la Seguridad Social)");
                notas.Add("Nº Seguridad Social validado (dígito de control), leído en la nómina: el expediente no trae el documento de la Seguridad Social.");
                break;
            }
        }

        // L43: «sexo» y «validez_documento» salían SOLO de la MRZ, que está en el reverso. Un expediente que
        // trae el anverso y no el reverso los perdía los dos, y sin validez tampoco hay estado de caducidad:
        // tres campos vacíos de golpe. El anverso los lleva impresos con su rótulo. Van marcados a revisar:
        // esto es texto leído por OCR, sin los dígitos de control que respaldan a la MRZ.
        if (Mejoras.L43_SexoYValidezDelAnverso && !datos.ContainsKey("sexo"))
            foreach (var pag in Para("sexo"))
            {
                var sx = FindSexoAnverso(pag.Lineas);
                if (sx == null) continue;
                datos["sexo"] = sx;
                dudosos.Add("sexo");
                Origen("sexo", pag, "leído del rótulo del anverso (el expediente no trae la zona de lectura mecánica): revisar");
                break;
            }
        if (Mejoras.L43_SexoYValidezDelAnverso && !datos.ContainsKey("validez_documento"))
            foreach (var pag in Para("validez_documento"))
            {
                var vd = FindValidezAnverso(pag.Lineas, datos.GetValueOrDefault("fecha_nacimiento"));
                if (vd == null) continue;
                datos["validez_documento"] = vd;
                dudosos.Add("validez_documento");
                Origen("validez_documento", pag, "leída del rótulo del anverso (el expediente no trae la zona de lectura mecánica): revisar");
                notas.Add("Fecha de validez leída del rótulo del anverso, no de la zona de lectura mecánica: compruébala antes de fiarte del estado de caducidad.");
                break;
            }

        // ---- 5. Domicilio ----
        Func<string, bool> esProvincia = t => Geo.NormalizaProvincia(t).validada;
        var direccion = new Dictionary<string, string>();
        Pagina? paginaDom = null;
        foreach (var pag in Para("domicilio"))
        {
            if (Mejoras.L15_SinBasura && MrzTd3.Parsea(pag.Lineas) != null) continue;   // L15: el pasaporte no lleva domicilio
            direccion = Domicilio.Extrae(pag, esProvincia);
            if (Mejoras.L15_SinBasura) QuitaBasura(direccion);
            if (direccion.Count > 0) { paginaDom = pag; break; }
        }
        // L31 (5C): ninguna página dio domicilio (etiqueta no leída por foto oscura o pequeña) → releer cada reverso por franjas ampliadas.
        // Solo se acepta si la lectura valida al menos 2 de provincia / población / código postal con los listados oficiales.
        if (Mejoras.L31_DomicilioFranjas && direccion.Count == 0 && releeBandas != null)
        {
            foreach (var pag in Para("domicilio"))
            {
                if (pag.Tipo != Clasificador.DniReverso || MrzTd3.Parsea(pag.Lineas) != null) continue;
                var banda = releeBandas(pag);
                if (banda.Count == 0) continue;
                var pag2 = new Pagina { Origen = pag.Origen, Tipo = pag.Tipo, Cajas = pag.Cajas, Lineas = banda };
                var dirB = Domicilio.Extrae(pag2, esProvincia);
                if (Mejoras.L15_SinBasura) QuitaBasura(dirB);
                int valida = (dirB.TryGetValue("provincia", out var pr0) && Geo.NormalizaProvincia(pr0).validada ? 1 : 0)
                    + (dirB.TryGetValue("poblacion", out var po0) && Geo.NormalizaPoblacion(po0).validada ? 1 : 0)
                    + (dirB.TryGetValue("codigo_postal", out var c00) && Geo.PorCp(c00).Count > 0 ? 1 : 0);
                if (dirB.Count > 0 && valida >= 2) { direccion = dirB; paginaDom = pag; notas.Add("Domicilio leído en una segunda pasada por franjas ampliadas (la primera no encontró la dirección)."); break; }
            }
        }
        // L4: si el domicilio no valida con los listados oficiales, se relee la página por franjas ampliadas y se queda la lectura que valide mejor
        if (Mejoras.L4_Franjas && paginaDom != null && releeBandas != null && paginaDom.Tipo is Clasificador.DniReverso or Clasificador.DniAnverso)
        {
            int Puntua(Dictionary<string, string> d) =>
                (d.TryGetValue("provincia", out var pr) && Geo.NormalizaProvincia(pr).validada ? 1 : 0)
                + (d.TryGetValue("poblacion", out var po) && Geo.NormalizaPoblacion(po).validada ? 1 : 0)
                + (d.TryGetValue("codigo_postal", out var c0) && Geo.PorCp(c0).Count > 0 ? 1 : 0);
            if (Puntua(direccion) < 2)
            {
                var banda = releeBandas(paginaDom);
                if (banda.Count > 0)
                {
                    var pag2 = new Pagina { Origen = paginaDom.Origen, Tipo = paginaDom.Tipo, Cajas = paginaDom.Cajas, Lineas = banda };
                    var dirB = Domicilio.Extrae(pag2, esProvincia);
                    if (Puntua(dirB) > Puntua(direccion)) { direccion = dirB; notas.Add("Domicilio releído por franjas ampliadas (la primera lectura no validaba con los listados oficiales)."); }
                }
            }
        }
        // L35 (5C): el expediente no trae el reverso del documento de identidad, pero sí un volante de empadronamiento
        // (con domicilio, población, provincia y a veces CP). Si NINGUNA página dio dirección, se lee la del volante.
        // Nunca pisa un domicilio ya leído. Exige al menos 2 de provincia / población / CP validados con los listados oficiales.
        // Todo lo que salga de aquí se marca a revisar más abajo (el empadronamiento no es un documento de identidad).
        bool deEmpadronamiento = false;
        if (Mejoras.L35_DomicilioEmpadronamiento && direccion.Count == 0)
        {
            foreach (var pag in paginas)
            {
                if (pag.Tipo != Clasificador.Empadronamiento || MrzTd3.Parsea(pag.Lineas) != null) continue;
                // El volante del Padró es una rejilla de etiqueta y valor, no el reverso de un DNI: las etiquetas que
                // busca ExtraeDeLineas no están y el OCR devuelve etiqueta y valor en líneas distintas. ExtraeEmpadronamiento
                // empareja por geometría. Si no reconoce la hoja, se prueba el lector normal.
                var dirE = Domicilio.ExtraeEmpadronamiento(pag, esProvincia);
                if (dirE.Count == 0) dirE = Domicilio.Extrae(pag, esProvincia);
                if (Mejoras.L15_SinBasura) QuitaBasura(dirE);
                int validaE = (dirE.TryGetValue("provincia", out var prE) && Geo.NormalizaProvincia(prE).validada ? 1 : 0)
                    + (dirE.TryGetValue("poblacion", out var poE) && Geo.NormalizaPoblacion(poE).validada ? 1 : 0)
                    + (dirE.TryGetValue("codigo_postal", out var cpE) && Geo.PorCp(cpE).Count > 0 ? 1 : 0);
                if (dirE.Count == 0 || validaE < 2) continue;
                direccion = dirE; paginaDom = pag; deEmpadronamiento = true;
                notas.Add("El domicilio sale del volante de empadronamiento porque el expediente no trae el reverso del documento de identidad: compruébalo, puede no estar actualizado.");
                break;
            }
        }
        direccion.TryGetValue("codigo_postal", out var cp);
        var geoCp = cp != null ? Geo.PorCp(cp) : new Dictionary<string, string>();

        string? provDni = null; bool provDniOk = false;
        if (direccion.TryGetValue("provincia", out var pv)) (provDni, provDniOk) = Geo.NormalizaProvincia(pv);
        geoCp.TryGetValue("provincia", out var provCp);
        string? provincia; bool provOk;
        if (!string.IsNullOrEmpty(provCp)) { provincia = provCp; provOk = true; } else { provincia = provDni; provOk = provDniOk; }

        bool pobPreviaOk = false;
        if (direccion.TryGetValue("poblacion", out var pb)) pobPreviaOk = Geo.NormalizaPoblacion(pb).validada;
        if (!string.IsNullOrEmpty(provincia) && provOk && !pobPreviaOk && geoCp.Count == 0) provOk = false;
        if (!string.IsNullOrEmpty(provincia)) { datos["provincia"] = provincia; if (!provOk) dudosos.Add("provincia"); Origen("provincia", paginaDom, provOk ? (!string.IsNullOrEmpty(provCp) ? "deducida del código postal (listado oficial)" : "casada con las provincias oficiales") : "sin validar con el listado oficial"); }

        string? poblacion = null; bool pobOk = false;
        if (direccion.TryGetValue("poblacion", out var pb2)) (poblacion, pobOk) = Geo.NormalizaPoblacion(pb2);
        if (!pobOk && geoCp.TryGetValue("poblacion", out var pCp) && pCp.Length > 0) { poblacion = pCp; pobOk = true; }
        if (!string.IsNullOrEmpty(poblacion)) { datos["poblacion"] = poblacion; if (!pobOk) dudosos.Add("poblacion"); Origen("poblacion", paginaDom, pobOk ? "validada con el listado oficial de municipios" : "sin validar con el listado oficial"); }

        if (cp != null && !datos.ContainsKey("codigo_postal")) { datos["codigo_postal"] = cp; Origen("codigo_postal", paginaDom, geoCp.Count > 0 ? "existe en el listado oficial" : "no está en el listado oficial"); if (geoCp.Count == 0) dudosos.Add("codigo_postal"); }
        if (!datos.ContainsKey("codigo_postal") && pobOk && !string.IsNullOrEmpty(poblacion))
        {
            var deducido = Geo.CpUnico(poblacion, provincia);
            // L34: el CP deducido del municipio no se ha leído en ningún documento del expediente → a revisar.
            if (deducido != null) { datos["codigo_postal"] = deducido; if (Mejoras.L34_CpDeducidoARevisar) dudosos.Add("codigo_postal"); Origen("codigo_postal", null, $"deducido de {poblacion} (único del municipio){(Mejoras.L34_CpDeducidoARevisar ? ": revisar" : "")}"); notas.Add($"Código postal deducido de {poblacion} (único del municipio)."); }
        }
        if (!datos.ContainsKey("codigo_postal")) notas.Add("Código postal: rellenar a mano.");

        Correccion? calleDni = null;   // L40: la lectura del DNI, ya corregida, para cotejarla más abajo
        List<string> cpsDom = new();
        if (direccion.TryGetValue("domicilio", out var dom) && dom.Length > 0)
        {
            List<string> cps = new();
            if (datos.TryGetValue("codigo_postal", out var cpd)) cps.Add(cpd);
            else if (pobOk && !string.IsNullOrEmpty(poblacion)) cps = Geo.CpsDePoblacion(poblacion, provincia);
            var calle = Callejero.Corregir(dom, cps);
            calleDni = calle; cpsDom = cps;
            // L40: el callejero comprueba la CALLE, nunca el portal, el piso ni la puerta. Decir «validado con el
            // callejero oficial del INE» a secas sellaba como cierto un número que no ha comprobado nadie, y de ahí
            // salen los errores silenciosos de domicilio. Con una sola fuente no se marca en amarillo (sería amarillo
            // en casi todos), pero el origen dice la verdad de qué se ha comprobado.
            string origenCalle = calle.Validada
                ? (calle.Cambiada ? "corregido con el callejero oficial del INE" : "validado con el callejero oficial del INE")
                  + (calle.RestoSinContrastar ? " (la calle; el número y el piso no los comprueba el callejero)" : "")
                : "texto libre, sin contrastar";
            datos["domicilio"] = calle.Texto; Origen("domicilio", paginaDom, origenCalle);
            if (calle.Validada)
                notas.Add(calle.Cambiada ? $"Domicilio corregido con el callejero oficial (se leyó «{dom}»)." : "Domicilio validado con el callejero oficial.");
            else
            {
                dudosos.Add("domicilio");
                if (cps.Count == 0) notas.Add("Domicilio (calle): revisar (sin código postal no se puede contrastar con el callejero).");
                else if (!Callejero.Disponible()) notas.Add("Domicilio (calle): revisar (texto libre).");
                else notas.Add("Domicilio (calle): revisar, no se encontró esa vía en el callejero del código postal.");
            }
        }
        if (Environment.GetEnvironmentVariable("LECTOR_DEBUG") == "1") Console.Error.WriteLine($"[dom] cp={datos.ContainsKey("codigo_postal")} dom={datos.ContainsKey("domicilio")} pobOk={pobOk} provOk={provOk} calleValida={(direccion.ContainsKey("domicilio") ? "?" : "-")}");
        // L42: el cruce de población, provincia y calle. Comprueba además que el callejero cubra ese municipio
        // y que la provincia leída sea la del municipio, cosa que L9 no hace. Dejo fuera la vía «calle-provincia»:
        // sin municipio leído es la más floja y cuesta ~300 ms. Va ANTES y FUERA del «if» de L9, porque L9 está
        // apagada y colgarla de ella la dejaba sin ejecutar nunca (medido: L42 no movía una sola casilla).
        if (Mejoras.L42_CpPorCombinacion && !datos.ContainsKey("codigo_postal")
            && datos.TryGetValue("domicilio", out var domComb) && pobOk && !string.IsNullOrEmpty(poblacion))
        {
            var comb = Geo.CpPorCombinacion(poblacion, provincia, domComb);
            if (comb != null && comb.Via != "calle-provincia")
            {
                datos["codigo_postal"] = comb.Cp;
                dudosos.Add("codigo_postal");   // un código postal deducido va a revisar siempre, no depende de L34
                Origen("codigo_postal", null, comb.Explicacion + ": revisar");
                notas.Remove("Código postal: rellenar a mano.");
                notas.Add($"Código postal {comb.Cp}: {comb.Explicacion}. Compruébalo.");
            }
        }
        if (Mejoras.L9_CpPorCalle && !datos.ContainsKey("codigo_postal") && datos.TryGetValue("domicilio", out var domFinal) && pobOk && !string.IsNullOrEmpty(poblacion))
        {
            var cpVia = Callejero.CpDeVia(domFinal, Geo.CpsDePoblacion(poblacion, provincia));
            if (cpVia != null)
            {
                datos["codigo_postal"] = cpVia; dudosos.Add("codigo_postal"); Origen("codigo_postal", null, $"deducido de la calle en el callejero oficial (solo existe en el {cpVia} de {poblacion}): revisar");
                notas.Remove("Código postal: rellenar a mano."); notas.Add($"Código postal {cpVia} deducido de la calle (única en ese código postal del municipio): compruébalo.");
            }
        }
        // L35: todo lo rellenado desde el volante de empadronamiento va a revisar y lo dice en su origen.
        if (deEmpadronamiento)
            foreach (var campo in new[] { "domicilio", "poblacion", "provincia", "codigo_postal" })
                if (datos.ContainsKey(campo))
                {
                    if (!dudosos.Contains(campo)) dudosos.Add(campo);
                    proc[campo] = (proc.TryGetValue(campo, out var antes) ? antes : "") + " · domicilio del volante de empadronamiento: revisar";
                }
        if (pobOk || provOk) notas.Add("Población/provincia validadas con el listado oficial.");
        if (!(direccion.TryGetValue("domicilio", out var d2) && d2.Length > 0) && string.IsNullOrEmpty(poblacion) && string.IsNullOrEmpty(provincia))
            notas.Add("Domicilio/población/provincia: rellenar a mano.");

        // L32 (5C): domicilio de otros documentos (empadronamiento, resolución, certificado...) cotejado con el del DNI.
        // Coincide (código postal o población validados) → se anota la confirmación; difiere → domicilio y CP a revisar. Nunca rellena ni cambia el dato.
        if (Mejoras.L32_DomicilioOtrosDocs && datos.ContainsKey("codigo_postal") && !dudosos.Contains("codigo_postal"))
        {
            bool confirma = false, difiere = false;
            foreach (var pag in paginas)
            {
                if (pag.Tipo is Clasificador.DniReverso or Clasificador.DniAnverso or Clasificador.PermisoConduccion) continue;
                if (MrzTd3.Parsea(pag.Lineas) != null) continue;
                var plano = Texto.Mayus(string.Join(" ", pag.Lineas)).Replace(" ", "");
                if (!plano.Contains("DOMICILI") && !plano.Contains("EMPADRON")) continue;
                var otra = Domicilio.Extrae(pag, esProvincia);
                QuitaBasura(otra);
                string? cpO = otra.TryGetValue("codigo_postal", out var c1) && Geo.PorCp(c1).Count > 0 ? c1 : null;
                string? pobO = otra.TryGetValue("poblacion", out var p1) && Geo.NormalizaPoblacion(p1).validada ? Geo.NormalizaPoblacion(p1).nombre : null;
                if (cpO != null) { if (cpO == datos["codigo_postal"]) confirma = true; else difiere = true; }
                else if (pobO != null && datos.TryGetValue("poblacion", out var pDni) && !dudosos.Contains("poblacion"))
                { if (string.Equals(pobO, pDni, StringComparison.OrdinalIgnoreCase)) confirma = true; else difiere = true; }
            }
            if (difiere)
            {
                if (!dudosos.Contains("domicilio") && datos.ContainsKey("domicilio")) dudosos.Add("domicilio");
                dudosos.Add("codigo_postal");
                notas.Add("El domicilio de otro documento del expediente no coincide con el del DNI: revisar cuál es el vigente.");
            }
            else if (confirma) notas.Add("Domicilio confirmado con otro documento del expediente.");
        }

        // L40: el domicilio cotejado ENTERO entre documentos. L32 compara el código postal y la población, pero
        // la calle, el número, el piso y la puerta no los compara nadie: el callejero valida la vía y nada más.
        // Dos papeles independientes que dicen lo mismo son la única prueba dura que existe sobre un número de
        // portal. Esto no rellena el campo si no había: solo confirma el que hay, o avisa de que no cuadran.
        if (Mejoras.L40_DomicilioCotejado && calleDni != null && datos.ContainsKey("domicilio"))
        {
            var lecturas = new List<CotejoDomicilio.Lectura>
                { new(calleDni.Texto, paginaDom?.Tipo ?? "", calleDni.Validada) };
            foreach (var pag in paginas)
            {
                if (pag == paginaDom) continue;
                if (pag.Tipo is Clasificador.DniAnverso or Clasificador.PermisoConduccion) continue;
                if (MrzTd3.Parsea(pag.Lineas) != null) continue;        // el pasaporte no lleva domicilio
                // Sin esto se cotejaba contra cualquier página: el certificado bancario trae la dirección de la
                // SUCURSAL, que por supuesto no coincide, y marcaba en amarillo domicilios que estaban bien.
                var planoDom = Texto.Mayus(string.Join(" ", pag.Lineas)).Replace(" ", "");
                if (!planoDom.Contains("DOMICILI") && !planoDom.Contains("EMPADRON")) continue;
                if (planoDom.Contains("DOMICILIOSOCIAL") || planoDom.Contains("DOMICILIDELAENTITAT")
                    || planoDom.Contains("DOMICILIODELAENTIDAD") || planoDom.Contains("DOMICILIOFISCAL")) continue;
                var otraDir = Domicilio.Extrae(pag, esProvincia);
                QuitaBasura(otraDir);
                if (!otraDir.TryGetValue("domicilio", out var otroDom) || otroDom.Length == 0) continue;
                var c2 = Callejero.Corregir(otroDom, cpsDom);
                lecturas.Add(new CotejoDomicilio.Lectura(c2.Texto, pag.Tipo ?? "", c2.Validada));
            }
            if (lecturas.Count > 1)
            {
                var cot = CotejoDomicilio.Cotejar(lecturas);
                datos["domicilio"] = cot.Texto;
                if (cot.ARevisar) { if (!dudosos.Contains("domicilio")) dudosos.Add("domicilio"); }
                else dudosos = dudosos.Where(d => d != "domicilio").ToList();   // dos documentos coincidiendo es prueba dura
                proc["domicilio"] = (proc.TryGetValue("domicilio", out var antesDom) ? antesDom + " · " : "")
                    + (cot.ARevisar ? $"cotejado con {cot.Fuentes} lecturas: revisar" : $"confirmado por {cot.Fuentes} lecturas");
                if (cot.Motivo.Length > 0) notas.Add(cot.Motivo);
            }
        }

        // ---- 7. Cotejo ----
        var ident = datos.ToDictionary(kv => kv.Key, kv => (string?)kv.Value);
        var confirmaciones = Cotejo.Buscar(ident, paginas, origenesIdentidad);
        if (confirmaciones.Count > 0)
        {
            var confirmables = new[] { "primer_apellido", "segundo_apellido", "nombre" }.Where(c => dudosos.Contains(c) && !deFusion.Contains(c)).ToList();
            var quien = string.Join(", ", confirmaciones.Where(c => c.Origen.Length > 0).Select(c => Path.GetFileName(c.Origen)).Distinct().OrderBy(x => x, StringComparer.Ordinal));
            if (confirmables.Count > 0)
            {
                dudosos = dudosos.Where(d => !confirmables.Contains(d)).ToList();
                notas.Add($"Nombre y apellidos confirmados por otro documento con el mismo DNI/NIE ({quien}): ya no hace falta cotejarlos a mano.");
            }
            else notas.Add($"Identidad confirmada también por {quien}.");
            if (confirmaciones.Any(c => c.Tipo == Clasificador.CertificadoBancario) && datos.ContainsKey("iban"))
                notas.Add("La cuenta bancaria está a nombre del candidato (el certificado lleva su mismo DNI/NIE).");
        }

        var r = new ResultadoExtraccion();
        foreach (var kv in datos) { var v = Normaliza(kv.Key, kv.Value); if (v.Length > 0) r.Datos[kv.Key] = v; }
        r.Dudosos = dudosos.Distinct().OrderBy(x => x, StringComparer.Ordinal).ToList();
        r.Notas = string.Join(" ", notas);
        foreach (var kv in proc) if (r.Datos.ContainsKey(kv.Key)) r.Procedencia[kv.Key] = kv.Value;
        return r;
    }
}
