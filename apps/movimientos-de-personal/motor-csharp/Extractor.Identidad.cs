using System.Text.RegularExpressions;
namespace Lector.Core;

public static partial class Extractor
{
    static readonly string[] CamposDeIdentidad =
        { "primer_apellido", "segundo_apellido", "nombre", "sexo", "fecha_nacimiento", "nacionalidad", "dni_nie", "numero_soporte", "validez_documento" };

    /// <summary>Identidad: banda MRZ del DNI/NIE o del pasaporte > permiso de conducción > resguardo de extranjería > texto de los demás papeles.</summary>
    static void LeeIdentidad(Contexto c)
    {
        var (mrz, paginaMrz, pasaporteSinConfirmar) = BuscaLaBanda(c);
        if (mrz != null) mrz = TomaLaBanda(c, mrz, paginaMrz, pasaporteSinConfirmar);
        else c.Notas.Add("No se localizó el MRZ del DNI/NIE (revisar el anverso).");

        if (mrz == null) { TomaDelPermiso(c); TomaDelResguardo(c); }
        CompletaConLosDemasPapeles(c, mrz);
        TomaElDniDelTexto(c);
        AvisaSiHayVariosDocumentos(c);
    }

    /// <summary>La banda del reverso del DNI/NIE (TD1); si no hay, la del pasaporte (TD3) que no sea de otra persona (L77a).</summary>
    static (MrzResult? mrz, Pagina? pagina, bool sinConfirmar) BuscaLaBanda(Contexto c)
    {
        foreach (var pag in c.Paginas)
        {
            if (pag.Tipo != Clasificador.DniReverso) continue;
            var td1 = Mrz.ParseaDesdeTexto(pag.Lineas);
            if (td1 != null) { c.OrigenesIdentidad.Add(pag.Origen ?? ""); return (td1, pag, false); }
        }
        if (!Mejoras.L11_Td3) return (null, null, false);
        foreach (var pag in c.Paginas)
        {
            var td3 = MrzTd3.Parsea(pag.Lineas) ?? (Mejoras.L73_Td3SinRelleno ? MrzTd3.Parsea(pag.Alternativa().Lineas) : null);
            if (td3 == null && Mejoras.L87_Td3ConElPrincipioPerdido) td3 = MrzTd3.Parsea(pag.Lineas, true) ?? MrzTd3.Parsea(pag.Alternativa().Lineas, true);   // L87: último recurso
            if (td3 == null) continue;
            // L86: la línea de nombres no se leyó: se repara con las cifras por letras y con lo impreso en la página (los datos ya van a revisar: la línea no tiene dígitos de control).
            if (Mejoras.L86_NombresDeLaBandaReparados && string.IsNullOrEmpty(td3.PrimerApellido) && string.IsNullOrEmpty(td3.Nombre) && Td3Parcial.Nombres(pag) is { } nombres)
                (td3.PrimerApellido, td3.SegundoApellido, td3.Nombre) = nombres;
            var conElAnverso = DatosDelPasaporte.ComparaConElAnverso(td3, c.Paginas);
            if (conElAnverso == DatosDelPasaporte.ConElAnverso.OtraPersona)
            {
                c.Notas.Add($"Un pasaporte del expediente ({Path.GetFileName(pag.Origen ?? "")}) parece de otra persona que el anverso del DNI/NIE: no se toma.");
                continue;
            }
            c.OrigenesIdentidad.Add(pag.Origen ?? "");
            return (td3, pag, conElAnverso == DatosDelPasaporte.ConElAnverso.Dudoso);
        }
        return (null, null, false);
    }

