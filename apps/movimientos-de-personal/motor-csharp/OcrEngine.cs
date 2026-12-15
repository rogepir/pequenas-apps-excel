using Clipper2Lib;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;
using OpenCvSharp;

namespace Lector.Core;

/// <summary>Un renglón leído: cuatro esquinas (tl,tr,br,bl) en píxeles de la imagen original, texto y confianza.</summary>
public sealed record Renglon(float[][] Caja, string Texto, double Confianza);

/// <summary>
/// Portado de RapidOCR 1.4.4 (rapidocr_onnxruntime) con los MISMOS modelos PaddleOCR-ONNX que usa el Python original:
/// detección (DB) + clasificador de giro 180° + reconocimiento (CTC). Mismos parámetros que su config.yaml.
/// Para paridad: la imagen entra como el Python la entrega (RGB tratado como si fuera BGR; ver <see cref="CanalesRgbComoBgr"/>).
/// </summary>
public sealed partial class OcrEngine : IDisposable
{
    // ---- parámetros (config.yaml de RapidOCR) ----
    const float Thresh = 0.3f, BoxThresh = 0.5f, UnclipRatio = 1.6f;
    const int MaxCandidates = 1000, MinSize = 3, LimitSideLen = 736;
    const int MaxSideLen = 2000, MinSideLen = 30, MinHeight = 30;
    const double WidthHeightRatio = 8, TextScore = 0.5, ClsThresh = 0.9;
    const int ClsBatch = 6, RecBatch = 6;

    /// <summary>El Python pasa a RapidOCR un array RGB sin convertir, y los modelos esperan BGR: se replica por paridad.</summary>
    public bool CanalesRgbComoBgr { get; set; } = !Mejoras.L5_Canales;

    readonly InferenceSession det, cls, rec;
    readonly string[] caracteres;
    readonly object bloqueo = new();

    /// <summary>Hilos que usa cada modelo: la mitad de los núcleos, nunca menos de dos (V4).</summary>
    public static int HilosPorDefecto => Math.Max(2, Environment.ProcessorCount / 2);

    /// <param name="hilos">Hilos por modelo. 0 = lo que decida <see cref="HilosPorDefecto"/>; negativo = los de serie de ONNX Runtime (solo para medir).</param>
    public OcrEngine(string carpetaModelos, int hilos = 0)
    {
        var o = new SessionOptions();
        if (hilos == 0 && Mejoras.V4_MitadDeNucleos) hilos = HilosPorDefecto;
        if (hilos > 0) o.IntraOpNumThreads = hilos;
        det = new InferenceSession(Path.Combine(carpetaModelos, "ch_PP-OCRv4_det_infer.onnx"), o);
        cls = new InferenceSession(Path.Combine(carpetaModelos, "ch_ppocr_mobile_v2.0_cls_infer.onnx"), o);
        // L18: reconocedor de alfabeto latino (PP-OCRv5 latin, ONNX) con su diccionario en un archivo aparte (carpeta «latin» junto a los modelos, o LECTOR_REC_DIR).
        var dirLatin = !Mejoras.L18_ReconLatino ? null : (Environment.GetEnvironmentVariable("LECTOR_REC_DIR") is { Length: > 0 } e ? e : Path.Combine(carpetaModelos, "latin"));
        string chars;
        if (dirLatin != null)
        {
            rec = new InferenceSession(Path.Combine(dirLatin, "rec.onnx"), o);
            chars = string.Join("\n", File.ReadAllText(Path.Combine(dirLatin, "dict.txt"), System.Text.Encoding.UTF8).Replace("\r", "").Split('\n').Reverse().SkipWhile(l => l.Length == 0).Reverse());
        }
        else
        {
            rec = new InferenceSession(Path.Combine(carpetaModelos, "ch_PP-OCRv4_rec_infer.onnx"), o);
            var meta = rec.ModelMetadata.CustomMetadataMap;
            if (!meta.TryGetValue("character", out var c0)) throw new InvalidOperationException("El modelo de lectura no trae su lista de caracteres.");
            chars = c0;
        }
        caracteres = ListaCaracteres(chars);
        // L18b: híbrido. El reconocedor de siempre lee la MRZ y las líneas con muchas cifras; el latino, el resto (etiquetas y direcciones, donde el otro pega palabras).
        var d2 = Environment.GetEnvironmentVariable("LECTOR_REC_DIR") is { Length: > 0 } e2 ? e2 : Path.Combine(carpetaModelos, "latin");
        if (dirLatin == null && Mejoras.L18b_Hibrido && File.Exists(Path.Combine(d2, "rec.onnx")) && File.Exists(Path.Combine(d2, "dict.txt")))   // sin los archivos latinos, sigue como antes
        {
            recLat = new InferenceSession(Path.Combine(d2, "rec.onnx"), o);
            caracteresLat = ListaCaracteres(string.Join("\n", File.ReadAllText(Path.Combine(d2, "dict.txt"), System.Text.Encoding.UTF8).Replace("\r", "").Split('\n').Reverse().SkipWhile(l => l.Length == 0).Reverse()));
        }
    }

