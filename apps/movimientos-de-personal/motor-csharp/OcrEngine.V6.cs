// Tercera parte de OcrEngine: PP-OCRv6 small (L70 detector, L71 reconocedor en el híbrido, L72 reconocedor principal).
// Todo lo que solo existe para v6 vive aquí: el diccionario de ~18 700 clases y su descodificador CTC.
using System.Numerics;
using OpenCvSharp;

namespace Lector.Core;

/// <summary>
/// Diccionario de PP-OCRv6 (blanco + 18 708 caracteres + espacio) preparado para un documento español.
/// El modelo es multilingüe: la mayor parte de sus clases son ideogramas, y también hay letras griegas y formas de
/// ancho completo. Un documento español no lleva nada de eso, así que al descodificar:
///  - las clases latinas (ASCII, Latín-1, Latín extendido A y B) se usan tal cual;
///  - el ancho completo («１２３», «Ａ») y las mayúsculas griegas idénticas a una latina («Ο» omicron) se pliegan a su
///    letra ASCII: es la MISMA lectura, solo que el modelo la dio con otra clase;
///  - comillas y rayas tipográficas se pliegan a la ASCII; «€» y «…» se conservan;
///  - todo lo demás (ideogramas, símbolos, IPA, griego sin parecido) se DESCARTA: un fotograma cuyo ganador es una de esas
///    clases cuenta como blanco. No se elige «la mejor latina» en su lugar porque esa letra sería inventada: el modelo
///    no estaba leyendo una letra latina ahí. Si de verdad había un texto, otro fotograma lo recogerá.
/// </summary>
sealed class DiccionarioV6
{
    /// <summary>Clase → texto que emite (cada clase canónica).</summary>
    public readonly string[] Texto;
    /// <summary>Clase → clase canónica (la propia si se admite tal cual, otra si se pliega, -1 si se descarta). Sirve también para detectar repeticiones CTC.</summary>
    public readonly int[] Canon;
    /// <summary>Las clases 0..FinLatin son el bloque latino contiguo (0 = blanco): se recorren con SIMD.</summary>
    public readonly int FinLatin;
    /// <summary>Clases fuera del bloque latino que se admiten (formas de ancho completo, griegas parecidas, tipográficas, €).</summary>
    public readonly int[] Extras;
    public readonly int Espacio;
    public int Clases => Texto.Length;

    // Griegas que se escriben igual que una latina (mayúsculas y omicron minúscula).
    static readonly Dictionary<char, char> GriegasParecidas = new()
    {
        ['Α'] = 'A', ['Β'] = 'B', ['Ε'] = 'E', ['Ζ'] = 'Z', ['Η'] = 'H', ['Ι'] = 'I', ['Κ'] = 'K', ['Μ'] = 'M',
        ['Ν'] = 'N', ['Ο'] = 'O', ['Ρ'] = 'P', ['Τ'] = 'T', ['Υ'] = 'Y', ['Χ'] = 'X', ['ο'] = 'o',
    };

    // Rayas y comillas tipográficas → ASCII (el resto del lector solo conoce las ASCII).
    static readonly Dictionary<char, char> Tipograficas = new()
    {
        ['–'] = '-', ['—'] = '-', ['―'] = '-', ['−'] = '-',
        ['‘'] = '\'', ['’'] = '\'', ['“'] = '"', ['”'] = '"',
    };

