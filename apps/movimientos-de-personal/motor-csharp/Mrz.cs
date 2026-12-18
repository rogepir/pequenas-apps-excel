using System.Text.RegularExpressions;

namespace Lector.Core;

public sealed class MrzResult
{
    public string? PrimerApellido, SegundoApellido, Nombre, Sexo, FechaNacimiento, Nacionalidad, DniNie, NumeroSoporte, ValidezDocumento;
    public List<string> Dudosos { get; } = new();
    /// <summary>L2b: la banda se reparó (carácter perdido o confundido); los campos de texto no llevan dígito de control.</summary>
    public bool Reparada;
    /// <summary>La banda es la de un pasaporte (TD3), no la de un DNI o una TIE (TD1): su validez y su número de soporte son los del pasaporte.</summary>
    public bool EsTd3;
}

/// <summary>Lectura de la zona MRZ (TD1) del DNI/NIE. Port exacto de mrz.py.</summary>
public static class Mrz
{
    static readonly int[] Pesos = { 7, 3, 1 };
    const string LetrasDni = "TRWAGMYFPDXBNJZSQVHLCKE";
    static readonly Regex ReDni = new(@"^\d{8}[A-Z]$"), ReNie = new(@"^[XYZ]\d{7}[A-Z]$");
    static readonly Regex ReBuscaDni = new(@"[XYZ]\d{7}[A-Z]|\d{8}[A-Z]");

    public static bool ValidDniNie(string? s)
    {
        if (string.IsNullOrEmpty(s)) return false;
        s = Texto.Mayus(s);
        if (ReDni.IsMatch(s)) return LetrasDni[(int)(long.Parse(s[..8]) % 23)] == s[8];
        if (ReNie.IsMatch(s)) return LetrasDni[(int)(long.Parse("XYZ".IndexOf(s[0]) + s[1..8]) % 23)] == s[8];
        return false;
    }

    static int ValorCaracter(char c) => char.IsDigit(c) ? (int)char.GetNumericValue(c) : (c >= 'A' && c <= 'Z' ? c - 55 : 0);

    public static int DigitoControl(string s)
    {
        int suma = 0;
        for (int i = 0; i < s.Length; i++) suma += ValorCaracter(s[i]) * Pesos[i % 3];
        return suma % 10;
    }

    public static string? AAMMDDaFecha(string yymmdd, bool futuro)
    {
        if (!Regex.IsMatch(yymmdd, @"^\d{6}$")) return null;
        int yy = int.Parse(yymmdd[..2]), mm = int.Parse(yymmdd[2..4]), dd = int.Parse(yymmdd[4..6]);
        if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
        int actual = Reloj.Hoy.Year % 100;
        int siglo = futuro ? (yy <= actual + 50 ? 2000 : 1900) : (yy > actual ? 1900 : 2000);
        return $"{dd:00}/{mm:00}/{siglo + yy:0000}";
    }

    public static string LimpiaLinea(string linea)
    {
        var s = Regex.Replace(Texto.Mayus(linea), @"\s+", "");
        s = s.Replace('«', '<').Replace('»', '<').Replace('‹', '<').Replace('›', '<');
        s = Regex.Replace(s, @"[^A-Z0-9<]", "<");
        if (s.Length < 30) s = s.PadRight(30, '<');
        return s[..30];
    }

    public static bool ParecidaAMrz(string linea)
    {
        var s = Regex.Replace(Texto.Mayus(linea), @"\s+", "");
        if (s.Length < 20) return false;
        if (!s.Contains('<')) return false;
        int validos = s.Count(c => char.IsLetterOrDigit(c) || c == '<');
        return (double)validos / s.Length > 0.8;
    }

    static int PuntuaLinea1(string s)
    {
        int p = 0;
        if (s.StartsWith('I')) p += 2;
        var pais = s.Substring(2, 3);
        if (pais == "ESP" || pais == "E<<") p += 3;
        if (Regex.IsMatch(s, @"^I[DA<][A-Z]{3}")) p += 2;
        if (ReBuscaDni.IsMatch(s[15..])) p += 3;
        return p;
    }

