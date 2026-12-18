using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L6: fusión de documentos. Cuando la banda MRZ no se puede leer, los datos de identidad se buscan en otros sitios del expediente:
/// el anverso del DNI/NIE (etiquetas APELLIDOS / NOMBRE / SEXO…) y el certificado bancario («titularidad de … con NIF …»).
/// Todo lo que se toma de aquí queda marcado como dudoso (a revisar) salvo que dos fuentes independientes coincidan.
/// Nunca pisa un dato que ya viene de la MRZ.
/// </summary>
public static class Fusion
{
    static readonly Regex SoloLetras = new(@"^[A-ZÑ][A-ZÑ '.\-]{1,40}$");
    static readonly HashSet<string> Etiquetas = new() { "APELLIDOS", "SURNAME", "SURNAMES", "NOMBRE", "NAME", "GIVENNAME", "SEXO", "SEX", "NACIONALIDAD", "NATIONALITY", "NACIMIENTO", "DATEOFBIRTH", "EMISION", "VALIDEZ", "NUMSOPORTE", "SOPORTE", "DOCUMENTONACIONALDEIDENTIDAD", "REINODEESPANA", "ESPANA" };

    static int Lev(string a, string b)
    {
        var d = new int[a.Length + 1, b.Length + 1];
        for (int i = 0; i <= a.Length; i++) d[i, 0] = i;
        for (int j = 0; j <= b.Length; j++) d[0, j] = j;
        for (int i = 1; i <= a.Length; i++)
            for (int j = 1; j <= b.Length; j++)
                d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
        return d[a.Length, b.Length];
    }

    /// <summary>L29: los nombres y apellidos de la MRZ no llevan dígito de control. Se cotejan con el texto visible del documento (fuera de la banda MRZ):
    /// una palabra que aparece tal cual está confirmada; si falta una letra o sobra una y hay UNA palabra visible a distancia 1, se corrige y se marca a revisar;
    /// si no se puede confirmar, se marca a revisar. Un «K» suelto al final es el relleno «&lt;» mal leído.</summary>
    public static void ConfirmaNombres(List<Pagina> paginas, Pagina? paginaMrz, Dictionary<string, string> datos, List<string> dudosos, List<string> notas)
    {
        var fichas = new HashSet<string>();
        foreach (var pag in paginas)
            foreach (var l in pag.Lineas)
            {
                if (Mrz.ParecidaAMrz(l) || l.Contains('<')) continue;
                foreach (Match m in Regex.Matches(Texto.Mayus(Texto.SinAcentos(l)), @"[A-Z]{3,}")) fichas.Add(m.Value);
            }
        if (fichas.Count < 4) return;   // sin texto visible no hay con qué cotejar
        foreach (var campo in new[] { "primer_apellido", "segundo_apellido", "nombre" })
        {
            if (!datos.TryGetValue(campo, out var valor) || string.IsNullOrWhiteSpace(valor) || dudosos.Contains(campo)) continue;
            bool cambia = false, sinConfirmar = false;
            var palabras = valor.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
            if (palabras.Count > 1 && palabras[^1] == "K") { palabras.RemoveAt(palabras.Count - 1); cambia = true; }
            for (int i = 0; i < palabras.Count; i++)
            {
                var w = Texto.Plano(palabras[i]);
                if (w.Length < 3) continue;
                if (fichas.Contains(w)) continue;
                var cerca = fichas.Where(t => Math.Abs(t.Length - w.Length) <= 1 && Lev(t, w) == 1).ToList();
                if (cerca.Count == 1) { palabras[i] = cerca[0]; cambia = true; }
                else sinConfirmar = true;
            }
            if (cambia) datos[campo] = string.Join(" ", palabras);
            if (cambia || sinConfirmar) { dudosos.Add(campo); if (cambia) notas.Add($"{campo.Replace('_', ' ')}: la MRZ no coincidía con el texto visible del documento; revisar."); }
        }
    }

    static string Mayus(string s) => Texto.Colapsa(Texto.Mayus(Texto.SinAcentos(s)).Replace('/', ' ').Replace('|', ' '));

