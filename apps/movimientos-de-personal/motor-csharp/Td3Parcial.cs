using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L86 y L87: la banda del pasaporte cuando el OCR ha perdido el principio de las líneas (el «P&lt;PAIS» de la primera, el «LV» y la «A» de la segunda)
/// o ha leído cifras por letras en los nombres («MUE5TRA», «PEDR0»). Los datos que se sacan de aquí siempre van a revisar: la línea de nombres
/// no tiene dígitos de control, así que se pide además que cada palabra esté impresa en la propia página, fuera de la banda.
/// </summary>
public static class Td3Parcial
{
    /// <summary>Cuántos caracteres puede haber perdido la línea 2 por delante de las fechas (en la banda entera van 13) y cuántos se piden como mínimo para fiarse del hueco.</summary>
    const int InicioMinimo = 8, InicioMaximo = 13;
    const int RellenosMinimos = 3;

    static readonly Regex ReFechas = new(@"(?<nac>[0-9OQDILZSBGT]{6})(?<cdn>[0-9OQDILZSBGT])(?<sexo>[MF<])(?<cad>[0-9OQDILZSBGT]{6})(?<cdc>[0-9OQDILZSBGT])", RegexOptions.CultureInvariant);
    static readonly Dictionary<char, char> ALetra = new() { ['0'] = 'O', ['1'] = 'I', ['5'] = 'S', ['8'] = 'B', ['2'] = 'Z', ['6'] = 'G' };

    static string Cifras(string g) => new(g.Select(c => MrzTd3.ADigito.GetValueOrDefault(c, c)).ToArray());

    /// <summary>
    /// L87: línea 2 sin el principio. Se ancla en el único sitio fiable: las dos fechas con su dígito de control (y la letra del sexo entre ellas), a la altura
    /// que les toca. Número de pasaporte y país no se pueden leer de lo que queda: van vacíos y a revisar (el país lo suple el código impreso arriba).
    /// </summary>
    internal static string? NucleoPorFechas(string linea)
    {
        if (linea.Count(c => c == '<') < RellenosMinimos) return null;
        for (var m = ReFechas.Match(linea); m.Success; m = ReFechas.Match(linea, m.Index + 1))
        {
            if (m.Index is < InicioMinimo or > InicioMaximo) continue;
            string nac = Cifras(m.Groups["nac"].Value), cdn = Cifras(m.Groups["cdn"].Value), cad = Cifras(m.Groups["cad"].Value), cdc = Cifras(m.Groups["cdc"].Value);
            if (!char.IsDigit(cdn[0]) || !char.IsDigit(cdc[0])) continue;
            if (Mrz.DigitoControl(nac) != cdn[0] - '0' || Mrz.DigitoControl(cad) != cdc[0] - '0') continue;
            return (new string('<', 10) + "<<<" + nac + cdn + m.Groups["sexo"].Value + cad + cdc).PadRight(44, '<');
        }
        return null;
    }

    /// <summary>Palabras de la página que están impresas (no en la banda), en las dos lecturas.</summary>
    static HashSet<string> PalabrasImpresas(Pagina pag)
    {
        var palabras = new HashSet<string>();
        foreach (var c in pag.Cajas)
            foreach (var t in new[] { c.Texto, c.TextoOtro ?? "" })
            {
                if (t.Contains('<')) continue;
                foreach (Match m in Regex.Matches(Texto.Mayus(Texto.SinAcentos(t)), "[A-Z]{2,}")) palabras.Add(m.Value);
            }
        return palabras;
    }

    static string ConLetras(string trozo) => new(trozo.Select(c => ALetra.GetValueOrDefault(c, c)).ToArray());

    /// <summary>La primera palabra de los apellidos puede llevar pegado lo que quedó del «P&lt;PAIS»: se queda con su final más largo que esté impreso.</summary>
    static string? SinElPrefijo(string palabra, HashSet<string> impresas)
    {
        if (impresas.Contains(palabra)) return palabra;
        for (int i = 1; i <= Math.Min(4, palabra.Length - 2); i++)
            if (impresas.Contains(palabra[i..])) return palabra[i..];
        return null;
    }

    /// <summary>
    /// L86: apellidos y nombre de la línea 1 de la banda, de cualquiera de las dos lecturas, con cifras cambiadas por las letras que suelen ser y el «P&lt;PAIS»
    /// de delante quitado. Se acepta solo si todas las palabras están impresas en la página. null si no.
    /// </summary>
    internal static (string? primer, string? segundo, string nombre)? Nombres(Pagina pag)
    {
        var impresas = PalabrasImpresas(pag);
        if (impresas.Count == 0) return null;
        foreach (var lineas in new[] { pag.Lineas, pag.Alternativa().Lineas })
            foreach (var cruda in lineas.Where(l => l.Contains("<<")))
            {
                var cuerpo = MrzTd3.Limpia(cruda).TrimEnd('<');
                bool intacta = cuerpo.StartsWith("P<") && cuerpo.Length > 5;
                if (intacta) cuerpo = cuerpo[5..];
                if (MrzTd3.PartesDelCuerpo(cuerpo, ConLetras) is not { } partes) continue;
                var (ap, no) = partes;
                if (!intacta && SinElPrefijo(ap[0], impresas) is { } primera) ap[0] = primera;
                if (!ap.Concat(no).All(impresas.Contains)) continue;
                var (primer, segundo) = MrzTd3.CortaApellidos(ap, Mejoras.L16_ParticulaTd3);
                return (primer, segundo, string.Join(" ", no));
            }
        return null;
    }
}