    static int PuntuaLinea2(string s)
    {
        int p = 0;
        if (Regex.IsMatch(s, @"^\d{7}[MF<]\d{7}")) p += 6;
        else
        {
            if (Regex.IsMatch(s, @"^\d{6}")) p += 2;
            if (s.Length > 7 && "MF<".Contains(s[7])) p += 2;
        }
        if (Regex.IsMatch(s, @"^.{15}[A-Z]{3}")) p += 2;
        return p;
    }

    static int PuntuaLinea3(string s)
    {
        int p = 0;
        if (s.TrimEnd('<').Contains("<<")) p += 4;
        int letras = s.Count(char.IsLetter), digitos = s.Count(char.IsDigit);
        if (digitos == 0) p += 3; else if (digitos <= 2) p += 1;
        if (letras >= 8) p += 2;
        return p;
    }

    public static List<string>? ExtraeLineas(IEnumerable<string> lineas)
    {
        var cand = lineas.Where(ParecidaAMrz).Select(LimpiaLinea).ToList();
        if (cand.Count < 3) return null;
        if (cand.Count > 6) cand = cand.Skip(cand.Count - 6).ToList();
        List<string>? mejor = null; int mejorPuntos = -1;
        for (int i = 0; i < cand.Count; i++)
            for (int j = 0; j < cand.Count; j++)
            {
                if (j == i) continue;
                for (int k = 0; k < cand.Count; k++)
                {
                    if (k == i || k == j) continue;   // mismo orden que itertools.permutations
                    int pts = PuntuaLinea1(cand[i]) + PuntuaLinea2(cand[j]) + PuntuaLinea3(cand[k]);
                    if (pts > mejorPuntos) { mejorPuntos = pts; mejor = new List<string> { cand[i], cand[j], cand[k] }; }
                }
            }
        return mejor;
    }

    static (string? primer, string? segundo, string? nombre) PartirNombres(string linea3)
    {
        var campo = linea3.TrimEnd('<');
        int ix = campo.IndexOf("<<", StringComparison.Ordinal);
        string apell = ix >= 0 ? campo[..ix] : campo, dados = ix >= 0 ? campo[(ix + 2)..] : "";
        var ap = apell.Split('<').Where(x => x.Length > 0).ToList();
        var da = dados.Split('<').Where(x => x.Length > 0).ToList();
        return (ap.Count > 0 ? ap[0] : null, ap.Count > 1 ? string.Join(" ", ap.Skip(1)) : null, da.Count > 0 ? string.Join(" ", da) : null);
    }

    /// <summary>El número de soporte de un DNI o una TIE: tres letras y seis cifras («BAB123456»).</summary>
    static readonly Regex ReSoporte = new(@"^[A-Z]{3}\d{6}$", RegexOptions.CultureInvariant);

    /// <summary>
    /// ¿Falla el dígito de control? Antes, si en su casilla había una letra (un «&lt;» o la nacionalidad corridos por un carácter perdido) no se comprobaba nada y el dato quedaba
    /// en verde con las cifras desalineadas. L92: una casilla que no es cifra no comprueba nada, así que el dato no está comprobado.
    /// </summary>
    static bool NoCuadra(char control, string datos) =>
        char.IsDigit(control) ? DigitoControl(datos) != (int)char.GetNumericValue(control) : Mejoras.L92_ControlQueNoEsCifra;

