using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L11: MRZ de pasaporte (TD3, 2 líneas de 44). El lector original solo entendía la del DNI/NIE (TD1, 3 líneas de 30), así que un pasaporte
/// no aportaba nada. La línea 2 lleva dígitos de control (número, nacimiento, caducidad, número personal y compuesto) y se exige que cuadren;
/// la línea 1 (nombres) no los lleva, por eso lo que salga de ella se marca siempre a revisar.
/// </summary>
public static class MrzTd3
{
    internal static readonly HashSet<string> ParticulasAp = new() { "EL", "AL", "DE", "DEL", "LA", "LAS", "LOS", "DA", "DAS", "DO", "DOS", "VAN", "VON", "DER", "DEN", "TER", "BEN", "BIN", "ABU", "SAN", "SANTA", "DI", "MC", "MAC" };
    /// <summary>
    /// Reparte las palabras de los apellidos de la banda en primer y segundo apellido. La banda separa todo con «&lt;», así que «EL&lt;MODELO» y «DE&lt;LA&lt;CRUZ&lt;PEREZ»
    /// llegan como palabras sueltas: una partícula inicial (y las que la siguen) se une a la palabra de después y forma un solo apellido. Es el único sitio que lo hace
    /// para la banda de pasaporte, la línea 1 recuperada y el pasaporte leído por rótulos. <paramref name="conParticulas"/> es el interruptor L16.
    /// </summary>
    internal static (string primer, string? segundo) CortaApellidos(string[] palabras, bool conParticulas, HashSet<string>? particulas = null)
    {
        particulas ??= ParticulasAp;
        int n = 0;
        if (conParticulas && palabras.Length > 1 && particulas.Contains(palabras[0]))
            for (n = 1; n < palabras.Length - 1 && particulas.Contains(palabras[n]); n++) { }
        string? resto = palabras.Length > n + 1 ? string.Join(" ", palabras.Skip(n + 1)) : null;
        return (string.Join(" ", palabras.Take(n + 1)), resto);
    }

    static readonly Regex ReSoloLetras = new("^[A-Z]{2,}$", RegexOptions.CultureInvariant);

    /// <summary>
    /// Parte el cuerpo de la línea 1 (sin «P&lt;PAIS»): lo de antes del primer «&lt;&lt;» son los apellidos y lo de después, los nombres, cada uno en palabras sueltas.
    /// null si falta alguna parte o si alguna palabra no son letras (dos como mínimo): un trozo así no es un nombre.
    /// </summary>
    internal static (string[] apellidos, string[] nombres)? PartesDelCuerpo(string cuerpo, Func<string, string>? alReves = null)
    {
        int ix = cuerpo.IndexOf("<<", StringComparison.Ordinal);
        if (ix < 1) return null;
        alReves ??= t => t;
        var ap = alReves(cuerpo[..ix]).Split('<', StringSplitOptions.RemoveEmptyEntries);
        var no = alReves(cuerpo[(ix + 2)..]).Split('<', StringSplitOptions.RemoveEmptyEntries);
        if (ap.Length == 0 || no.Length == 0 || !ap.Concat(no).All(w => ReSoloLetras.IsMatch(w))) return null;
        return (ap, no);
    }

    internal static readonly Dictionary<char, char> ADigito = new() { ['O'] = '0', ['Q'] = '0', ['D'] = '0', ['I'] = '1', ['L'] = '1', ['Z'] = '2', ['S'] = '5', ['B'] = '8', ['G'] = '6', ['T'] = '7' };

    internal static string Limpia(string linea)
    {
        var s = Regex.Replace(Texto.Mayus(linea), @"\s+", "");
        s = s.Replace('«', '<').Replace('»', '<').Replace('‹', '<').Replace('›', '<');
        return Regex.Replace(s, @"[^A-Z0-9<]", "<");
    }

    static bool Cd(string l, int ini, int len, int pos) => pos < l.Length && char.IsDigit(l[pos]) && Mrz.DigitoControl(l.Substring(ini, len)) == l[pos] - '0';

