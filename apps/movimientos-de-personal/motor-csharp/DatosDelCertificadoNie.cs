using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L76d: el «Certificado de asignación de número de identidad de extranjero». Es un papel de dos columnas, con los rótulos a la izquierda
/// («Apellidos:», «Nombre:», «Nacionalidad:», «Pasaporte:», «N.I.E.:») y cada valor a su derecha, en la misma fila. Leído por orden de líneas
/// salen los rótulos y después los valores, y se pierde cuál es cuál (el nombre salía como «MARRUECOS»); por posición no.
/// Nada aquí lleva dígito de control (salvo la letra del NIE): todo va a revisar, y el papel no se confirma a sí mismo.
/// </summary>
public static class DatosDelCertificadoNie
{
    const double ParecidoRotulo = 0.8;

    internal sealed record Lectura(string? Apellidos, string? Nombre, string? Nie);

    // ---------------------------------------------------------------- reconocer la página
    /// <summary>El título («…ASIGNACIÓN DE NÚMERO DE IDENTIDAD DE EXTRANJERO») y al menos dos de sus rótulos.</summary>
    public static bool EsCertificado(Pagina pag)
    {
        if (!Mejoras.L76d_CertificadoNie) return false;
        bool titulo = pag.Cajas.SelectMany(c => new[] { c.Texto, c.TextoOtro ?? "" }).Select(Texto.Plano)
            .Any(p => p.Contains("ASIGNACION") && p.Contains("EXTRANJERO"));
        return titulo && new[] { Rotulo.Apellidos, Rotulo.Nombre, Rotulo.Nie }.Count(r => pag.Cajas.Any(c => Es(c, r))) >= 2;
    }

    enum Rotulo { Apellidos, Nombre, Nie }

    static bool Es(Caja c, Rotulo r) => Es(c.Texto, r) || c.TextoOtro != null && Es(c.TextoOtro, r);

    static bool Es(string texto, Rotulo r)
    {
        var plano = Texto.Plano(texto);
        return r switch
        {
            Rotulo.Apellidos => plano.Length >= 7 && (plano.Contains("APELLIDOS") || Difflib.Ratio(plano, "APELLIDOS") >= ParecidoRotulo),
            Rotulo.Nombre => plano == "NOMBRE" || plano.Length is >= 5 and <= 7 && Difflib.Ratio(plano, "NOMBRE") >= ParecidoRotulo,
            _ => plano is "NIE" or "NLE" or "N1E"
        };
    }

    /// <summary>Una caja que es un rótulo de esta hoja (acaba en «:» o es uno de los conocidos): corta la búsqueda del valor.</summary>
    static bool EsAlgunRotulo(Caja c)
    {
        bool Uno(string t)
        {
            var plano = Texto.Plano(t);
            return Es(t, Rotulo.Apellidos) || Es(t, Rotulo.Nombre) || Es(t, Rotulo.Nie) || t.TrimEnd().EndsWith(':')
                || plano is "NACIONALIDAD" or "PASAPORTE" or "FECHA" || DatosDelPasaporte.Rotulo(t).tipo != DatosDelPasaporte.K.Ninguno;
        }
        return Uno(c.Texto) || c.TextoOtro != null && Uno(c.TextoOtro);
    }

    // ---------------------------------------------------------------- el NIE
    const string LetrasDni = "TRWAGMYFPDXBNJZSQVHLCKE";

    /// <summary>Qué cifra pone el OCR en lugar de cada letra a la que se parece (la inversa de lo que repara la banda MRZ).</summary>
    static readonly Dictionary<char, string> LetraLeidaComoCifra = new() { ['0'] = "OQD", ['1'] = "IL", ['2'] = "Z", ['5'] = "S", ['6'] = "G", ['7'] = "T", ['8'] = "B" };

    static readonly Regex ReNie = new(@"^([XYZ2])(\d{7})([A-Z0-9])\z", RegexOptions.CultureInvariant);

