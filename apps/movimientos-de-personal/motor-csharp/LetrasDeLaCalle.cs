using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L66: cifras coladas en el nombre de una calle («C. MAJ0R» → «C. MAJOR») y letras coladas en el portal («2O» → «20»).
/// Lo primero es seguro porque ningún nombre de vía mezcla cifras y letras en una palabra, pero no si hay dos cifras seguidas:
/// «11DESETEMBRE» es un 11 pegado al «de setembre», no dos «I». Lo segundo solo se hace si el otro reconocedor leyó ese mismo número
/// como portal (el primero que trae), porque «2B» sí existe. Lo que se toca va siempre a revisar.
/// </summary>
public static class LetrasDeLaCalle
{
    static readonly Dictionary<char, char> ALetra = new() { ['0'] = 'O', ['1'] = 'I', ['5'] = 'S', ['8'] = 'B' };
    static readonly Dictionary<char, char> ACifra = new() { ['O'] = '0', ['D'] = '0', ['Q'] = '0', ['I'] = '1', ['L'] = '1', ['Z'] = '2', ['A'] = '4', ['S'] = '5', ['G'] = '6', ['T'] = '7', ['B'] = '8' };
    static readonly Regex RePortalConLetra = new(@"^\d{1,3}[A-Z]$", RegexOptions.CultureInvariant);
    static readonly Regex ReNumeroPegado = new(@"\d{2,}", RegexOptions.CultureInvariant);
    const int LetrasMinimas = 3;

    /// <returns>El domicilio reparado y si se ha tocado algo.</returns>
    public static (string texto, bool cambiado) Repara(string domicilio, string? otraLectura)
    {
        var piezas = domicilio.Split(' ');
        var otras = (otraLectura ?? "").ToUpperInvariant().Split(new[] { ' ', ',', '.' }, StringSplitOptions.RemoveEmptyEntries);
        var otroPortal = otras.Skip(1).FirstOrDefault(t => char.IsAsciiDigit(t[0]));
        bool yaHayPortal = false;
        for (int i = 0; i < piezas.Length; i++)
        {
            var pieza = piezas[i].ToUpperInvariant();
            if (!yaHayPortal && pieza.Count(char.IsLetter) >= LetrasMinimas && pieza.Any(char.IsAsciiDigit)) { piezas[i] = SinCifras(pieza); continue; }
            if (pieza.Length == 0 || !char.IsAsciiDigit(pieza[0])) continue;
            if (!yaHayPortal && i > 0 && RePortalConLetra.IsMatch(pieza) && ACifra.TryGetValue(pieza[^1], out var cifra) && (Mejoras.L66b_CifrasEntreLetras ? otroPortal == pieza[..^1] + cifra : otras.Contains(pieza[..^1] + cifra)))
                piezas[i] = pieza[..^1] + cifra;
            yaHayPortal = true;
        }
        var texto = string.Join(" ", piezas);
        return (texto, !string.Equals(texto, domicilio, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>
    /// Cada cifra suelta pasa a su letra («MAJ0R», «1NDUSTRIA»), pero solo si todas la tienen y no acaba en cifra (sería el portal pegado).
    /// Dos cifras seguidas son un número pegado al nombre («11DESETEMBRE», «18DEJULIO»), no dos letras: así se queda.
    /// </summary>
    static string SinCifras(string palabra)
    {
        if (char.IsAsciiDigit(palabra[^1]) || palabra.Any(c => char.IsAsciiDigit(c) && !ALetra.ContainsKey(c))) return palabra;
        if (!Mejoras.L66b_CifrasEntreLetras) return new string(palabra.Select(c => ALetra.GetValueOrDefault(c, c)).ToArray());   // antes
        return ReNumeroPegado.IsMatch(palabra) ? palabra : new string(palabra.Select(c => ALetra.GetValueOrDefault(c, c)).ToArray());
    }
}
