using Clipper2Lib;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;
using OpenCvSharp;

namespace Lector.Core;

/// <summary>Un renglón leído: cuatro esquinas (tl,tr,br,bl) en píxeles de la imagen original, texto y confianza.</summary>
public sealed record Renglon(float[][] Caja, string Texto, double Confianza,
                             string? TextoOtro = null, double ConfianzaOtro = 0, float[]? ConfCaracteres = null)
{
    /// <summary>L90: estaba escrito boca abajo en la imagen (el clasificador de giro le dio la vuelta para poder leerlo).</summary>
    public bool BocaAbajo { get; init; }
}

/// <summary>
/// Gancho para guardar y devolver lecturas del OCR (solo lo usa el taller para medir sin repetir el OCR).
/// En la app es null: el motor no guarda nada. Quien lo implemente decide dónde; <see cref="OcrEngine"/> solo le
/// pasa la imagen, la configuración que cambia la lectura y cómo calcularla si no la tiene.
/// </summary>
public interface IMemoriaOcr
{
    /// <param name="conSegundaOpinion">L60 encendida: una lectura guardada sin los datos de segunda opinión no vale.</param>
    List<Renglon> Lee(Mat bgr, string configuracion, bool conSegundaOpinion, Func<List<Renglon>> calcula);
}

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

    // L70-L72: PP-OCRv6 small. Todo apagado salvo que su interruptor esté encendido Y existan los archivos (si faltan, el motor sigue como siempre).
    readonly bool detV6, detInvierte;                       // L70: el detector es v6 (su media/desviación y umbrales); detInvierte = deshacer el cambio de canales
    readonly float detThresh = Thresh, detBoxThresh = BoxThresh, detUnclip = UnclipRatio;
    readonly int detMaxCandidatos = MaxCandidates;
    readonly string ajusteDet = "";
    readonly InferenceSession? recPrincipalV6;              // L72: lee todos los renglones; el v4 chino solo los de «<» o cifras
    readonly DiccionarioV6? dicPrincipalV6, dicLatV6;       // dicLatV6 != null: recLat es el v6 (L71)
    readonly object bloqueo = new();

    /// <summary>Hilos que usa cada modelo: la mitad de los núcleos, nunca menos de dos (V4).</summary>
    public static int HilosPorDefecto => Math.Max(2, Environment.ProcessorCount / 2);

    /// <param name="hilos">Hilos por modelo. 0 = lo que decida <see cref="HilosPorDefecto"/>; negativo = los de serie de ONNX Runtime (solo para medir).</param>
    public OcrEngine(string carpetaModelos, int hilos = 0)
    {
        var o = new SessionOptions();
        if (hilos == 0 && Mejoras.V4_MitadDeNucleos) hilos = HilosPorDefecto;
        if (hilos > 0) o.IntraOpNumThreads = hilos;
        var dirV6 = Environment.GetEnvironmentVariable("LECTOR_V6_DIR") is { Length: > 0 } ev6 ? ev6 : Path.Combine(carpetaModelos, "v6");
        detV6 = Mejoras.L70_DetectorV6 && File.Exists(Path.Combine(dirV6, "det.onnx"));
        var rutaDet = detV6 ? Path.Combine(dirV6, "det.onnx") : Path.Combine(carpetaModelos, "ch_PP-OCRv4_det_infer.onnx");
        det = new InferenceSession(rutaDet, o); Anota(rutaDet);
        // Umbrales de v6: los del v4 (0,3 / 0,5) y unclip 1,0. Los de su inference.yml (0,2 / 0,45 / 1,4) dan cajas más altas que las del v4:
        // la segunda línea de la MRZ salía de 73 px en vez de 58 y el reconocedor perdía caracteres (MRZ de largo exacto: 12 de 29 frente a 23). Con 1,0: 110 casillas correctas en el banco de pruebas frente a 83.
        if (detV6) { detUnclip = 1.0f; detMaxCandidatos = 3000; detInvierte = CanalesRgbComoBgr; }
        else if (Environment.GetEnvironmentVariable("LECTOR_V4_UNCLIP") is { Length: > 0 } u4)   // TALLER: unclip del detector de siempre, para medir (entra en la clave)
        {
            detUnclip = float.Parse(u4, System.Globalization.CultureInfo.InvariantCulture); ajusteDet = "v4u" + u4;
        }
        if (detV6 && Environment.GetEnvironmentVariable("LECTOR_V6_DET") is { Length: > 0 } ajuste)   // TALLER: «thresh,box,unclip» para afinar; entra en la clave de la memoria
        {
            var p = ajuste.Split(',').Select(x => float.Parse(x, System.Globalization.CultureInfo.InvariantCulture)).ToArray();
            detThresh = p[0]; detBoxThresh = p[1]; detUnclip = p[2]; ajusteDet += ajuste;
        }
        cls = new InferenceSession(Path.Combine(carpetaModelos, "ch_ppocr_mobile_v2.0_cls_infer.onnx"), o); Anota(Path.Combine(carpetaModelos, "ch_ppocr_mobile_v2.0_cls_infer.onnx"));
        // L18: reconocedor de alfabeto latino (PP-OCRv5 latin, ONNX) con su diccionario en un archivo aparte (carpeta «latin» junto a los modelos, o LECTOR_REC_DIR).
        var dirLatin = !Mejoras.L18_ReconLatino ? null : (Environment.GetEnvironmentVariable("LECTOR_REC_DIR") is { Length: > 0 } e ? e : Path.Combine(carpetaModelos, "latin"));
        string chars;
        if (dirLatin != null)
        {
            rec = new InferenceSession(Path.Combine(dirLatin, "rec.onnx"), o); Anota(Path.Combine(dirLatin, "rec.onnx")); Anota(Path.Combine(dirLatin, "dict.txt"));
            chars = string.Join("\n", File.ReadAllText(Path.Combine(dirLatin, "dict.txt"), System.Text.Encoding.UTF8).Replace("\r", "").Split('\n').Reverse().SkipWhile(l => l.Length == 0).Reverse());
        }
        else
        {
            rec = new InferenceSession(Path.Combine(carpetaModelos, "ch_PP-OCRv4_rec_infer.onnx"), o); Anota(Path.Combine(carpetaModelos, "ch_PP-OCRv4_rec_infer.onnx"));
            var meta = rec.ModelMetadata.CustomMetadataMap;
            if (!meta.TryGetValue("character", out var c0)) throw new InvalidOperationException("El modelo de lectura no trae su lista de caracteres.");
            chars = c0;
        }
        caracteres = ListaCaracteres(chars);
        // L18b: híbrido. El reconocedor de siempre lee la MRZ y las líneas con muchas cifras; el latino, el resto (etiquetas y direcciones, donde el otro pega palabras).
        var d2 = Environment.GetEnvironmentVariable("LECTOR_REC_DIR") is { Length: > 0 } e2 ? e2 : Path.Combine(carpetaModelos, "latin");
        bool recV6Ok = dirLatin == null && (Mejoras.L71_ReconV6EnHibrido || Mejoras.L72_ReconV6Principal) && File.Exists(Path.Combine(dirV6, "rec.onnx")) && File.Exists(Path.Combine(dirV6, "dict.txt"));
        if (recV6Ok && Mejoras.L72_ReconV6Principal)
        {
            recPrincipalV6 = new InferenceSession(Path.Combine(dirV6, "rec.onnx"), o); Anota(Path.Combine(dirV6, "rec.onnx")); Anota(Path.Combine(dirV6, "dict.txt"));
            dicPrincipalV6 = DiccionarioV6.Carga(Path.Combine(dirV6, "dict.txt"));
        }
        else if (recV6Ok && Mejoras.L18b_Hibrido)
        {
            recLat = new InferenceSession(Path.Combine(dirV6, "rec.onnx"), o); Anota(Path.Combine(dirV6, "rec.onnx")); Anota(Path.Combine(dirV6, "dict.txt"));
            dicLatV6 = DiccionarioV6.Carga(Path.Combine(dirV6, "dict.txt"));
        }
        else if (dirLatin == null && Mejoras.L18b_Hibrido && File.Exists(Path.Combine(d2, "rec.onnx")) && File.Exists(Path.Combine(d2, "dict.txt")))   // sin los archivos latinos, sigue como antes
        {
            recLat = new InferenceSession(Path.Combine(d2, "rec.onnx"), o); Anota(Path.Combine(d2, "rec.onnx")); Anota(Path.Combine(d2, "dict.txt"));
            caracteresLat = ListaCaracteres(string.Join("\n", File.ReadAllText(Path.Combine(d2, "dict.txt"), System.Text.Encoding.UTF8).Replace("\r", "").Split('\n').Reverse().SkipWhile(l => l.Length == 0).Reverse()));
        }
    }

    readonly InferenceSession? recLat;
    readonly string[]? caracteresLat;

    /// <summary>Si no es null, <see cref="Lee"/> la consulta antes de hacer el OCR (taller). Apagado por defecto.</summary>
    public IMemoriaOcr? Memoria { get; set; }

    /// <summary>Sube el número a mano si cambia el código del OCR (detección, recortes, decodificación): invalida lo guardado.</summary>
    const string VersionOcr = "ocr2";
    readonly List<string> modelosUsados = new();

    /// <summary>
    /// Lo que cambia el texto leído: modelos (nombre y tamaño), orden de canales y qué reconocedores hay.
    /// V1 y V4 no cuentan (dan el mismo texto, comprobado) ni L60 (solo añade datos).
    /// </summary>
    public string ConfiguracionDeLectura =>
        $"{VersionOcr}|canales={(CanalesRgbComoBgr ? 1 : 0)}|L18={(Mejoras.L18_ReconLatino ? 1 : 0)}|hibrido={(recLat != null ? 1 : 0)}|{string.Join("|", modelosUsados)}" + ClaveV6;

    /// <summary>L70-L72: vacía si no se usa nada de v6 (la clave de siempre no cambia); si no, qué parte es v6 y la versión de su descodificador.</summary>
    string ClaveV6 => !detV6 && recPrincipalV6 == null && dicLatV6 == null ? (ajusteDet.Length > 0 ? "|det=" + ajusteDet : "")
        : $"|v6=det{(detV6 ? 1 : 0)},lat{(dicLatV6 != null ? 1 : 0)},princ{(recPrincipalV6 != null ? 1 : 0)}|dec{(detV6 ? 2 : 1)}" + (ajusteDet.Length > 0 ? "|det=" + ajusteDet : "") + (recPrincipalV6 != null && otraSoloDudosas ? "|otra=dudosas" : "");

    void Anota(string ruta) => modelosUsados.Add(Path.GetFileName(Path.GetDirectoryName(ruta)) + "/" + Path.GetFileName(ruta) + ":" + new FileInfo(ruta).Length);

    /// <summary>
    /// Diagnóstico del taller: cuánto tardó cada etapa de la última lectura, en milisegundos, y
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

    public void Dispose() { det.Dispose(); cls.Dispose(); rec.Dispose(); recLat?.Dispose(); recPrincipalV6?.Dispose(); }

    // ------------------------------------------------------------------ API
    /// <summary>Lee una imagen ya cargada (Mat BGR de OpenCV). Devuelve los renglones en orden de lectura.</summary>
    public List<Renglon> Lee(Mat bgr)
    {
        var memoria = Memoria;
        if (memoria == null) return LeeSinMemoria(bgr);
        UltimoReparto = null;   // si la lectura sale de la memoria no hubo etapas que medir (y no debe quedar la de otra imagen)
        return memoria.Lee(bgr, ConfiguracionDeLectura, Mejoras.L60_SegundaOpinion, () => LeeSinMemoria(bgr));
    }

    List<Renglon> LeeSinMemoria(Mat bgr)
    {
        bool segunda = Mejoras.L60_SegundaOpinion;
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
        var bocaAbajo = ClasificaGiro(recortes);
        long msGiro = crono.ElapsedMilliseconds; crono.Restart();
        int conservados = 0, lotes = 0, saltados = 0;
        string?[]? otroTexto = null; double[]? otroConf = null;   // L60: lo que leyó el reconocedor que NO se eligió
        long msRec1; long? msRec2Ext = null;
        List<(string texto, double conf, float[]? cc)> lecturas;
        if (recPrincipalV6 != null)
        {   // L72: el v6 lee todo; el v4 chino solo lo que lleva «<» o es sobre todo cifras (y, con L60, también el resto como segunda opinión)
            lecturas = LeePrincipalV6(recortes, segunda, out otroTexto, out otroConf, out conservados, out lotes, out msRec1, out long msV4);
            msRec2Ext = msV4;
        }
        else
        {
        lecturas = Reconoce(recortes, rec, caracteres, null, out _, out _, segunda);
        msRec1 = crono.ElapsedMilliseconds; crono.Restart();
        if (recLat != null)
        {
            // V1: quién va a usar de verdad el segundo reconocedor. Lo que conserva el primero no
            // se mira después, así que su lectura latina no hace falta para nada.
            bool[]? hacenFalta = null;
            if (Mejoras.V1_SegundoSoloSiHaceFalta)
            {
                hacenFalta = new bool[lecturas.Count];
                // L60: solo se salta el lote del latino si TODOS sus renglones llevan «<» (MRZ): ahí la segunda opinión no interesa.
                for (int i = 0; i < lecturas.Count; i++) hacenFalta[i] = segunda ? !lecturas[i].texto.Contains('<') : !ConservaChino(lecturas[i].texto);
            }
            var lat = Reconoce(recortes, recLat, caracteresLat, hacenFalta, out lotes, out saltados, segunda, dicLatV6);
            if (segunda) { otroTexto = new string?[lecturas.Count]; otroConf = new double[lecturas.Count]; }
            for (int i = 0; i < lecturas.Count; i++)
            {
                if (ConservaChino(lecturas[i].texto))
                {
                    conservados++;
                    if (segunda && lat[i].texto.Length > 0) { otroTexto![i] = lat[i].texto; otroConf![i] = lat[i].conf; }
                    continue;
                }
                if (lat[i].texto.Length > 0)
                {
                    if (segunda) { otroTexto![i] = lecturas[i].texto; otroConf![i] = lecturas[i].conf; }
                    lecturas[i] = lat[i];
                }
            }
        }
        }
        var reparto = new Reparto(msDet, msRecortes, msGiro, msRec1, msRec2Ext ?? crono.ElapsedMilliseconds, cajas.Count, conservados, lotes, saltados);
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
            var renglon = segunda
                ? new Renglon(p, lecturas[i].texto, lecturas[i].conf, otroTexto?[i], otroConf?[i] ?? 0, lecturas[i].cc ?? Array.Empty<float>())
                : new Renglon(p, lecturas[i].texto, lecturas[i].conf);
            salida.Add(renglon with { BocaAbajo = bocaAbajo[i] });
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
    /// <summary>Endereza los recortes que están boca abajo y dice cuáles eran.</summary>
    bool[] ClasificaGiro(List<Mat> recortes)
    {
        var girados = new bool[recortes.Count];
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
                    recortes[orden[ini + k]] = r; m.Dispose(); girados[orden[ini + k]] = true;
                }
            }
        }
        return girados;
    }

    /// <summary>resize_norm_img de cls/rec: alto fijo, ancho proporcional (tope anchoMax), relleno de ceros.</summary>
    static void Normaliza3(Mat img, float[] destino, int desplazamiento, int alto, int anchoMax, int anchoLote, bool invierte = false)
    {
        double ratio = img.Cols / (double)img.Rows;
        int anchoRs = Math.Ceiling(alto * ratio) > anchoMax ? anchoMax : (int)Math.Ceiling(alto * ratio);
        using var rs = new Mat(); Cv2.Resize(img, rs, new Size(anchoRs, alto));
        rs.GetArray(out Vec3b[] px);
        int plano = alto * anchoLote;
        if (invierte)
        {   // L70-L72: canales al revés (RGB → BGR)
            for (int y = 0; y < alto; y++)
                for (int x = 0; x < anchoRs; x++)
                {
                    var v = px[y * anchoRs + x];
                    int o = desplazamiento + y * anchoLote + x;
                    destino[o] = (v.Item2 / 255f - 0.5f) / 0.5f;
                    destino[o + plano] = (v.Item1 / 255f - 0.5f) / 0.5f;
                    destino[o + 2 * plano] = (v.Item0 / 255f - 0.5f) / 0.5f;
                }
            return;
        }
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
    List<(string texto, double conf, float[]? cc)> Reconoce(List<Mat> recortes, InferenceSession rec, string[] caracteres)
        => Reconoce(recortes, rec, caracteres, null, out _, out _, false);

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
    List<(string texto, double conf, float[]? cc)> Reconoce(List<Mat> recortes, InferenceSession rec, string[]? caracteres,
                                               bool[]? hacenFalta, out int lotes, out int lotesSaltados, bool confPorCaracter, DiccionarioV6? v6 = null)
    {
        lotes = 0; lotesSaltados = 0;
        var res = new (string texto, double conf, float[]? cc)[recortes.Count];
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
                    for (int k = ini; k < fin; k++) res[orden[k]] = ("", 0, null);
                    lotesSaltados++;
                    continue;
                }
            }
            const int C = 3, H = 48;
            double maxWh = 320.0 / 48;
            for (int k = ini; k < fin; k++) { var m = recortes[orden[k]]; maxWh = Math.Max(maxWh, m.Cols * 1.0 / m.Rows); }
            int W = (int)(H * maxWh);
            var lote = new float[n * C * H * W];
            bool invierte = v6 != null && CanalesRgbComoBgr;   // v6 se entrenó con BGR de verdad: se deshace el cambio de canales que lleva la imagen
            for (int k = 0; k < n; k++) Normaliza3(recortes[orden[ini + k]], lote, k * C * H * W, H, W, W, invierte);
            float[] sal = Array.Empty<float>(); int T, V;
            lock (bloqueo)
            {
                using var r = rec.Run(new[] { NamedOnnxValue.CreateFromTensor(rec.InputNames[0], new DenseTensor<float>(lote, new[] { n, C, H, W })) });
                var t = r.First().AsTensor<float>(); T = t.Dimensions[1]; V = t.Dimensions[2];
                if (v6 != null)
                {   // v6: ~18 700 clases por fotograma; se descodifica sobre la memoria del modelo, sin copiarla
                    if (V != v6.Clases) throw new InvalidOperationException($"El reconocedor v6 da {V} clases y su diccionario tiene {v6.Clases}.");
                    float[]? copia = t is DenseTensor<float> ? null : t.ToArray();
                    ReadOnlySpan<float> datos = copia ?? ((DenseTensor<float>)t).Buffer.Span;
                    for (int k = 0; k < n; k++) res[orden[ini + k]] = v6.Decodifica(datos.Slice(k * T * V, T * V), T, confPorCaracter);
                    continue;
                }
                sal = t.ToArray();
            }
            for (int k = 0; k < n; k++) res[orden[ini + k]] = DecodificaCtc(sal, k * T * V, T, V, caracteres!, confPorCaracter);
        }
        return res.ToList();
    }

    /// <param name="confPorCaracter">L60: además devuelve la confianza de cada carácter del texto (si un símbolo del diccionario tiene varios chars, se repite).</param>
    static (string texto, double conf, float[]? cc) DecodificaCtc(float[] s, int ofs, int T, int V, string[] caracteres, bool confPorCaracter = false)
    {
        var sb = new System.Text.StringBuilder(); var confs = new List<double>(); int anterior = -1;
        List<float>? porCar = confPorCaracter ? new() : null;
        for (int t = 0; t < T; t++)
        {
            int mejor = 0; float pm = float.MinValue;
            for (int v = 0; v < V; v++) { float p = s[ofs + t * V + v]; if (p > pm) { pm = p; mejor = v; } }
            bool distinto = t == 0 || mejor != anterior;
            anterior = mejor;
            if (!distinto || mejor == 0) continue;
            sb.Append(caracteres[mejor]); confs.Add(pm);
            if (porCar != null) for (int q = 0; q < caracteres[mejor].Length; q++) porCar.Add(pm);
        }
        return (sb.ToString(), confs.Count == 0 ? 0 : confs.Average(), porCar?.ToArray());
    }
}
