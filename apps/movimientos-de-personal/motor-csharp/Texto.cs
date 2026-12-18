using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Reloj sustituible para las pruebas (el Python usa date.today()).</summary>
public static class Reloj
{
    public static Func<DateTime> Ahora = () => DateTime.Now;
    public static DateTime Hoy => Ahora().Date;
}

/// <summary>Equivalencias exactas con las funciones de texto de Python que usan las reglas.</summary>
public static class Texto
{
    /// <summary>str.upper() de Python (expande ß a SS).</summary>
    public static string Mayus(string s) => s.ToUpperInvariant().Replace("ß", "SS").Replace("ẞ", "SS");

    /// <summary>unicodedata.normalize("NFKD", s).encode("ascii","ignore").decode()</summary>
    public static string SinAcentos(string s)
    {
        var n = s.Normalize(NormalizationForm.FormKD);
        var sb = new StringBuilder(n.Length);
        foreach (var c in n) if (c < 128) sb.Append(c);
        return sb.ToString();
    }

    /// <summary>" ".join(s.split()): recorta y colapsa espacios.</summary>
    public static string Colapsa(string s) =>
        string.Join(" ", s.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    /// <summary>Solo letras y cifras en mayúsculas y sin acentos: para comparar rótulos y nombres sin que cuenten los espacios, los signos ni el OCR de los separadores.</summary>
    public static string Plano(string? s) => Regex.Replace(Mayus(SinAcentos(s ?? "")), "[^A-Z0-9]", "");
}