    /// <summary>Vuelca la banda a los campos de identidad y dice, campo a campo, qué respalda cada uno. Devuelve la banda con los separadores reparados: es la que usan los pasos siguientes.</summary>
    static MrzResult TomaLaBanda(Contexto c, MrzResult mrz, Pagina? paginaMrz, bool pasaporteSinConfirmar)
    {
        var todo = string.Join("\n", c.Paginas.SelectMany(p => p.Lineas));
        mrz = Mrz.RepararSeparadores(mrz, todo);
        void Pon(string k, string? v) { if (!string.IsNullOrEmpty(v)) c.Datos[k] = v; }
        Pon("primer_apellido", mrz.PrimerApellido); Pon("segundo_apellido", mrz.SegundoApellido); Pon("nombre", mrz.Nombre); Pon("sexo", mrz.Sexo);
        Pon("fecha_nacimiento", mrz.FechaNacimiento); Pon("nacionalidad", mrz.Nacionalidad); Pon("dni_nie", mrz.DniNie);
        Pon("numero_soporte", mrz.NumeroSoporte); Pon("validez_documento", mrz.ValidezDocumento);
        c.Dudosos.AddRange(mrz.Dudosos);
        foreach (var campo in CamposDeIdentidad)
            if (c.Datos.ContainsKey(campo)) c.Origen(campo, paginaMrz, QueRespaldaAlCampo(mrz, campo));
        if (pasaporteSinConfirmar)   // L77a: el anverso del DNI trae otro nacimiento y no hay apellidos con que comparar: no se sabe de quién es el pasaporte
        {
            foreach (var campo in c.Datos.Keys.Where(k => k != "dni_nie").ToList()) { c.ARevisar(campo); c.Proc[campo] = c.Proc.GetValueOrDefault(campo, "") + " · el anverso del DNI/NIE trae otro nacimiento: revisar"; }
            c.Notas.Add("El nacimiento impreso en el anverso del DNI/NIE no coincide con el del pasaporte: revisa que sea de la misma persona.");
        }
        if (Mejoras.L91b_BandaConElPrincipioTapado && !mrz.EsTd3 && paginaMrz != null && BandaMrz.TerceraLineaTapada(paginaMrz))
        {
            // L91b: el principio de la línea 3 no se ve: lo que queda («MUESTRA<<ANA») parece un nombre entero y no lo es. Ni apellidos ni nombre son de fiar.
            c.NombresTapados = true;
            foreach (var campo in new[] { "primer_apellido", "segundo_apellido", "nombre" }) if (c.Datos.ContainsKey(campo)) c.ARevisar(campo);
            c.Notas.Add("La tercera línea de la banda MRZ empieza más a la derecha que las otras: le falta el principio. Revisa los apellidos.");
        }
        if (Mejoras.L99_SoporteConLasDosLecturas && paginaMrz != null && c.Datos.ContainsKey("numero_soporte") && !c.Dudosos.Contains("numero_soporte") && LasDosLecturasDifierenEnElSoporte(paginaMrz, mrz))
        {
            c.ARevisar("numero_soporte");
            c.Notas.Add("Los dos reconocedores leen distinto el número de soporte de la banda: revísalo.");
        }
        if (Mejoras.L12_Apellidos && !mrz.Dudosos.Contains("primer_apellido")) Fusion.AjustaApellidos(c.Paginas, c.Datos, c.Notas);
        if (Mejoras.L29_ConfirmaNombres) Fusion.ConfirmaNombres(c.Paginas, paginaMrz, c.Datos, c.Dudosos, c.Notas);
        c.Notas.Add(mrz.Reparada ? "Datos leídos de la banda MRZ (fechas con dígito de control; apellidos y nombre a revisar)." : "DNI/NIE leído del MRZ (con dígitos de control).");
        return mrz;
    }

    /// <summary>
    /// L99: el control del número de soporte no ve una letra por la cifra que vale lo mismo módulo 10 (6/G, 1/L, 3/D, 5/F, P/F...). La otra lectura de la misma banda, hecha por
    /// otro reconocedor, se equivoca en sitios distintos: si también cuadra su control y da otro número, uno de los dos está mal y no se sabe cuál.
    /// </summary>
    static bool LasDosLecturasDifierenEnElSoporte(Pagina pag, MrzResult mrz)
    {
        if (!pag.Cajas.Any(x => x.TieneSegundaLectura)) return false;
        var lineas = pag.Alternativa().Lineas;
        var otra = mrz.EsTd3 ? MrzTd3.Parsea(lineas) : Mrz.ParseaDesdeTexto(lineas);
        return otra?.NumeroSoporte != null && !otra.Dudosos.Contains("numero_soporte") && otra.NumeroSoporte != mrz.NumeroSoporte;
    }

