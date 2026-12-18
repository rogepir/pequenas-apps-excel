using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// El final de una dirección: portal, escalera, piso y puerta («12 P02 0003», «SN BJ», «7 B ENT 1»).
/// El callejero solo conoce la calle, así que esto es lo único que mira si ese final tiene sentido. El DNI y la TIE lo
/// imprimen siempre con las mismas piezas; lo que no encaje en ninguna no se puede dar por bueno.
/// </summary>
public static class RestoDomicilio
{
    /// <param name="Texto">El final, con las letras y cifras confundidas ya arregladas.</param>
    /// <param name="Completo">Todas las piezas se reconocen. No dice que sean las correctas: solo que tienen forma de dirección.</param>
    /// <param name="Reparado">Se ha cambiado algo de lo leído.</param>
    public sealed record Analisis(string Texto, bool Completo, bool Reparado);

    const RegexOptions O = RegexOptions.CultureInvariant;
    static readonly Regex RePortal = new(@"^(?:\d{1,5}[A-Z]?|\d{1,4}-\d{1,4}|S/?N)$", O);
    static readonly Regex RePlanta = new(@"^(?:P\d{2}|A\d{2}|PBJ|P?BA?J(?:OS?|A)?|BXS?|BAIXOS|ENT?(?:LO|L)?|ENTRESUELO|PR(?:AL|L|INCIPAL)?|AT(?:ICO|IC)?|SAT|SOT|\d{1,2}[ºª]?)$", O);
    static readonly Regex ReZona = new(@"^(?:IZQ?|IZDA|DR|DCHA|DTA|ESQ|ESC?|ESCA?|BL|BLQ?|BQ|PAT|PTA?|INT|EXT|CEN|CTR|[A-Z])$", O);
    static readonly Regex RePuerta = new(@"^(?:\d{1,4}[A-Zºª]?|[A-Z])$", O);
    static readonly Regex RePlantaConfusa = new(@"^P[O0QD][\dOIL]$", O);
    static readonly Regex ReSoloPCero = new(@"^P[O0QD]$", O);
    static readonly Regex ReCifrasConfusas = new(@"^(?=.*\d)[\dOQIL|]{2,5}$", O);
    static readonly Regex RePuntuacion = new(@"[.,;]+", O);
    static readonly Regex RePuntuacionSuelta = new(@"(?<!\d)[.,;]+|[.,;]+(?!\d)", O);   // la que no va entre dos cifras

    public static Analisis Analiza(string? resto)
    {
        // «12,5» (km) no es portal 12 y puerta 5: con L62b una coma o un punto entre cifras no se quita, y la pieza «12,5» no tiene forma de portal
        var leido = (Mejoras.L62b_ContrasteReal ? RePuntuacionSuelta : RePuntuacion).Replace(Texto.Mayus(resto ?? ""), " ");
        var piezas = leido.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
        if (piezas.Count == 0) return new Analisis("", false, false);
        var fijas = Repara(piezas);
        var texto = string.Join(" ", fijas);
        return new Analisis(texto, TienenForma(fijas), texto != string.Join(" ", piezas));
    }

    static List<string> Repara(List<string> piezas)
    {
        var salida = new List<string>();
        for (int i = 0; i < piezas.Count; i++)
        {
            var p = piezas[i];
            // «P0 3» o «PO 3»: el piso va siempre con dos cifras, así que «P0» solo no existe y la cifra suelta es la suya
            if (i > 0 && ReSoloPCero.IsMatch(p) && i + 1 < piezas.Count && Regex.IsMatch(piezas[i + 1], @"^\d$", O)) { salida.Add("P0" + piezas[++i]); continue; }
            if (i > 0 && RePlantaConfusa.IsMatch(p)) { salida.Add("P0" + Cifras(p[2..])); continue; }
            if (i > 0 && p is "P8J" or "PB1" or "P81") { salida.Add("PBJ"); continue; }
            salida.Add(ReCifrasConfusas.IsMatch(p) ? Cifras(p) : p);
        }
        return salida;
    }

    static string Cifras(string s) => s.Replace('O', '0').Replace('Q', '0').Replace('I', '1').Replace('L', '1').Replace('|', '1');