    /// <summary>La línea es (más o menos) esa etiqueta: tolera una o dos letras mal leídas («NOWBRE», «APELIDOS»).</summary>
    static bool Es(string linea, string etiqueta)
    {
        var p = Texto.Plano(linea);
        if (p.StartsWith(etiqueta)) return true;
        return p.Length >= 4 && p.Length <= etiqueta.Length + 3 && Difflib.Ratio(p.Length > etiqueta.Length ? p[..etiqueta.Length] : p, etiqueta) >= 0.78;
    }

    static bool EsEtiqueta(string linea)
    {
        var p = Texto.Plano(linea);
        if (p.Length == 0) return false;
        if (new[] { "APELLIDOS", "NOMBRE", "NACIONALIDAD", "NACIMIENTO", "EMISION", "VALIDEZ", "SEXO", "NUMSOPORTE" }.Any(e => Es(linea, e) && p.Length <= e.Length + 3)) return true;
        foreach (var e in Etiquetas) if (p == e || p.StartsWith(e) && p.Length <= e.Length + 12 && Etiquetas.Any(x => p.EndsWith(x))) return true;
        return false;
    }

    static string? ComoFecha(string s)
    {
        var m = Regex.Match(s, @"^\s*(\d{2})\s*[-/. ]?\s*(\d{2})\s*[-/. ]?\s*(\d{4})\s*$");
        if (!m.Success) return null;
        int d = int.Parse(m.Groups[1].Value), mes = int.Parse(m.Groups[2].Value), a = int.Parse(m.Groups[3].Value);
        return d is >= 1 and <= 31 && mes is >= 1 and <= 12 && a is >= 1900 and <= 2100 ? $"{d:00}/{mes:00}/{a:0000}" : null;
    }

    /// <summary>Anverso del DNI/NIE con etiquetas en líneas sueltas. Devuelve solo lo que encuentra con forma razonable.</summary>
    public static Dictionary<string, string> LeeAnverso(IReadOnlyList<string> lineas)
    {
        var res = new Dictionary<string, string>();
        var L = lineas.Select(Mayus).ToList();
        int iAp = L.FindIndex(l => Es(l, "APELLIDOS") || Texto.Plano(l).StartsWith("SURNAME"));
        int iNo = L.FindIndex(l => Es(l, "NOMBRE") || Texto.Plano(l) == "NAME" || Texto.Plano(l).StartsWith("GIVENNAME"));
        if (iAp >= 0)
        {
            int fin = iNo > iAp ? iNo : Math.Min(L.Count, iAp + 3);
            var ap = L.Skip(iAp + 1).Take(fin - iAp - 1).Where(l => !EsEtiqueta(l) && SoloLetras.IsMatch(l)).ToList();
            // L66: en la TIE un solo rótulo («APELLIDOS Nombres») va sobre las dos líneas: la última es el nombre.
            if (Mejoras.L66_RotuloDeLaTie && iNo < 0 && ap.Count >= 2 && Regex.IsMatch(Texto.Plano(L[iAp]), "^APELLIDOS.{0,3}NOMBRE")) { res["nombre"] = ap[^1]; ap.RemoveAt(ap.Count - 1); }
            if (ap.Count >= 1) res["primer_apellido"] = ap[0];
            if (ap.Count >= 2) res["segundo_apellido"] = string.Join(" ", ap.Skip(1));
        }
        if (iNo >= 0 && iNo + 1 < L.Count && !EsEtiqueta(L[iNo + 1]) && SoloLetras.IsMatch(L[iNo + 1])) res["nombre"] = L[iNo + 1];
        // Valores sueltos tras SEXO / NACIONALIDAD / NACIMIENTO (el OCR los suele devolver juntos, en orden)
        int iSx = L.FindIndex(l => Texto.Plano(l).StartsWith("SEXO") || Texto.Plano(l) == "SEX");
        if (iSx >= 0)
        {
            var cola = L.Skip(iSx + 1).Where(l => !EsEtiqueta(l)).Take(8).ToList();
            var sx = cola.FirstOrDefault(l => l is "M" or "F");
            if (sx != null) res["sexo"] = sx;
            var nac = cola.FirstOrDefault(l => Regex.IsMatch(l, "^[A-Z]{3}$"));
            if (nac != null) res["nacionalidad"] = nac;
            var fechas = cola.Select(ComoFecha).Where(f => f != null).ToList();
            if (fechas.Count >= 1) res["fecha_nacimiento"] = fechas[0]!;
            if (fechas.Count >= 3) res["validez_documento"] = fechas[2]!;
        }
        return res;
    }