    static string QueRespaldaAlCampo(MrzResult mrz, string campo)
    {
        if (!mrz.Dudosos.Contains(campo)) return "banda MRZ con dígitos de control";
        if (mrz.Reparada && campo is "primer_apellido" or "segundo_apellido" or "nombre") return "banda MRZ con dígitos de control en las fechas; apellidos y nombre no los tienen: revisar";
        return campo == "nacionalidad" ? "banda MRZ: el código de país no cuadra con la lista oficial, revisar" : "banda MRZ, el dígito de control NO cuadra";
    }

    /// <summary>Sin banda: el permiso de conducción da nombre, apellidos y nacimiento, todo a revisar (no lleva dígitos de control).</summary>
    static void TomaDelPermiso(Contexto c)
    {
        foreach (var pag in c.Para("nombre"))
        {
            var permiso = Documentos.ParsePermisoConduccion(pag.Lineas);
            if (permiso.Count == 0) continue;
            foreach (var kv in permiso) { c.SetDefault(kv.Key, kv.Value); c.Origen(kv.Key, pag, kv.Key == "dni_nie" ? "letra de control correcta" : "texto del carné, sin dígito de control"); }
            c.Dudosos.AddRange(permiso.Keys.Where(k => k != "dni_nie"));
            c.OrigenesIdentidad.Add(pag.Origen ?? "");
            c.Notas.Add("Datos tomados del permiso de conducción: revisar nombre y apellidos.");
            break;
        }
    }

    /// <summary>Sin banda: el resguardo de extranjería. Se lee de izquierda a derecha, así que el reparto de nombre y apellidos va a revisar.</summary>
    static void TomaDelResguardo(Contexto c)
    {
        foreach (var pag in c.Para("nombre"))
        {
            if (pag.Tipo != Clasificador.ResolucionExtranjeria) continue;
            var res = Documentos.ParseResolucionExtranjeria(pag.Lineas);
            if (res.Count == 0) continue;
            foreach (var kv in res) { c.SetDefault(kv.Key, kv.Value); c.Origen(kv.Key, pag, kv.Key == "dni_nie" ? "letra de control correcta" : "texto del resguardo (reparto de nombre y apellidos a revisar)"); }
            c.Dudosos.AddRange(res.Keys.Where(k => k != "dni_nie"));
            c.OrigenesIdentidad.Add(pag.Origen ?? "");
            c.Notas.Add("Nombre tomado del resguardo de extranjería. Se ha leído de izquierda a derecha (nombre y después apellidos): revisa el reparto, sobre todo si el nombre es compuesto.");
            break;
        }
    }

    /// <summary>Lo que la banda no dio (o no pudo dar): anverso, pasaporte por rótulos, certificado de NIE. Cada paso solo rellena lo que falta.</summary>
    static void CompletaConLosDemasPapeles(Contexto c, MrzResult? mrz)
    {
        if (Mejoras.L6_Fusion) Fusion.Aplica(c.Paginas, c.Datos, c.Dudosos, c.Notas, c.Origen, c.DeFusion, mrz != null);
        if (Mejoras.L101_NacimientoBajoSuRotulo) DatosDelAnverso.NacimientoBajoSuRotulo(c.Paginas, c.Datos, c.Dudosos, c.DeFusion, c.Notas, c.Origen);
        if (Mejoras.L64_RepartoDeNombres && mrz != null) DatosDelAnverso.RepartoDeNombres(c.Paginas, mrz, c.Datos, c.Dudosos, c.Notas, c.Origen, c.OrigenesIdentidad);
        if (Mejoras.L102_NombreImpresoSobreLaBanda && mrz != null) DatosDelAnverso.NombreImpresoSobreLaBanda(c.Paginas, mrz, c.Datos, c.Dudosos, c.Notas, c.Origen, c.OrigenesIdentidad);
        if (Mejoras.L63_AnversoPorPosicion) DatosDelAnverso.CompletaPorPosicion(c.Paginas, mrz, c.Datos, c.Dudosos, c.Notas, c.Origen);
        if (Mejoras.L74_PasaportePorRotulos) DatosDelPasaporte.Completa(c.Paginas, mrz, c.Datos, c.Dudosos, c.Notas, c.Origen, c.OrigenesIdentidad);
        if (Mejoras.L76d_CertificadoNie) DatosDelCertificadoNie.Completa(c.Paginas, c.Datos, c.Dudosos, c.Notas, c.Origen, c.OrigenesIdentidad, c.DeFusion);
    }