    readonly InferenceSession? recLat;
    readonly string[]? caracteresLat;

    /// <summary>
    /// Diagnóstico: cuánto tardó cada etapa de la última lectura, en milisegundos, y
    /// cuántos renglones se quedaron con el reconocedor de siempre. No cambia ningún resultado:
    /// solo se apunta el tiempo. Lo usa el banco de pruebas para saber dónde se va el rato.
    /// </summary>
    public sealed record Reparto(long MsDeteccion, long MsRecortes, long MsGiro, long MsRec1, long MsRec2, int Renglones, int Conservados, int Lotes, int LotesSaltados);

    /// <summary>
    /// El reparto de la última llamada a <see cref="Lee"/>, o null si todavía no se ha leído nada.
    /// Pensado para medir una lectura detrás de otra: si dos hilos leyeran a la vez, «la última» sería
    /// la del que acabara después. Los contadores de abajo sí cuentan bien en cualquier caso.
    /// </summary>
    public Reparto? UltimoReparto { get; private set; }

    long contadorLecturas, msSumados;
    /// <summary>Diagnóstico: cuántas veces se ha leído una imagen desde que se creó el motor.</summary>
    public long Lecturas => Interlocked.Read(ref contadorLecturas);
    /// <summary>Diagnóstico: milisegundos sumados de todas esas lecturas.</summary>
    public long MsAcumulados => Interlocked.Read(ref msSumados);

    static string[] ListaCaracteres(string chars)
    {
        var lista = chars.Split('\n').ToList();   // RapidOCR: strip("\n") por línea
        lista.Insert(0, "blank");
        lista.Add(" ");
        return lista.ToArray();
    }

    /// <summary>L18b: el texto del reconocedor de siempre se queda si parece MRZ (lleva «&lt;») o si es sobre todo cifras (IBAN, nº SS, fechas); si no, se toma el del latino.</summary>
    static bool ConservaChino(string t)
    {
        if (t.Contains('<')) return true;
        int letras = t.Count(char.IsLetter), digitos = t.Count(char.IsDigit);
        return letras + digitos > 0 && digitos / (double)(letras + digitos) >= 0.4;
    }

    public void Dispose() { det.Dispose(); cls.Dispose(); rec.Dispose(); recLat?.Dispose(); }

