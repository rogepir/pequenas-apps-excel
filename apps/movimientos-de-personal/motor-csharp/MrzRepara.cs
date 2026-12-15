using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L2b: reparación de la banda MRZ (TD1, 3 líneas de 30) cuando el OCR se come o se inventa un carácter o confunde letras y dígitos.
/// Solo se acepta una reparación si los dígitos de control cuadran (nacimiento, caducidad y, cuando se puede, número de documento,
/// letra del DNI y dígito compuesto): la probabilidad de aceptar algo falso por azar es mínima. Si no cuadra, no se toca nada.
/// </summary>
public static class MrzRepara
{
    // Plantilla por posición. D = dígito, L = letra, S = M/F/<, A = cualquiera
    const string PlantillaL1 = "LLLAAAAAAAAADAAAAAAAAAAAAAAAAA";   // 0-1 tipo, 2-4 país, 5-13 nº documento, 14 dígito de control
    const string PlantillaL2 = "DDDDDDDSDDDDDDDLLLAAAAAAAAAAAD";   // nacimiento+cd, sexo, caducidad+cd, nacionalidad, relleno, cd compuesto
    const string PlantillaL3 = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

    static readonly Dictionary<char, char> ADigito = new() { ['O'] = '0', ['Q'] = '0', ['D'] = '0', ['I'] = '1', ['L'] = '1', ['Z'] = '2', ['S'] = '5', ['B'] = '8', ['G'] = '6', ['T'] = '7' };
    static readonly Dictionary<char, char> ALetra = new() { ['0'] = 'O', ['1'] = 'I', ['5'] = 'S', ['8'] = 'B', ['2'] = 'Z', ['6'] = 'G' };

    static string Limpia(string linea)
    {
        var s = Regex.Replace(Texto.Mayus(linea), @"\s+", "");
        s = s.Replace('«', '<').Replace('»', '<').Replace('‹', '<').Replace('›', '<');
        return Regex.Replace(s, @"[^A-Z0-9<]", "<");
    }

    /// <summary>Variantes de 30 caracteres de una línea cruda (inserta/borra un carácter si mide 29/31; ventanas si es más larga).</summary>
    static IEnumerable<string> Variantes(string s)
    {
        if (s.Length == 30) { yield return s; yield break; }
        if (s.Length == 29) { for (int i = 0; i <= 29; i++) yield return s.Insert(i, "<"); yield break; }
        if (s.Length == 31) { for (int i = 0; i < 31; i++) yield return s.Remove(i, 1); yield break; }
        if (s.Length > 31 && s.Length <= 34) { for (int o = 0; o + 30 <= s.Length; o++) yield return s.Substring(o, 30); yield break; }
        if (s.Length == 28) { for (int i = 0; i <= 28; i++) for (int j = i; j <= 29; j++) { var t = s.Insert(i, "<"); yield return t.Insert(Math.Min(j + 1, t.Length), "<"); } }
    }

    static string Aplica(string s, string plantilla)
    {
        var c = s.ToCharArray();
        for (int i = 0; i < 30; i++)
        {
            if (plantilla[i] == 'D' && ADigito.TryGetValue(c[i], out var d)) c[i] = d;
            else if (plantilla[i] == 'L' && ALetra.TryGetValue(c[i], out var l)) c[i] = l;
        }
        return new string(c);
    }

    static int Cd(string s, int ini, int len, int cdPos, string linea)
    {
        char c = linea[cdPos];
        return char.IsDigit(c) && Mrz.DigitoControl(s.Substring(ini, len)) == c - '0' ? 1 : 0;
    }

    static int PuntosL1(string l) => 3 * Cd(l, 5, 9, 14, l) + (l[0] == 'I' ? 1 : 0) + (l.Substring(2, 3) == "ESP" ? 1 : 0);
    static int PuntosL2(string l) => 3 * Cd(l, 0, 6, 6, l) + 3 * Cd(l, 8, 6, 14, l) + ("MF<".Contains(l[7]) ? 1 : 0) + (Regex.IsMatch(l.Substring(15, 3), "^[A-Z]{3}$") ? 1 : 0);
    static int PuntosL3(string l) => (l.TrimEnd('<').Contains("<<") ? 2 : 0) + (l.Any(char.IsDigit) ? 0 : 2);