    /// <summary>
    /// Último recurso para el número: uno con letra de control correcta escrito en cualquier página. L95: la letra cuadra una vez de cada 23 y en un papel que no es el
    /// documento de identidad (un contrato, un formulario) puede ser el DNI de un testigo, un gestor o el arrendador. Solo va a revisar si en el expediente hay otro número
    /// válido y distinto (prueba en contra) y este no sale de un papel de identidad que lo trae solo.
    /// </summary>
    static void TomaElDniDelTexto(Contexto c)
    {
        if (c.Datos.ContainsKey("dni_nie")) return;
        foreach (var pag in c.Para("dni_nie"))
        {
            var dni = FindDniNieInText(DatosDelPasaporte.LineasParaBuscarElDni(pag));   // el número del pasaporte no es un DNI/NIE
            if (dni == null) continue;
            c.Datos["dni_nie"] = dni; c.Origen("dni_nie", pag, "letra de control correcta"); c.Notas.Add("DNI/NIE tomado del texto (letra de control validada).");
            if (Mejoras.L95_DniDeQuien && !EsDeLaPersona(c, pag, dni))
            {
                c.ARevisar("dni_nie");
                c.Notas.Add("Hay otro número de documento en el expediente (válido y distinto, o escrito en el mismo papel y que no cuadra): comprueba que este es el del candidato.");
            }
            break;
        }
    }

    /// <summary>Una racha de 8 a 10 letras o cifras: candidata a ser un número de documento mal leído.</summary>
    static readonly Regex ReFormaDeNumero = new(@"(?<![A-Z0-9])[A-Z0-9]{8,10}(?![A-Z0-9])", RegexOptions.CultureInvariant);

    /// <summary>
    /// Hay prueba en contra si otro papel trae un número distinto y también válido, o si en la misma página hay otro con forma de DNI/NIE que NO cuadra (el del candidato mal
    /// leído, con el de un testigo o un arrendador al lado). Un papel de identidad que trae un solo número no se discute.
    /// </summary>
    static bool EsDeLaPersona(Contexto c, Pagina pag, string dni)
    {
        var todos = c.Paginas.SelectMany(p => EncuentraDniNie(DatosDelPasaporte.LineasParaBuscarElDni(p))).Distinct().ToList();
        if (todos.Count > 1) return Cotejo.PapelesDeIdentidad.Contains(pag.Tipo) && EncuentraDniNie(DatosDelPasaporte.LineasParaBuscarElDni(pag)).Count == 1;
        var otrosQueNoCuadran = DatosDelPasaporte.LineasParaBuscarElDni(pag)
            .SelectMany(l => ReFormaDeNumero.Matches(Texto.Mayus(l)).Select(m => m.Value))
            .Any(n => n != dni && char.IsAsciiLetter(n[^1]) && n.Count(char.IsAsciiDigit) >= 6 && !Mrz.ValidDniNie(n));   // con forma de número de documento: acaba en letra y casi todo cifras
        return !otrosQueNoCuadran;
    }

