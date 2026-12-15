using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L11: MRZ de pasaporte (TD3, 2 líneas de 44). El lector original solo entendía la del DNI/NIE (TD1, 3 líneas de 30), así que un pasaporte
/// no aportaba nada. La línea 2 lleva dígitos de control (número, nacimiento, caducidad, número personal y compuesto) y se exige que cuadren;
/// la línea 1 (nombres) no los lleva, por eso lo que salga de ella se marca siempre a revisar.
/// </summary>
public static class MrzTd3
{
    static readonly HashSet<string> ParticulasAp = new() { "EL", "AL", "DE", "DEL", "LA", "LAS", "LOS", "DA", "DAS", "DO", "DOS", "VAN", "VON", "DER", "DEN", "TER", "BEN", "BIN", "ABU", "SAN", "SANTA", "DI", "MC", "MAC" };
    static readonly Dictionary<char, char> ADigito = new() { ['O'] = '0', ['Q'] = '0', ['D'] = '0', ['I'] = '1', ['L'] = '1', ['Z'] = '2', ['S'] = '5', ['B'] = '8', ['G'] = '6', ['T'] = '7' };

    static string Limpia(string linea)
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

    public static MrzResult? Parsea(IEnumerable<string> lineas)
    {
        var crudas = lineas.Where(Mrz.ParecidaAMrz).Select(Limpia).Where(s => s.Length is >= 36 and <= 48).ToList();
        if (crudas.Count == 0) return null;
        string? mejor = null; int mp = -1;
        foreach (var c in crudas)
            foreach (var v in A44(c))
            {
                var a = Aplica2(v); int p = Puntos(a);
                if (p > mp) { mp = p; mejor = a; }
            }
        if (mejor == null || !Cd(mejor, 13, 6, 19) || !Cd(mejor, 21, 6, 27)) return null;   // las dos fechas con su dígito de control
        var res = new MrzResult { Reparada = true };
        var num = mejor[..9].TrimEnd('<'); res.NumeroSoporte = num.Length > 0 ? num : null;
        if (!Cd(mejor, 0, 9, 9)) res.Dudosos.Add("numero_soporte");
        res.FechaNacimiento = Mrz.AAMMDDaFecha(mejor.Substring(13, 6), false);
        res.ValidezDocumento = Mrz.AAMMDDaFecha(mejor.Substring(21, 6), true);
        var sexo = mejor[20]; res.Sexo = sexo is 'M' or 'F' ? sexo.ToString() : null;
        var (cod, rep, conocido) = Paises.Repara(mejor.Substring(10, 3).Replace("<", ""));
        res.Nacionalidad = cod.Length > 0 ? cod : null;
        if (rep || !conocido) res.Dudosos.Add("nacionalidad");
        if (res.FechaNacimiento == null) return null;
        // Línea 1 (sin dígitos de control): P<PAIS APELLIDOS<<NOMBRES
        foreach (var c in crudas.Where(x => x.StartsWith('P') && x.Contains("<<")))
        {
            var cuerpo = c.Length > 5 ? c[5..].TrimEnd('<') : "";
            int ix = cuerpo.IndexOf("<<", StringComparison.Ordinal);
            if (ix < 1) continue;
            var ap = cuerpo[..ix].Split('<', StringSplitOptions.RemoveEmptyEntries); var no = cuerpo[(ix + 2)..].Split('<', StringSplitOptions.RemoveEmptyEntries);
            if (ap.Length == 0 || no.Length == 0 || !ap.All(a => Regex.IsMatch(a, "^[A-Z]{2,}$")) || !no.All(a => Regex.IsMatch(a, "^[A-Z]{2,}$"))) continue;
            res.PrimerApellido = ap[0]; res.SegundoApellido = ap.Length > 1 ? string.Join(" ", ap.Skip(1)) : null; res.Nombre = string.Join(" ", no);
            if (Mejoras.L16_ParticulaTd3 && ap.Length > 1 && ParticulasAp.Contains(ap[0]))
            {
                // L16: «EL<EJEMPLO» es un solo apellido con partícula, no «EL» + «EJEMPLO»: se une la partícula (y las que la siguen) con la palabra siguiente.
                int n = 1; while (n < ap.Length - 1 && ParticulasAp.Contains(ap[n])) n++;
                res.PrimerApellido = string.Join(" ", ap.Take(n + 1)); res.SegundoApellido = ap.Length > n + 1 ? string.Join(" ", ap.Skip(n + 1)) : null;
            }
            break;
        }
        foreach (var c in new[] { "primer_apellido", "segundo_apellido", "nombre" }) res.Dudosos.Add(c);   // sin dígito de control
        return res;
    }
}