    static string Mejor(string cruda, string plantilla, Func<string, int> puntos)
    {
        string? mejor = null; int mp = -1;
        foreach (var v in Variantes(cruda))
        {
            var a = Aplica(v, plantilla); int p = puntos(a);
            if (p > mp) { mp = p; mejor = a; }
        }
        return mejor ?? "";
    }

    /// <summary>Devuelve el resultado MRZ reparado o null si ninguna combinación cuadra.</summary>
    public static MrzResult? Repara(IEnumerable<string> lineas)
    {
        var crudas = lineas.Where(Mrz.ParecidaAMrz).Select(Limpia).Where(s => s.Length is >= 28 and <= 34).ToList();
        if (crudas.Count < 3) return null;
        if (crudas.Count > 6) crudas = crudas.Skip(crudas.Count - 6).ToList();
        var r1 = crudas.Select(c => Mejor(c, PlantillaL1, PuntosL1)).ToList();
        var r2 = crudas.Select(c => Mejor(c, PlantillaL2, PuntosL2)).ToList();
        var r3 = crudas.Select(c => Mejor(c, PlantillaL3, PuntosL3)).ToList();
        MrzResult? mejor = null; int mejorP = -1;
        if (Environment.GetEnvironmentVariable("LECTOR_DEBUG") == "1")
            for (int i = 0; i < crudas.Count; i++)
                Console.Error.WriteLine($"[mrz] linea {i} len={crudas[i].Length} p1={PuntosL1(r1[i])} p2={PuntosL2(r2[i])} p3={PuntosL3(r3[i])} cd2: nac={Cd(r2[i], 0, 6, 6, r2[i])} cad={Cd(r2[i], 8, 6, 14, r2[i])}  cd1doc={Cd(r1[i], 5, 9, 14, r1[i])}");
        for (int i = 0; i < crudas.Count; i++)
            for (int j = 0; j < crudas.Count; j++)
            {
                if (j == i || r1[i].Length != 30 || r2[j].Length != 30) continue;
                for (int k = 0; k < crudas.Count; k++)
                {
                    if (k == i || k == j || r3[k].Length != 30) continue;
                    int p = PuntosL1(r1[i]) + PuntosL2(r2[j]) + PuntosL3(r3[k]);
                    // dígito compuesto de la línea 2 (posición 29)
                    string comp = r1[i].Substring(5, 25) + r2[j][..7] + r2[j].Substring(8, 7) + r2[j].Substring(18, 11);
                    if (char.IsDigit(r2[j][29]) && Mrz.DigitoControl(comp) == r2[j][29] - '0') p += 3;
                    if (p <= mejorP) continue;
                    var res = Mrz.ParseaTd1(new List<string> { r1[i], r2[j], r3[k] });
                    // exigencia: fecha de nacimiento con su dígito de control correcto y (DNI/NIE válido o caducidad también cuadrada).
                    // Una caducidad que no cuadra se deja marcada como dudosa (ParseaTd1 ya lo hace); nunca se inventa.
                    if (res == null || res.FechaNacimiento == null || res.Dudosos.Contains("fecha_nacimiento")) continue;
                    bool nieOk = res.DniNie != null && Mrz.ValidDniNie(res.DniNie);
                    if (!nieOk && (res.ValidezDocumento == null || res.Dudosos.Contains("validez_documento"))) continue;
                    // los apellidos, el nombre y la nacionalidad no tienen dígito de control: tras una reparación se marcan siempre a revisar
                    res.Reparada = true;
                    foreach (var c in new[] { "primer_apellido", "segundo_apellido", "nombre", "nacionalidad" }) if (!res.Dudosos.Contains(c)) res.Dudosos.Add(c);
                    mejor = res; mejorP = p;
                }
            }
        return mejor;
    }
}