    /// <summary>L80: un «DNI» que empieza por 2 puede ser un NIE con la Z mal leída; la letra de control es la misma y no lo ve.</summary>
    static void DecideSiEsDniONie(Contexto c)
    {
        if (!c.Datos.TryGetValue("dni_nie", out var numero)) return;
        var lecturas = c.Paginas.SelectMany(p => p.Lineas.Concat(p.Cajas.Select(x => x.TextoOtro ?? "")));
        var d = DniONie.Decide(numero, c.Datos.GetValueOrDefault("nacionalidad"), !c.Dudosos.Contains("nacionalidad"), lecturas);
        if (d.Duda == DniONie.Duda.Ninguna) return;
        if (d.Duda == DniONie.Duda.InicialDudosa)   // L96: el número no se toca, solo se avisa
        {
            c.ARevisar("dni_nie");
            c.Notas.Add("La inicial del número (X, Y, Z o 0, 1, 2) no cuadra con la nacionalidad y el control de la letra no la distingue: compruébalo.");
            return;
        }
        c.Datos["dni_nie"] = d.Numero;
        if (!d.Verde) c.ARevisar("dni_nie");
        c.Notas.Add(d.Duda == DniONie.Duda.EraUnNie
            ? "El número se leyó como un DNI, pero la persona no es española: es un NIE con la inicial mal leída."
            : "El número empieza por 2 y podría ser un NIE que empieza por Z (la letra de control es la misma): compruébalo.");
    }

    /// <summary>Si el expediente trae números de documento distintos, casi seguro mezcla a dos personas: se avisa, no se decide.</summary>
    static void AvisaSiHayVariosDocumentos(Contexto c)
    {
        var vistos = new SortedDictionary<string, SortedSet<string>>(StringComparer.Ordinal);
        foreach (var pag in c.Paginas)
        {
            var visto = FindDniNieInText(DatosDelPasaporte.LineasParaBuscarElDni(pag));
            if (visto == null) continue;
            if (!vistos.TryGetValue(visto, out var archivos)) vistos[visto] = archivos = new(StringComparer.Ordinal);
            archivos.Add(Path.GetFileName(pag.Origen ?? ""));
        }
        if (vistos.Count <= 1) return;
        var detalle = string.Join("; ", vistos.Select(kv => $"{kv.Key} en {string.Join(", ", kv.Value.Where(x => x.Length > 0))}"));
        c.Notas.Add($"Atención: se han visto varios números de documento ({detalle}). Comprueba que todos los archivos son del mismo candidato.");
    }

    /// <summary>
    /// L43: «sexo» y «validez_documento» salían SOLO de la MRZ, que está en el reverso. Un expediente que
    /// trae el anverso y no el reverso los perdía los dos, y sin validez tampoco hay estado de caducidad:
    /// tres campos vacíos de golpe. El anverso los lleva impresos con su rótulo. Van marcados a revisar:
    /// esto es texto leído por OCR, sin los dígitos de control que respaldan a la MRZ.
    /// </summary>
    static void CompletaSexoYValidezDelAnverso(Contexto c)
    {
        if (!Mejoras.L43_SexoYValidezDelAnverso) return;
        if (!c.Datos.ContainsKey("sexo"))
            foreach (var pag in c.Para("sexo"))
            {
                var sexo = FindSexoAnverso(pag.Lineas);
                if (sexo == null) continue;
                c.Datos["sexo"] = sexo;
                c.Dudosos.Add("sexo");
                c.Origen("sexo", pag, "leído del rótulo del anverso (el expediente no trae la zona de lectura mecánica): revisar");
                break;
            }
        if (!c.Datos.ContainsKey("validez_documento"))
            foreach (var pag in c.Para("validez_documento"))
            {
                var validez = FindValidezAnverso(pag.Lineas, c.Datos.GetValueOrDefault("fecha_nacimiento"));
                if (validez == null) continue;
                c.Datos["validez_documento"] = validez;
                c.Dudosos.Add("validez_documento");
                c.Origen("validez_documento", pag, "leída del rótulo del anverso (el expediente no trae la zona de lectura mecánica): revisar");
                c.Notas.Add("Fecha de validez leída del rótulo del anverso, no de la zona de lectura mecánica: compruébala antes de fiarte del estado de caducidad.");
                break;
            }
    }
}