    // ------------------------------------------------------------------ API
    /// <summary>Lee una imagen ya cargada (Mat BGR de OpenCV). Devuelve los renglones en orden de lectura.</summary>
    public List<Renglon> Lee(Mat bgr)
    {
        using var img0 = CanalesRgbComoBgr ? Intercambia(bgr) : bgr.Clone();
        int rawH = img0.Rows, rawW = img0.Cols;

        // preprocess (reduce / aumenta lado)
        Mat img = img0.Clone();
        double ratioH = 1, ratioW = 1;
        if (Math.Max(img.Rows, img.Cols) > MaxSideLen) { Reescala(ref img, MaxSideLen, true, out ratioH, out ratioW); }
        if (Math.Min(img.Rows, img.Cols) < MinSideLen) { Reescala(ref img, MinSideLen, false, out ratioH, out ratioW); }

        // letterbox
        int top = 0;
        bool limite = img.Cols / (double)img.Rows > WidthHeightRatio;
        if (img.Rows <= MinHeight || limite)
        {
            int nuevoH = Math.Max((int)(img.Cols / WidthHeightRatio), MinHeight) * 2;
            top = (int)(Math.Abs(nuevoH - img.Rows) / 2.0);
            var pad = new Mat();
            Cv2.CopyMakeBorder(img, pad, top, top, 0, 0, BorderTypes.Constant, Scalar.All(0));
            img.Dispose(); img = pad;
        }

        var crono = System.Diagnostics.Stopwatch.StartNew();
        var cajas = Detecta(img);
        long msDet = crono.ElapsedMilliseconds; crono.Restart();
        if (cajas.Count == 0)
        {
            img.Dispose(); UltimoReparto = new Reparto(msDet, 0, 0, 0, 0, 0, 0, 0, 0);
            Interlocked.Increment(ref contadorLecturas); Interlocked.Add(ref msSumados, msDet);
            return new();
        }
        cajas = Ordena(cajas);

        var recortes = cajas.Select(c => RecorteGirado(img, c)).ToList();
        long msRecortes = crono.ElapsedMilliseconds; crono.Restart();
        ClasificaGiro(recortes);
        long msGiro = crono.ElapsedMilliseconds; crono.Restart();
        var lecturas = Reconoce(recortes, rec, caracteres);
        long msRec1 = crono.ElapsedMilliseconds; crono.Restart();
        int conservados = 0, lotes = 0, saltados = 0;
        if (recLat != null)
        {
            // V1: quién va a usar de verdad el segundo reconocedor. Lo que conserva el primero no
            // se mira después, así que su lectura latina no hace falta para nada.
            bool[]? hacenFalta = null;
            if (Mejoras.V1_SegundoSoloSiHaceFalta)
            {
                hacenFalta = new bool[lecturas.Count];
                for (int i = 0; i < lecturas.Count; i++) hacenFalta[i] = !ConservaChino(lecturas[i].texto);
            }
            var lat = Reconoce(recortes, recLat, caracteresLat!, hacenFalta, out lotes, out saltados);
            for (int i = 0; i < lecturas.Count; i++)
            {
                if (ConservaChino(lecturas[i].texto)) { conservados++; continue; }
                if (lat[i].texto.Length > 0) lecturas[i] = lat[i];
            }
        }
        var reparto = new Reparto(msDet, msRecortes, msGiro, msRec1, crono.ElapsedMilliseconds, cajas.Count, conservados, lotes, saltados);
        UltimoReparto = reparto;
        Interlocked.Increment(ref contadorLecturas);
        Interlocked.Add(ref msSumados, reparto.MsDeteccion + reparto.MsRecortes + reparto.MsGiro + reparto.MsRec1 + reparto.MsRec2);
        foreach (var r in recortes) r.Dispose();
        img.Dispose();

        var salida = new List<Renglon>();
        for (int i = 0; i < cajas.Count; i++)
        {
            if (lecturas[i].conf < TextScore) continue;
            var p = new float[4][];
            for (int k = 0; k < 4; k++)
            {
                float x = (float)(cajas[i][k].X * ratioW), y = (float)((cajas[i][k].Y - top) * ratioH);
                // _get_origin_points: resta padding, escala, recorta a [0, raw]
                x = Math.Min(Math.Max(x, 0), rawW); y = Math.Min(Math.Max(y, 0), rawH);
                p[k] = new[] { x, y };
            }
            salida.Add(new Renglon(p, lecturas[i].texto, lecturas[i].conf));
        }
        return salida;
    }

    // --------------------------------------------------------- utilidades
    static Mat Intercambia(Mat m) { var r = new Mat(); Cv2.CvtColor(m, r, ColorConversionCodes.BGR2RGB); return r; }

    static int Redondea32(double v) => (int)(Math.Round(v / 32.0, MidpointRounding.ToEven) * 32);