    static bool TienenForma(List<string> p)
    {
        if (!RePortal.IsMatch(p[0]) || p.Count > 6) return false;
        for (int i = 1; i < p.Count; i++)
            if (!RePlanta.IsMatch(p[i]) && !ReZona.IsMatch(p[i]) && !RePuerta.IsMatch(p[i])) return false;
        return true;
    }

    /// <summary>
    /// Junta dos lecturas de la misma dirección. Solo queda contrastada si el final tiene forma de dirección y la segunda lectura
    /// termina en las mismas letras y cifras. Se compara sin espacios, porque el segundo reconocedor suele pegar las palabras.
    /// Si solo la segunda tiene forma, se queda su final, pero a revisar.
    /// </summary>
    /// <param name="segundaLeida">La dirección tal como la leyó el otro reconocedor, sin corregir.</param>
    public static (string texto, bool contrastado) Contrasta(Correccion primera, string? segundaLeida, Correccion segunda)
    {
        var a = Analiza(primera.Resto); var b = Analiza(segunda.Resto);
        bool mismaCalle = segunda.Validada && segunda.Oficial == primera.Oficial;
        var final = !a.Completo && mismaCalle && b.Completo ? b : a;
        bool contrastado = a.Completo && TerminaIgual(SoloPiezas(segundaLeida), SoloPiezas(a.Texto)) && !RepiteNumeroDeLaCalle(primera.Oficial, a.Texto);
        if (final.Texto.Length == 0 || !primera.Texto.EndsWith(primera.Resto, StringComparison.Ordinal)) return (primera.Texto, contrastado);
        return (primera.Texto[..^primera.Resto.Length] + final.Texto, contrastado);
    }

    /// <summary>Lo leído sin espacios ni signos y con las letras y cifras confundidas igualadas: sirve para buscar un trozo de dirección en la página.</summary>
    internal static string Plano(string? s) => Cifras(SoloPiezas(s));

    /// <summary>La calle oficial acaba en un número («Revolució de Setembre 1868») y el «final» empieza por ese mismo número: el callejero lo ha puesto dos veces
    /// («… 1868 1868 3 P 01»). El portal verdadero es el siguiente, y no se puede dar por bueno sin mirarlo.</summary>
    static bool RepiteNumeroDeLaCalle(string? oficial, string final)
    {
        if (!Mejoras.L62b_ContrasteReal) return false;
        var ultima = (oficial ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries).LastOrDefault();
        var primera = final.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
        return ultima != null && primera != null && ultima.Any(char.IsDigit) && string.Equals(ultima, primera, StringComparison.OrdinalIgnoreCase);
    }

    static string SoloPiezas(string? s) => Regex.Replace(Lector.Core.Texto.Mayus(s ?? ""), "[^A-Z0-9|]", "");

    /// <summary>Mismo final y, delante, ninguna cifra de más: «186» no confirma «86».
    /// Donde el primer reconocedor leyó una cifra, el segundo puede haber leído la letra que se le parece (0/O, 1/I), pero no al revés:
    /// una letra del primero («IZQ», una puerta «O») no queda confirmada porque el segundo leyó una cifra.</summary>
    static bool TerminaIgual(string leida, string final)
    {
        if (final.Length == 0 || leida.Length < final.Length) return false;
        bool estricto = Mejoras.L62b_ContrasteReal;
        var cola = leida[^final.Length..];
        bool igual = estricto
            ? !final.Where((c, i) => !MismoCaracter(c, cola[i])).Any()
            : Cifras(leida).EndsWith(Cifras(final), StringComparison.Ordinal);
        if (!igual) return false;
        // con L62b el final siempre empieza por portal (cifra o «SN»), así que una cifra delante sobra también delante de «SN»
        return leida.Length == final.Length || (!estricto && !char.IsDigit(final[0])) || !char.IsDigit(leida[^(final.Length + 1)]);
    }

    static bool MismoCaracter(char primera, char segunda) =>
        primera == segunda || (char.IsDigit(primera) && Cifras(segunda.ToString())[0] == primera);
}