    public DiccionarioV6(string[] caracteres)
    {
        // clase 0 = blanco; clases 1..N = el diccionario; última = espacio (como hace RapidOCR con use_space_char)
        int n = caracteres.Length;
        Texto = new string[n + 2]; Canon = new int[n + 2]; Espacio = n + 1;
        Texto[0] = ""; Canon[0] = 0;
        for (int i = 0; i < n; i++) { Texto[i + 1] = caracteres[i]; Canon[i + 1] = -1; }
        Texto[Espacio] = " "; Canon[Espacio] = Espacio;

        int fin = 0;   // bloque latino contiguo del principio (code points < U+0250)
        while (fin < n && caracteres[fin].Length > 0 && caracteres[fin][0] < 0x250) fin++;
        FinLatin = fin;
        for (int c = 0; c <= FinLatin; c++) Canon[c] = c;

        var claseDe = new Dictionary<char, int>();   // letra ASCII → su clase (la primera)
        for (int c = 1; c <= FinLatin; c++) if (Texto[c].Length == 1 && Texto[c][0] < 0x80) claseDe.TryAdd(Texto[c][0], c);

        var extras = new List<int>();
        for (int c = FinLatin + 1; c < Espacio; c++)
        {
            string t = Texto[c]; if (t.Length != 1) continue;
            char ch = t[0]; int destino = -1;
            if (ch is >= '！' and <= '～') destino = claseDe.GetValueOrDefault((char)(ch - 0xFEE0), -1);   // ancho completo
            else if (ch == '　') destino = Espacio;                                                          // espacio ideográfico
            else if (GriegasParecidas.TryGetValue(ch, out var g)) destino = claseDe.GetValueOrDefault(g, -1);
            else if (Tipograficas.TryGetValue(ch, out var p)) destino = claseDe.GetValueOrDefault(p, -1);
            else if (ch == '€') destino = c;                                                                // €, se conserva
            else if (ch == '…') { Texto[c] = "..."; destino = c; }
            if (destino < 0) continue;
            Canon[c] = destino; extras.Add(c);
        }
        Extras = extras.ToArray();
    }

    public static DiccionarioV6 Carga(string rutaDict)
    {
        var lineas = File.ReadAllText(rutaDict, System.Text.Encoding.UTF8).Replace("\r", "").Split('\n').ToList();
        while (lineas.Count > 0 && lineas[^1].Length == 0) lineas.RemoveAt(lineas.Count - 1);
        return new DiccionarioV6(lineas.ToArray());
    }

    /// <summary>Índice y valor del máximo de un tramo (SIMD). En empate gana el primero, como el argmax de siempre.</summary>
    static (int idx, float val) ArgMax(ReadOnlySpan<float> s)
    {
        int i = 0, w = Vector<float>.Count; float mejor = float.NegativeInfinity;
        if (Vector.IsHardwareAccelerated && s.Length >= w)
        {
            var vmax = new Vector<float>(float.NegativeInfinity);
            for (; i <= s.Length - w; i += w) vmax = Vector.Max(vmax, new Vector<float>(s.Slice(i, w)));
            for (int k = 0; k < w; k++) if (vmax[k] > mejor) mejor = vmax[k];
        }
        for (; i < s.Length; i++) if (s[i] > mejor) mejor = s[i];
        return (s.IndexOf(mejor), mejor);
    }

    /// <summary>
    /// CTC voraz sobre las 18 710 clases. El bloque latino (524 clases) se recorre con SIMD; las extras, una a una; solo si
    /// el mejor admitido tiene menos de 0,5 hace falta mirar el resto (si pasa de 0,5 ninguna otra clase puede ganarle).
    /// </summary>
    public (string texto, double conf, float[]? cc) Decodifica(ReadOnlySpan<float> s, int T, bool confPorCaracter)
    {
        int V = Clases;
        var sb = new System.Text.StringBuilder(); double suma = 0; int cuantos = 0; int anterior = -1;
        List<float>? porCar = confPorCaracter ? new() : null;
        for (int t = 0; t < T; t++)
        {
            var fila = s.Slice(t * V, V);
            var (mejor, pm) = ArgMax(fila[..(FinLatin + 1)]);
            if (fila[Espacio] > pm) { pm = fila[Espacio]; mejor = Espacio; }
            foreach (int e in Extras) if (fila[e] > pm) { pm = fila[e]; mejor = Canon[e]; }
            if (pm < 0.5f)
            {
                var (g, pg) = ArgMax(fila);
                if (pg > pm && Canon[g] < 0) mejor = 0;   // gana una clase que no existe en un documento español: se descarta como blanco
            }
            bool distinto = t == 0 || mejor != anterior;
            anterior = mejor;
            if (!distinto || mejor == 0) continue;
            string txt = Texto[mejor];
            sb.Append(txt); suma += pm; cuantos++;
            if (porCar != null) for (int q = 0; q < txt.Length; q++) porCar.Add(pm);
        }
        return (sb.ToString(), cuantos == 0 ? 0 : suma / cuantos, porCar?.ToArray());
    }
}