    static void Reescala(ref Mat img, int lado, bool reducirMax, out double ratioH, out double ratioW)
    {
        int h = img.Rows, w = img.Cols; double ratio = 1.0;
        if (reducirMax) { if (Math.Max(h, w) > lado) ratio = h > w ? (double)lado / h : (double)lado / w; }
        else { if (Math.Min(h, w) < lado) ratio = h < w ? (double)lado / h : (double)lado / w; }
        int rh = Redondea32((int)(h * ratio)), rw = Redondea32((int)(w * ratio));
        var r = new Mat(); Cv2.Resize(img, r, new Size(rw, rh)); img.Dispose(); img = r;
        ratioH = (double)h / rh; ratioW = (double)w / rw;
    }

    // -------------------------------------------------------------- recortes
    static Mat RecorteGirado(Mat img, Point2f[] p)
    {
        int ancho = (int)Math.Max(Dist(p[0], p[1]), Dist(p[2], p[3]));
        int alto = (int)Math.Max(Dist(p[0], p[3]), Dist(p[1], p[2]));
        var dst = new[] { new Point2f(0, 0), new Point2f(ancho, 0), new Point2f(ancho, alto), new Point2f(0, alto) };
        using var M = Cv2.GetPerspectiveTransform(p, dst);
        var salida = new Mat();
        Cv2.WarpPerspective(img, salida, M, new Size(ancho, alto), InterpolationFlags.Cubic, BorderTypes.Replicate);
        if (salida.Rows * 1.0 / salida.Cols >= 1.5)
        {   // np.rot90 = 90° antihorario
            var r = new Mat(); Cv2.Rotate(salida, r, RotateFlags.Rotate90Counterclockwise); salida.Dispose(); salida = r;
        }
        return salida;
    }

    // ------------------------------------------------------ clasificador 180°
    void ClasificaGiro(List<Mat> recortes)
    {
        var orden = Enumerable.Range(0, recortes.Count).OrderBy(i => recortes[i].Cols / (double)recortes[i].Rows).ToArray();
        for (int ini = 0; ini < orden.Length; ini += ClsBatch)
        {
            int fin = Math.Min(orden.Length, ini + ClsBatch); int n = fin - ini;
            const int C = 3, H = 48, W = 192;
            var lote = new float[n * C * H * W];
            for (int k = 0; k < n; k++) Normaliza3(recortes[orden[ini + k]], lote, k * C * H * W, H, W, W);
            float[] sal;
            lock (bloqueo)
            {
                using var res = cls.Run(new[] { NamedOnnxValue.CreateFromTensor(cls.InputNames[0], new DenseTensor<float>(lote, new[] { n, C, H, W })) });
                sal = res.First().AsTensor<float>().ToArray();
            }
            for (int k = 0; k < n; k++)
            {
                float p0 = sal[k * 2], p1 = sal[k * 2 + 1];
                bool es180 = p1 > p0; float score = es180 ? p1 : p0;
                if (es180 && score > ClsThresh)
                {
                    var m = recortes[orden[ini + k]]; var r = new Mat(); Cv2.Rotate(m, r, RotateFlags.Rotate180);
                    recortes[orden[ini + k]] = r; m.Dispose();
                }
            }
        }
    }

    /// <summary>resize_norm_img de cls/rec: alto fijo, ancho proporcional (tope anchoMax), relleno de ceros.</summary>
    static void Normaliza3(Mat img, float[] destino, int desplazamiento, int alto, int anchoMax, int anchoLote)
    {
        double ratio = img.Cols / (double)img.Rows;
        int anchoRs = Math.Ceiling(alto * ratio) > anchoMax ? anchoMax : (int)Math.Ceiling(alto * ratio);
        using var rs = new Mat(); Cv2.Resize(img, rs, new Size(anchoRs, alto));
        rs.GetArray(out Vec3b[] px);
        int plano = alto * anchoLote;
        for (int y = 0; y < alto; y++)
            for (int x = 0; x < anchoRs; x++)
            {
                var v = px[y * anchoRs + x];
                int o = desplazamiento + y * anchoLote + x;
                destino[o] = (v.Item0 / 255f - 0.5f) / 0.5f;
                destino[o + plano] = (v.Item1 / 255f - 0.5f) / 0.5f;
                destino[o + 2 * plano] = (v.Item2 / 255f - 0.5f) / 0.5f;
            }
        // el resto queda a 0 (padding), igual que np.zeros
    }