    /// <summary>Titular de un certificado bancario: «… titularidad de NOMBRE APELLIDOS, con NIF/NIE/DNI …». Devuelve nombre completo y el documento citado.</summary>
    public static (string nombre, string doc)? LeeTitular(IReadOnlyList<string> lineas)
    {
        var texto = Texto.Colapsa(string.Join(" ", lineas.Select(l => Texto.Mayus(Texto.SinAcentos(l)))));
        var m = Regex.Match(texto, @"TITULARIDAD\s*DE\s+(.{4,70}?)\s*[,.]?\s*CON\s*(?:NIF|NIE|DNI|N\.?I\.?F\.?)\s*:?\s*([XYZ]?\d{7,8}[A-Z])");
        if (!m.Success) return null;
        var nombre = Texto.Colapsa(Regex.Replace(m.Groups[1].Value, @"[^A-ZÑ ]", " "));
        return nombre.Length >= 5 ? (nombre, m.Groups[2].Value) : null;
    }

    static bool Contiene(string a, string b) => Texto.Plano(a).Contains(Texto.Plano(b));

    /// <summary>Completa en <paramref name="datos"/> lo que falte de identidad. Devuelve cuántos campos puso.</summary>
    public static int Aplica(List<Pagina> paginas, Dictionary<string, string> datos, List<string> dudosos, List<string> notas,
        Action<string, Pagina?, string> origen, HashSet<string> propios, bool hayMrz = false)
    {
        int puestos = 0; var deAnverso = new HashSet<string>();
        bool Falta(string k) => !datos.ContainsKey(k) || datos[k].Length == 0;
        // L44: con MRZ válida, un apellido vacío puede ser real (mucha gente tiene uno solo), así que los apellidos
        // no se tocan. Pero «nombre» vacío NO es real: nadie se llama solo por los apellidos. Pasa cuando el OCR
        // se come el «<<» que separa apellidos de nombre en la línea 3 de la banda: todo se va a los apellidos y el
        // nombre queda vacío (L14 ya lo marca a revisar). Y «validez_documento» vacío tampoco es real: la MRZ lo
        // trae siempre, así que si falta es que su dígito de control no cuadró o la fecha no se leyó. En los dos
        // casos el anverso lo lleva impreso con su rótulo, y Fusion ya sabe leerlo; solo faltaba dejarle probar.
        string[] campos = hayMrz ? new[] { "sexo", "fecha_nacimiento", "nacionalidad" }
                .Concat(Mejoras.L44_NombreYValidezConMrz ? new[] { "nombre", "validez_documento" } : Array.Empty<string>()).ToArray()
            : new[] { "primer_apellido", "segundo_apellido", "nombre", "sexo", "fecha_nacimiento", "nacionalidad", "validez_documento" };
        if (!campos.Any(Falta)) return 0;

        // 1) Anverso del documento de identidad
        var anversos = paginas.Where(p => p.Tipo == Clasificador.DniAnverso).ToList();
        Dictionary<string, string> delAnverso = new(); Pagina? pagAnv = null;
        foreach (var pag in anversos)
        {
            var d = LeeAnverso(pag.Lineas);
            if (d.Count > delAnverso.Count) { delAnverso = d; pagAnv = pag; }
        }
        foreach (var k in campos)
        {
            if (!Falta(k) || !delAnverso.TryGetValue(k, out var v)) continue;
            datos[k] = v; if (!dudosos.Contains(k)) dudosos.Add(k); puestos++; deAnverso.Add(k); propios.Add(k);
            origen(k, pagAnv, "texto del anverso, sin dígito de control: revisar");
        }

        if (hayMrz) { if (puestos > 0) notas.Add("Datos de identidad que faltaban en la MRZ completados con el anverso (marcados para revisar)."); return puestos; }

        // 2) Certificado bancario: confirma (o, si aún no hay nombre, propone) el nombre
        foreach (var pag in paginas.Where(p => p.Tipo == Clasificador.CertificadoBancario))
        {
            var t = LeeTitular(pag.Lineas);
            if (t == null) continue;
            var (nombre, doc) = t.Value;
            if (datos.TryGetValue("dni_nie", out var dni) && Texto.Plano(dni) != Texto.Plano(doc)) continue;   // otra persona
            var piezas = new[] { "primer_apellido", "segundo_apellido", "nombre" }.Where(k => !Falta(k)).Select(k => datos[k]).ToList();
            if (piezas.Count == 3 && piezas.All(p => Contiene(nombre, p)))
                notas.Add("El titular del certificado bancario coincide con el nombre leído (revisa igualmente el reparto de nombre y apellidos).");
            else if (Falta("nombre") && Falta("primer_apellido"))
            {
                var palabras = nombre.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                if (palabras.Length >= 3)
                {
                    // Convención habitual: los dos últimos términos son los apellidos (si el nombre es compuesto o el apellido también, hay que revisarlo)
                    datos["nombre"] = string.Join(" ", palabras.Take(palabras.Length - 2));
                    datos["primer_apellido"] = palabras[^2]; datos["segundo_apellido"] = palabras[^1];
                    foreach (var k in new[] { "nombre", "primer_apellido", "segundo_apellido" }) { dudosos.Add(k); propios.Add(k); origen(k, pag, "titular del certificado bancario (reparto nombre/apellidos a revisar)"); }
                    puestos += 3; notas.Add("Nombre tomado del titular del certificado bancario: revisa el reparto entre nombre y apellidos.");
                }
                else if (palabras.Length == 2)
                {
                    notas.Add($"El certificado bancario da como titular «{nombre}»: no se ha podido separar nombre y apellidos, rellénalo a mano.");
                }
            }
            break;
        }
        if (puestos > 0) notas.Add("Datos de identidad completados con otros documentos del expediente (marcados para revisar).");
        return puestos;
    }