public sealed partial class OcrEngine
{
    /// <summary>
    /// L72: el v6 lee todos los renglones. Donde lee «&lt;» o ≥ 40 % de cifras (MRZ, IBAN, nº SS, fechas) se queda el v4 chino,
    /// que ahí es más fiel. Con L60, el v4 lee además el resto y su texto va como segunda opinión (<c>TextoOtro</c>); sin L60 solo lee los
    /// renglones que se queda. El v4 lee solo los recortes que le tocan, juntos en lotes: el relleno de cada lote puede
    /// diferir del que tendría leyendo todos, así que su texto no es idéntico carácter a carácter al del híbrido de siempre.
    /// </summary>
    /// <summary>TALLER: LECTOR_V6_OTRA=dudosas → la segunda opinión del v4 solo donde el v6 deja alguna duda (ver <see cref="NecesitaOtraOpinion"/>). Por defecto, en todos los renglones.</summary>
    static readonly bool otraSoloDudosas = string.Equals(Environment.GetEnvironmentVariable("LECTOR_V6_OTRA"), "dudosas", StringComparison.OrdinalIgnoreCase);

    /// <summary>Dudoso = lleva alguna cifra (direcciones, fechas, números), o el v6 no está seguro (media &lt; 0,97 o algún carácter &lt; 0,8).</summary>
    static bool NecesitaOtraOpinion((string texto, double conf, float[]? cc) l) =>
        l.texto.Any(char.IsDigit) || l.conf < 0.97 || l.cc != null && l.cc.Length > 0 && l.cc.Min() < 0.8f;

    List<(string texto, double conf, float[]? cc)> LeePrincipalV6(List<Mat> recortes, bool segunda, out string?[]? otroTexto, out double[]? otroConf,
        out int conservados, out int lotes, out long msV6, out long msV4)
    {
        var crono = System.Diagnostics.Stopwatch.StartNew();
        var v6 = Reconoce(recortes, recPrincipalV6!, null, null, out int lotes6, out _, segunda, dicPrincipalV6);
        msV6 = crono.ElapsedMilliseconds; crono.Restart();
        int n = recortes.Count; conservados = 0; lotes = lotes6;
        var seQuedaV4 = new bool[n];
        for (int i = 0; i < n; i++) seQuedaV4[i] = ConservaChino(v6[i].texto);
        var quienes = Enumerable.Range(0, n).Where(i => seQuedaV4[i] || segunda && (!otraSoloDudosas || NecesitaOtraOpinion(v6[i]))).ToList();
        otroTexto = segunda ? new string?[n] : null; otroConf = segunda ? new double[n] : null;
        if (quienes.Count > 0)
        {
            var v4 = Reconoce(quienes.Select(i => recortes[i]).ToList(), rec, caracteres, null, out int lotes4, out _, segunda);
            lotes += lotes4;
            for (int k = 0; k < quienes.Count; k++)
            {
                int i = quienes[k]; var l4 = v4[k];
                if (seQuedaV4[i])
                {
                    conservados++;
                    if (l4.texto.Length == 0) continue;   // el v4 no leyó nada: se queda lo del v6
                    if (segunda && v6[i].texto.Length > 0) { otroTexto![i] = v6[i].texto; otroConf![i] = v6[i].conf; }
                    v6[i] = l4;
                }
                else if (l4.texto.Length > 0) { otroTexto![i] = l4.texto; otroConf![i] = l4.conf; }
            }
        }
        msV4 = crono.ElapsedMilliseconds;
        return v6;
    }
}