    /// <summary>Lleva la línea a 44 caracteres alargando la racha de «&lt;» más larga (el relleno suele perder caracteres) o recortando.</summary>
    static IEnumerable<string> A44(string s)
    {
        if (s.Length == 44) { yield return s; yield break; }
        if (s.Length < 36 || s.Length > 48) yield break;
        if (s.Length < 44)
        {
            int falta = 44 - s.Length;
            var m = Regex.Matches(s, "<{2,}").Cast<Match>().OrderByDescending(x => x.Length).FirstOrDefault();
            if (m != null) yield return s.Insert(m.Index, new string('<', falta));
            for (int i = 20; i <= s.Length; i++) yield return s.Insert(i, new string('<', falta));
        }
        else
        {
            for (int o = 0; o + 44 <= s.Length; o++) yield return s.Substring(o, 44);
        }
    }

    static string Aplica2(string l)
    {
        var c = l.ToCharArray();
        // posiciones numéricas de la línea 2: nº doc (9) no se toca (alfanumérico); cd, fechas, cd, cd personal, compuesto
        foreach (var i in new[] { 9, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27, 42, 43 })
            if (ADigito.TryGetValue(c[i], out var d)) c[i] = d;
        return new string(c);
    }

    static int Puntos(string l) => (Cd(l, 0, 9, 9) ? 1 : 0) + (Cd(l, 13, 6, 19) ? 3 : 0) + (Cd(l, 21, 6, 27) ? 3 : 0) + (Cd(l, 28, 14, 42) ? 1 : 0)
        + (("MF<".Contains(l[20])) ? 1 : 0) + (Regex.IsMatch(l.Substring(10, 3), "^[A-Z]{3}$") ? 1 : 0);

    // número + control, país, nacimiento + control, sexo, caducidad + control: lo que va delante del relleno de la línea 2
    static readonly Regex ReNucleo = new(
        "^(?<num>[A-Z0-9<]{9})(?<cd>[0-9])(?<pais>[A-Z0-9<]{2,3})(?<nac>[0-9A-Z]{6})(?<cdn>[0-9A-Z])(?<sexo>[MFX<])(?<cad>[0-9A-Z]{6})(?<cdc>[0-9A-Z])",
        RegexOptions.CultureInvariant);

    /// <summary>
    /// L73: el OCR se come buena parte del relleno «&lt;&lt;&lt;» de la línea 2 (o una letra del país) y la línea no llega a 36. Pero los datos van delante y no
    /// dependen del largo: se reconstruye la línea con lo que se reconoce y la prueba sigue siendo que cuadren los dígitos de control de las dos fechas.
    /// </summary>
    static string? Nucleo(string linea)
    {
        var m = ReNucleo.Match(linea);
        if (!m.Success) return null;
        string Cifras(string g) => new(m.Groups[g].Value.Select(c => ADigito.GetValueOrDefault(c, c)).ToArray());
        var l = (m.Groups["num"].Value + m.Groups["cd"].Value + m.Groups["pais"].Value.PadRight(3, '<') + Cifras("nac") + Cifras("cdn")
                 + m.Groups["sexo"].Value + Cifras("cad") + Cifras("cdc")).PadRight(44, '<');
        return Cd(l, 13, 6, 19) && Cd(l, 21, 6, 27) ? l : null;
    }

    /// <summary>
    /// La línea 1 de la banda («P&lt;PAIS APELLIDOS&lt;&lt;NOMBRES»), con las líneas ya limpias: primer apellido, segundo y nombre. Sin dígitos de control: lo que salga de aquí
    /// va siempre a revisar. La primera línea que tenga la forma; null si ninguna.
    /// </summary>
    internal static (string? primer, string? segundo, string nombre)? Nombres(IEnumerable<string> limpias)
    {
        foreach (var c in limpias.Where(x => x.StartsWith('P') && x.Contains("<<")))
        {
            var cuerpo = c.Length > 5 ? c[5..].TrimEnd('<') : "";
            if (PartesDelCuerpo(cuerpo) is not { } partes) continue;
            var (ap, no) = partes;
            var (primer, segundo) = CortaApellidos(ap, Mejoras.L16_ParticulaTd3);
            return (primer, segundo, string.Join(" ", no));
        }
        return null;
    }