    static readonly HashSet<string> Particulas = new() { "DE", "DEL", "LA", "LAS", "LOS", "EL", "DA", "DAS", "DO", "DOS", "SAN", "SANTA", "VAN", "VON", "DER", "DI" };

    /// <summary>
    /// L12: la MRZ separa los apellidos con «&lt;» igual que separa las palabras de un apellido compuesto («DEL&lt;RIO&lt;MUESTRA»), así que «DEL RIO / MUESTRA»
    /// se leía como «DEL / RIO MUESTRA». Si el anverso del mismo documento da las mismas letras en otro reparto, se adopta el del anverso; si no hay anverso,
    /// se une la partícula inicial («DE», «DEL», «DE LA»…) con el apellido siguiente.
    /// </summary>
    public static void AjustaApellidos(List<Pagina> paginas, Dictionary<string, string> datos, List<string> notas)
    {
        if (!datos.TryGetValue("primer_apellido", out var a1) || a1.Length == 0) return;
        datos.TryGetValue("segundo_apellido", out var a2); a2 ??= "";
        var mrzPlano = Texto.Plano(a1 + a2);
        foreach (var pag in paginas.Where(p => p.Tipo == Clasificador.DniAnverso))
        {
            var d = LeeAnverso(pag.Lineas);
            if (!d.TryGetValue("primer_apellido", out var f1)) continue;
            d.TryGetValue("segundo_apellido", out var f2); f2 ??= "";
            if (Texto.Plano(f1 + f2) != mrzPlano) continue;          // el anverso no coincide letra por letra: no se fía
            if (Texto.Plano(f1) == Texto.Plano(a1)) return;                 // ya coincide el reparto
            datos["primer_apellido"] = f1; if (f2.Length > 0) datos["segundo_apellido"] = f2; else datos.Remove("segundo_apellido");
            notas.Add("Reparto de apellidos tomado del anverso del documento (la banda MRZ no distingue apellidos compuestos).");
            return;
        }
        var partes = (a1 + " " + a2).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (partes.Length < 3 || a1.Contains(' ') || !Particulas.Contains(partes[0])) return;   // solo el caso «PARTÍCULA / RESTO…»
        var (primero, segundo) = MrzTd3.CortaApellidos(partes, conParticulas: true, Particulas);   // DE LA / DE LOS…
        datos["primer_apellido"] = primero;
        if (segundo != null) datos["segundo_apellido"] = segundo; else datos.Remove("segundo_apellido");
        notas.Add("Apellido compuesto con partícula unido (revisa el reparto de apellidos).");
    }
}
