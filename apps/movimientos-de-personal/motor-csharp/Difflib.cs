namespace Lector.Core;

/// <summary>
/// Port fiel de difflib.SequenceMatcher (Ratcliff/Obershelp) para cadenas cortas (&lt;200 caracteres,
/// sin heurística de "autojunk"): ratio() y get_close_matches(n=1). Las reglas del lector (geo, callejero, domicilio)
/// dependen de estos parecidos y de sus umbrales, así que tienen que dar exactamente lo mismo que Python.
/// </summary>
public static class Difflib
{
    public static double Ratio(string a, string b)
    {
        int total = a.Length + b.Length;
        if (total == 0) return 1.0;
        return 2.0 * Coincidencias(a, b) / total;
    }

    static int Coincidencias(string a, string b)
    {
        var b2j = new Dictionary<char, List<int>>();
        for (int j = 0; j < b.Length; j++)
        {
            if (!b2j.TryGetValue(b[j], out var l)) b2j[b[j]] = l = new();
            l.Add(j);
        }
        int suma = 0;
        var pila = new Stack<(int alo, int ahi, int blo, int bhi)>();
        pila.Push((0, a.Length, 0, b.Length));
        while (pila.Count > 0)
        {
            var (alo, ahi, blo, bhi) = pila.Pop();
            var (i, j, k) = MasLarga(a, b, b2j, alo, ahi, blo, bhi);
            if (k > 0)
            {
                suma += k;
                if (alo < i && blo < j) pila.Push((alo, i, blo, j));
                if (i + k < ahi && j + k < bhi) pila.Push((i + k, ahi, j + k, bhi));
            }
        }
        return suma;
    }

    static (int i, int j, int k) MasLarga(string a, string b, Dictionary<char, List<int>> b2j, int alo, int ahi, int blo, int bhi)
    {
        int besti = alo, bestj = blo, bestsize = 0;
        var j2len = new Dictionary<int, int>();
        for (int i = alo; i < ahi; i++)
        {
            var nuevo = new Dictionary<int, int>();
            if (b2j.TryGetValue(a[i], out var lista))
            {
                foreach (var j in lista)
                {
                    if (j < blo) continue;
                    if (j >= bhi) break;
                    int k = (j2len.TryGetValue(j - 1, out var previo) ? previo : 0) + 1;
                    nuevo[j] = k;
                    if (k > bestsize) { besti = i - k + 1; bestj = j - k + 1; bestsize = k; }
                }
            }
            j2len = nuevo;
        }
        return (besti, bestj, bestsize);
    }

    /// <summary>get_close_matches(palabra, posibilidades, n=1, cutoff): la de mayor parecido (empates: la mayor por orden de código).</summary>
    public static string? MejorParecida(string palabra, IEnumerable<string> posibilidades, double corte)
    {
        string? mejor = null; double mejorScore = -1;
        foreach (var x in posibilidades)
        {
            double r = Ratio(x, palabra);     // set_seq2(palabra), set_seq1(x)
            if (r < corte) continue;
            if (mejor == null || r > mejorScore || (r == mejorScore && string.CompareOrdinal(x, mejor) > 0)) { mejor = x; mejorScore = r; }
        }
        return mejor;
    }
}