    public static MrzResult? ParseaTd1(List<string> lineas)
    {
        if (lineas.Count != 3) return null;
        string l1 = LimpiaLinea(lineas[0]), l2 = LimpiaLinea(lineas[1]), l3 = LimpiaLinea(lineas[2]);
        var res = new MrzResult();
        var numDoc = l1.Substring(5, 9).TrimEnd('<'); char cdDoc = l1[14]; var opcional = l1[15..30].TrimEnd('<');
        res.NumeroSoporte = numDoc.Length > 0 ? numDoc : null;
        if (NoCuadra(cdDoc, l1.Substring(5, 9))) res.Dudosos.Add("numero_soporte");
        // L93: el control del número de soporte no distingue una letra de la cifra que vale lo mismo módulo 10 (6/G, 1/L, 3/D, 5/F, 0/K...) ni «<» de «K»: se comprueba la forma (3 letras y 6 cifras).
        if (Mejoras.L93_SoporteConSuForma && numDoc.Length > 0 && !ReSoporte.IsMatch(numDoc)) res.Dudosos.Add("numero_soporte");
        var m = ReBuscaDni.Match(opcional);
        if (m.Success) res.DniNie = m.Value;
        if (res.DniNie != null && !ValidDniNie(res.DniNie)) res.Dudosos.Add("dni_nie");

        string nac = l2[..6]; char cdNac = l2[6]; char sexo = l2[7]; string cad = l2.Substring(8, 6); char cdCad = l2[14];
        string pais = l2.Substring(15, 3).Replace("<", "");
        res.FechaNacimiento = AAMMDDaFecha(nac, false);
        if (NoCuadra(cdNac, nac)) res.Dudosos.Add("fecha_nacimiento");
        res.Sexo = sexo == 'M' || sexo == 'F' ? sexo.ToString() : null;
        res.ValidezDocumento = AAMMDDaFecha(cad, true);
        if (NoCuadra(cdCad, cad)) res.Dudosos.Add("validez_documento");
        res.Nacionalidad = pais.Length > 0 ? pais : null;
        if (Mejoras.L10_Pais && pais.Length > 0)
        {
            var (cod, reparado, conocido) = Paises.Repara(pais);
            res.Nacionalidad = cod;
            if (reparado || !conocido) res.Dudosos.Add("nacionalidad");   // el código de país no tiene dígito de control
        }
        // L20: «Z1111111D» leído «21111111D» tiene la misma letra de control (Z cuenta como 2): si la nacionalidad no es española, un «DNI» que empieza por 0, 1 o 2 es un NIE con la X, Y o Z mal leída.
        if (Mejoras.L20_NieDigito && res.DniNie != null && res.Nacionalidad is { Length: > 0 } nacL20 && nacL20 != "ESP" && Regex.IsMatch(res.DniNie, @"^[012]\d{7}[A-Z]$"))
        {
            var candidato = "XYZ"[res.DniNie[0] - '0'] + res.DniNie[1..];
            if (ValidDniNie(candidato)) res.DniNie = candidato;
        }
        (res.PrimerApellido, res.SegundoApellido, res.Nombre) = PartirNombres(l3);
        // L14: sin «<<» (el OCR lo leyó como letras) el reparto apellidos/nombre no es fiable; los nombres no llevan dígito de control.
        if (Mejoras.L14_Cautela && !l3.TrimEnd('<').Contains("<<")) { res.Dudosos.Add("primer_apellido"); res.Dudosos.Add("segundo_apellido"); res.Dudosos.Add("nombre"); }
        // L19: una «palabra» de 12 letras o más en el nombre o los apellidos casi siempre son dos pegadas por un «&lt;» mal leído («ANAMARIACLUISA»): a revisar.
        if (Mejoras.L19_NombrePegado)
        {
            if (res.PrimerApellido?.Split(' ').Any(t => t.Length >= 12) == true) res.Dudosos.Add("primer_apellido");
            if (res.SegundoApellido?.Split(' ').Any(t => t.Length >= 12) == true) res.Dudosos.Add("segundo_apellido");
            if (res.Nombre?.Split(' ').Any(t => t.Length >= 12) == true) res.Dudosos.Add("nombre");
        }
        return res;
    }

    public static MrzResult RepararSeparadores(MrzResult res, string textoCorroborante)
    {
        var ap = res.PrimerApellido;
        if (string.IsNullOrEmpty(ap) || res.SegundoApellido != null || ap.Length < 3 || !ap[1..^1].Contains('K')) return res;
        var presentes = new HashSet<string>(Regex.Matches(Texto.Mayus(textoCorroborante), @"[A-ZÑ]{3,}").Select(m => m.Value));
        for (int i = 0; i < ap.Length; i++)
        {
            if (ap[i] != 'K' || i == 0 || i == ap.Length - 1) continue;
            string izq = ap[..i], der = ap[(i + 1)..];
            if (presentes.Contains(izq) && presentes.Contains(der)) { res.PrimerApellido = izq; res.SegundoApellido = der; break; }
        }
        if (res.Nombre != null && res.Nombre.EndsWith(" K")) res.Nombre = res.Nombre[..^2].Trim();
        return res;
    }