    // ---------------------------------------------------------- reconocimiento
    List<(string texto, double conf)> Reconoce(List<Mat> recortes, InferenceSession rec, string[] caracteres)
        => Reconoce(recortes, rec, caracteres, null, out _, out _);

    /// <summary>
    /// Lee los recortes en lotes de seis, ordenados por forma (ancho/alto) para que el relleno de
    /// cada lote sea el menor posible, igual que RapidOCR.
    ///
    /// <paramref name="hacenFalta"/> (V1) marca qué recortes se van a usar de verdad. Un lote se
    /// salta SOLO si ninguno de los suyos hace falta: el ancho del lote lo manda su recorte más
    /// ancho, así que quitar un recorte suelto cambiaría el relleno de sus compañeros y podría
    /// cambiar lo que leen. Saltando el lote entero, los demás quedan exactamente como estaban.
    /// Los saltados devuelven texto vacío, que es lo que ya se descartaba.
    /// </summary>
    List<(string texto, double conf)> Reconoce(List<Mat> recortes, InferenceSession rec, string[] caracteres,
                                               bool[]? hacenFalta, out int lotes, out int lotesSaltados)
    {
        lotes = 0; lotesSaltados = 0;
        var res = new (string texto, double conf)[recortes.Count];
        var orden = Enumerable.Range(0, recortes.Count).OrderBy(i => recortes[i].Cols / (double)recortes[i].Rows).ToArray();
        for (int ini = 0; ini < orden.Length; ini += RecBatch)
        {
            int fin = Math.Min(orden.Length, ini + RecBatch); int n = fin - ini;
            lotes++;
            if (hacenFalta != null)
            {
                bool alguno = false;
                for (int k = ini; k < fin && !alguno; k++) alguno = hacenFalta[orden[k]];
                if (!alguno)
                {
                    for (int k = ini; k < fin; k++) res[orden[k]] = ("", 0);
                    lotesSaltados++;
                    continue;
                }
            }
            const int C = 3, H = 48;
            double maxWh = 320.0 / 48;
            for (int k = ini; k < fin; k++) { var m = recortes[orden[k]]; maxWh = Math.Max(maxWh, m.Cols * 1.0 / m.Rows); }
            int W = (int)(H * maxWh);
            var lote = new float[n * C * H * W];
            for (int k = 0; k < n; k++) Normaliza3(recortes[orden[ini + k]], lote, k * C * H * W, H, W, W);
            float[] sal; int T, V;
            lock (bloqueo)
            {
                using var r = rec.Run(new[] { NamedOnnxValue.CreateFromTensor(rec.InputNames[0], new DenseTensor<float>(lote, new[] { n, C, H, W })) });
                var t = r.First().AsTensor<float>(); T = t.Dimensions[1]; V = t.Dimensions[2]; sal = t.ToArray();
            }
            for (int k = 0; k < n; k++) res[orden[ini + k]] = DecodificaCtc(sal, k * T * V, T, V, caracteres);
        }
        return res.ToList();
    }

    static (string texto, double conf) DecodificaCtc(float[] s, int ofs, int T, int V, string[] caracteres)
    {
        var sb = new System.Text.StringBuilder(); var confs = new List<double>(); int anterior = -1;
        for (int t = 0; t < T; t++)
        {
            int mejor = 0; float pm = float.MinValue;
            for (int v = 0; v < V; v++) { float p = s[ofs + t * V + v]; if (p > pm) { pm = p; mejor = v; } }
            bool distinto = t == 0 || mejor != anterior;
            anterior = mejor;
            if (!distinto || mejor == 0) continue;
            sb.Append(caracteres[mejor]); confs.Add(pm);
        }
        return (sb.ToString(), confs.Count == 0 ? 0 : confs.Average());
    }
}