    /// <summary>
    /// «Z-1111111-0» por «Z-1111111-D» (la «D» leída como cero) y «2-…» por «Z-…». Solo se repara si las cifras son las mismas en las dos lecturas
    /// y la letra que corresponde a esas cifras es una de las que el OCR confunde con lo leído; con cualquier otra duda, null.
    /// </summary>
    internal static string? LeeNie(string texto)
    {
        var s = Regex.Replace(Texto.Mayus(texto), @"[\s\-.]", "");
        var m = ReNie.Match(s);
        if (!m.Success) return null;
        char prefijo = m.Groups[1].Value[0] == '2' ? 'Z' : m.Groups[1].Value[0];
        string cifras = m.Groups[2].Value;
        char leida = m.Groups[3].Value[0];
        var nie = $"{prefijo}{cifras}{leida}";
        if (Mrz.ValidDniNie(nie)) return nie;
        if (!Mejoras.L76e_NieLetraComoCifra || !char.IsDigit(leida)) return null;
        char control = LetrasDni[(int)(long.Parse("XYZ".IndexOf(prefijo) + cifras) % 23)];
        return LetraLeidaComoCifra.TryGetValue(leida, out var posibles) && posibles.Contains(control) ? $"{prefijo}{cifras}{control}" : null;
    }

    // ---------------------------------------------------------------- leer
    internal static Lectura Lee(Pagina pag)
    {
        string? Valor(Rotulo r, Func<string, string?> lee, Func<string, string>? clave = null, bool exigeAmbas = false) =>
            RotuloYValor.ValorADerecha(pag, c => Es(c, r), lee, EsAlgunRotulo, clave, exigeAmbas) ?? RotuloYValor.Valor(pag, c => Es(c, r), lee, EsAlgunRotulo, clave);
        return new Lectura(Valor(Rotulo.Apellidos, DatosDelPasaporte.LeeNombre, Texto.Plano),
                           Valor(Rotulo.Nombre, DatosDelPasaporte.LeeNombre, Texto.Plano),
                           Valor(Rotulo.Nie, LeeNie, null, true));
    }

    // ---------------------------------------------------------------- completar
    /// <summary>
    /// Rellena lo que falta con lo que el certificado trae impreso. No toca lo que ya es seguro (en verde) ni lo que viene de otro papel a revisar:
    /// solo lo que falta y el nombre o los apellidos que salieron del orden de las líneas (<paramref name="deFusion"/>), que es justo lo que este lector mejora.
    /// Un certificado de otro NIE que el ya leído no aporta nada.
    /// </summary>
    public static void Completa(List<Pagina> paginas, Dictionary<string, string> datos, List<string> dudosos, List<string> notas,
        Action<string, Pagina?, string> origen, List<string> origenesIdentidad, HashSet<string> deFusion)
    {
        foreach (var pag in paginas.Where(EsCertificado))
        {
            var lec = Lee(pag);
            var dni = datos.GetValueOrDefault("dni_nie");
            if (dni != null && dni.Length > 0 && !string.Equals(lec.Nie ?? Extractor.FindDniNieInText(pag.Lineas), dni, StringComparison.OrdinalIgnoreCase)) continue;   // de otra persona o sin poder saberlo
            var puestos = new List<string>();

            void Pon(string campo, string valor)
            {
                datos[campo] = valor;
                if (!dudosos.Contains(campo)) dudosos.Add(campo);
                origen(campo, pag, "certificado de asignación de NIE, leído por su rótulo: revisar");
                puestos.Add(campo.Replace('_', ' '));
            }
            bool Falta(string c) => !datos.TryGetValue(c, out var v) || v.Length == 0;
            bool Sustituible(string c) => Falta(c) || deFusion.Contains(c) && dudosos.Contains(c);

            if (lec.Apellidos is { } ap && Sustituible("primer_apellido") && Sustituible("segundo_apellido"))
            {
                var (primero, segundo, _) = DatosDelPasaporte.Reparte(ap);
                if (datos.GetValueOrDefault("primer_apellido") != primero || datos.GetValueOrDefault("segundo_apellido") != segundo)
                {
                    Pon("primer_apellido", primero);
                    if (segundo != null) Pon("segundo_apellido", segundo);
                    else { datos.Remove("segundo_apellido"); dudosos.RemoveAll(d => d == "segundo_apellido"); }
                }
            }
            if (lec.Nombre is { } no && Sustituible("nombre") && datos.GetValueOrDefault("nombre") != no) Pon("nombre", no);
            bool conNombres = puestos.Count > 0;
            // el NIE bien leído lo toma el buscador de siempre (y queda en verde por su letra de control); aquí solo el que hubo que reparar
            if (lec.Nie is { } nie && Falta("dni_nie") && Extractor.FindDniNieInText(pag.Lineas) == null) Pon("dni_nie", nie);

            if (puestos.Count == 0) continue;
            if (conNombres) origenesIdentidad.Add(pag.Origen ?? "");   // solo si dio nombres: con ellos, este papel no puede confirmarse a sí mismo
            notas.Add($"Certificado de asignación de NIE leído por sus rótulos ({string.Join(", ", puestos)}): sin dígito de control, revísalo.");
        }
    }
}