    public static bool EsCreible(MrzResult? r)
    {
        if (r == null) return false;
        if (r.DniNie != null && ValidDniNie(r.DniNie)) return true;
        return r.FechaNacimiento != null && r.ValidezDocumento != null
               && !r.Dudosos.Contains("fecha_nacimiento") && !r.Dudosos.Contains("validez_documento");
    }

    public static MrzResult? ParseaDesdeTexto(IEnumerable<string> lineas)
    {
        var lista = lineas as IList<string> ?? lineas.ToList();
        var l = ExtraeLineas(lista);
        if (l != null && l.Count > 0)
        {
            var r = ParseaTd1(l);
            if (EsCreible(r)) return r;
        }
        var visado = Mejoras.L27_Visado ? ParseaVisado(lista) : null;
        if (visado != null) return visado;
        return Mejoras.L2b_MrzRepara ? MrzRepara.Repara(lista) : null;
    }

    static string Limpia36(string linea)
    {
        var s = Regex.Replace(Texto.Mayus(linea), @"\s+", "");
        s = s.Replace('«', '<').Replace('»', '<').Replace('‹', '<').Replace('›', '<');
        s = Regex.Replace(s, @"[^A-Z0-9<]", "<");
        return s.Length < 36 ? s.PadRight(36, '<') : s[..36];
    }

    /// <summary>L27: visado con zona MRZ de 2 líneas de 36 (tipo V, formato B). Aporta nombre, apellidos, sexo, nacimiento, nacionalidad y validez; nunca el DNI/NIE (el nº del visado no lo es).
    /// Solo se acepta si cuadran los dígitos de control de nacimiento y validez. Los nombres no llevan dígito de control: siempre a revisar.</summary>
    public static MrzResult? ParseaVisado(IList<string> lineas)
    {
        var cand = lineas.Where(ParecidaAMrz).Select(Limpia36).ToList();
        for (int i = 0; i + 1 < cand.Count; i++)
        {
            string l1 = cand[i], l2 = cand[i + 1];
            if (!Regex.IsMatch(l1, @"^V[A-Z<][A-Z]{3}[A-Z<]") || !l1.TrimEnd('<').Contains("<<")) continue;
            if (!Regex.IsMatch(l2, @"^.{10}[A-Z<]{3}\d{6}.[MF<]\d{6}")) continue;
            string nac = l2.Substring(13, 6), cad = l2.Substring(21, 6); char cdNac = l2[19], cdCad = l2[27], sexo = l2[20];
            if (!char.IsDigit(cdNac) || DigitoControl(nac) != (int)char.GetNumericValue(cdNac)) continue;
            if (!char.IsDigit(cdCad) || DigitoControl(cad) != (int)char.GetNumericValue(cdCad)) continue;
            var res = new MrzResult { Reparada = true };
            res.FechaNacimiento = AAMMDDaFecha(nac, false);
            res.ValidezDocumento = AAMMDDaFecha(cad, true);
            res.Sexo = sexo == 'M' || sexo == 'F' ? sexo.ToString() : null;
            var pais = l2.Substring(10, 3).Replace("<", "");
            res.Nacionalidad = pais.Length > 0 ? pais : null;
            if (pais.Length > 0) { var (cod, reparado, conocido) = Paises.Repara(pais); res.Nacionalidad = cod; if (reparado || !conocido) res.Dudosos.Add("nacionalidad"); }
            (res.PrimerApellido, res.SegundoApellido, res.Nombre) = PartirNombres(l1[5..]);
            res.Dudosos.AddRange(new[] { "primer_apellido", "segundo_apellido", "nombre" });
            if (res.FechaNacimiento == null || res.ValidezDocumento == null) continue;
            return res;
        }
        return null;
    }
}