    public static MrzResult? Parsea(IEnumerable<string> entrada) => Parsea(entrada, false);

    /// <param name="porFechas">L87: último recurso, con una línea 2 sin principio: se ancla en las dos fechas. No va antes de probar la otra lectura, que a veces la trae entera.</param>
    public static MrzResult? Parsea(IEnumerable<string> entrada, bool porFechas)
    {
        var lineas = entrada as IReadOnlyCollection<string> ?? entrada.ToList();
        var crudas = lineas.Where(Mrz.ParecidaAMrz).Select(Limpia).Where(s => s.Length is >= 36 and <= 48).ToList();
        var largas = lineas.Select(Limpia).Where(s => s.Length >= 28).ToList();
        var nucleo = Mejoras.L73_Td3SinRelleno ? largas.Select(Nucleo).FirstOrDefault(n => n != null) : null;
        if (nucleo == null && porFechas && Mejoras.L87_Td3ConElPrincipioPerdido)   // L87
            nucleo = largas.Select(Td3Parcial.NucleoPorFechas).FirstOrDefault(n => n != null);
        if (crudas.Count == 0 && nucleo == null) return null;
        string? mejor = null; int mp = -1;
        foreach (var c in crudas)
            foreach (var v in A44(c))
            {
                var a = Aplica2(v); int p = Puntos(a);
                if (p > mp) { mp = p; mejor = a; }
            }
        if (nucleo != null && (mejor == null || !Cd(mejor, 13, 6, 19) || !Cd(mejor, 21, 6, 27))) mejor = nucleo;
        if (mejor == null || !Cd(mejor, 13, 6, 19) || !Cd(mejor, 21, 6, 27)) return null;   // las dos fechas con su dígito de control
        var res = new MrzResult { Reparada = true, EsTd3 = true };
        var num = mejor[..9].TrimEnd('<'); res.NumeroSoporte = num.Length > 0 ? num : null;
        if (!Cd(mejor, 0, 9, 9)) res.Dudosos.Add("numero_soporte");
        res.FechaNacimiento = Mrz.AAMMDDaFecha(mejor.Substring(13, 6), false);
        res.ValidezDocumento = Mrz.AAMMDDaFecha(mejor.Substring(21, 6), true);
        var sexo = mejor[20]; res.Sexo = sexo is 'M' or 'F' ? sexo.ToString() : null;
        var (cod, rep, conocido) = Paises.Repara(mejor.Substring(10, 3).Replace("<", ""));
        res.Nacionalidad = cod.Length > 0 ? cod : null;
        if (Mejoras.L73_Td3SinRelleno && !conocido)
        {
            // El pasaporte imprime el mismo código arriba, suelto: si solo hay uno, es ese (a revisar).
            var sueltos = lineas.Select(l => l.Trim()).Where(l => l.Length == 3 && Paises.Repara(l) is { conocido: true, reparado: false }).Distinct().ToList();
            if (sueltos.Count == 1) res.Nacionalidad = sueltos[0];
        }
        if (rep || !conocido) res.Dudosos.Add("nacionalidad");
        if (res.FechaNacimiento == null) return null;
        // Línea 1 (sin dígitos de control): P<PAIS APELLIDOS<<NOMBRES
        var conNombres = nucleo == null ? crudas : lineas.Where(Mrz.ParecidaAMrz).Select(Limpia).ToList();
        if (Nombres(conNombres) is { } nombres) (res.PrimerApellido, res.SegundoApellido, res.Nombre) = nombres;
        foreach (var c in new[] { "primer_apellido", "segundo_apellido", "nombre" }) res.Dudosos.Add(c);   // sin dígito de control
        return res;
    }
}
