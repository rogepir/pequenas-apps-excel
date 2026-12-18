using System.Text.RegularExpressions;

namespace Lector.Core;

// ---------------------------------------------------------------- L102: el nombre impreso manda cuando la banda no se lee igual dos veces
public static partial class DatosDelAnverso
{
    static readonly Regex ReNombreImpreso = new(@"^[A-Z][A-Z '.\-]{2,40}$", RegexOptions.CultureInvariant);
    static readonly HashSet<string> RotulosDelAnverso = new() { "APELLIDOS", "NOMBRE", "SEXO", "NACIONALIDAD", "NACIMIENTO", "EMISION", "VALIDEZ", "NUMSOPORTE", "SOPORTE" };
    const int LetrasMinimasDelNombre = 3;
    const int DistanciaMaximaConLaBanda = 1;   // letras de diferencia con una de las dos lecturas de la banda
    const int DistanciaMaximaConElDato = 2;    // una línea de nombres que no se parece al dato leído de la banda es de otra banda
    const int RellenoDeLaBanda = 2;            // «<<» mal leídos como letras (K, C, S…) al final de la línea

    /// <summary>
    /// Los apellidos y el nombre de la banda no llevan dígito de control. Si los dos reconocedores leen distinto el nombre de la línea 3 («ANITA» / «ANTTA») y lo
    /// impreso bajo «NOMBRE» (igual en las dos lecturas, en el anverso de la misma persona) se parece a una de ellas a una letra o menos, el nombre es el impreso.
    /// Va a revisar, y la página del anverso cuenta como origen de la identidad: solo otro papel distinto con el mismo DNI/NIE puede confirmarlo.
    /// </summary>
    public static void NombreImpresoSobreLaBanda(List<Pagina> paginas, MrzResult mrz, Dictionary<string, string> datos, List<string> dudosos, List<string> notas,
        Action<string, Pagina?, string> origen, List<string> origenesIdentidad)
    {
        if (mrz.EsTd3 || !datos.TryGetValue("nombre", out var actual) || string.IsNullOrEmpty(actual)) return;
        var lecturas = NombresDeLasDosLecturas(paginas, Texto.Plano(actual));
        if (lecturas.Count < 2) return;                                   // las dos lecturas dicen lo mismo, o solo hay una
        foreach (var pag in AnversosDeEstaPersona(paginas, datos, Mejoras.L63b_AnversoEstricto))
        {
            var impreso = RotuloYValor.Valor(pag, c => Texto.Plano(c.Texto) is "NOMBRE" or "NOMBRES", LeeNombre, c => RotulosDelAnverso.Contains(Texto.Plano(c.Texto)), Texto.Plano);
            if (impreso == null) continue;
            var plano = Texto.Plano(impreso);
            if (plano.Length < LetrasMinimasDelNombre || plano == Texto.Plano(actual)) continue;
            if (!lecturas.Any(l => SeParece(plano, l))) continue;
            datos["nombre"] = Texto.Colapsa(Texto.Mayus(impreso));
            if (!dudosos.Contains("nombre")) dudosos.Add("nombre");
            origenesIdentidad.Add(pag.Origen ?? "");
            origen("nombre", pag, "anverso, bajo su rótulo: la banda MRZ no se lee igual con los dos reconocedores y no tiene dígito de control; revisar");
            notas.Add("El nombre de la banda MRZ se leyó distinto con cada reconocedor; se toma el impreso en el anverso. Compruébalo.");
            return;
        }
    }

    static string? LeeNombre(string t)
    {
        var m = Texto.Colapsa(Texto.Mayus(Texto.SinAcentos(t)));
        return ReNombreImpreso.IsMatch(m) ? m : null;
    }

    /// <summary>Lo que dice la línea de nombres de la banda con cada reconocedor, sin el relleno, si las dos lecturas difieren; vacío si coinciden o no hay segunda lectura.</summary>
    static List<string> NombresDeLasDosLecturas(List<Pagina> paginas, string actual)
    {
        var distintos = new List<string>();
        foreach (var caja in paginas.SelectMany(p => p.Cajas).Where(c => c.TieneSegundaLectura))
        {
            var uno = NombreDeLaLineaTres(caja.Texto); var otro = NombreDeLaLineaTres(caja.TextoOtro!);
            if (uno == null || otro == null || uno == otro) continue;
            if (Distancia(uno, actual) > DistanciaMaximaConElDato && Distancia(otro, actual) > DistanciaMaximaConElDato) continue;   // la línea de otra persona (otra banda del expediente)
            foreach (var l in new[] { uno, otro }) if (!distintos.Contains(l)) distintos.Add(l);
        }
        return distintos;
    }

    /// <summary>«DEMO&lt;PRUEBA&lt;&lt;ANITA&lt;&lt;&lt;» → «ANITA» (solo letras): lo que va tras el primer «&lt;&lt;». Null si el renglón no tiene forma de línea de nombres.</summary>
    static string? NombreDeLaLineaTres(string texto)
    {
        var s = Texto.Mayus(texto).Replace(" ", "");
        if (s.Any(char.IsDigit)) return null;
        int i = s.IndexOf("<<", StringComparison.Ordinal);
        if (i < 2) return null;
        var resto = s[(i + 2)..].TrimEnd('<');
        if (resto.Length < LetrasMinimasDelNombre || resto.Contains("<<")) return null;
        var plano = Texto.Plano(resto);
        return plano.Length >= LetrasMinimasDelNombre ? plano : null;
    }

    /// <summary>A una letra o menos de la lectura de la banda (también sin la ristra de relleno del final, que a veces sale como letras).</summary>
    static bool SeParece(string impreso, string lectura)
    {
        if (Distancia(impreso, lectura) <= DistanciaMaximaConLaBanda) return true;
        // «ANAKKK»: relleno leído como letras
        for (int quitar = RellenoDeLaBanda; quitar <= 6 && lectura.Length - quitar >= LetrasMinimasDelNombre; quitar++)
            if (lectura[^quitar..].All(c => "KCSEXL".Contains(c)) && Distancia(impreso, lectura[..^quitar]) <= DistanciaMaximaConLaBanda) return true;
        return false;
    }

    static int Distancia(string a, string b)
    {
        var d = new int[a.Length + 1, b.Length + 1];
        for (int i = 0; i <= a.Length; i++) d[i, 0] = i;
        for (int j = 0; j <= b.Length; j++) d[0, j] = j;
        for (int i = 1; i <= a.Length; i++)
            for (int j = 1; j <= b.Length; j++)
                d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
        return d[a.Length, b.Length];
    }
}
