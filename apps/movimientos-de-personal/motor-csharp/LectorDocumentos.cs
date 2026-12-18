using System.Text.RegularExpressions;
using Docnet.Core;
using Docnet.Core.Models;
using OpenCvSharp;

namespace Lector.Core;

/// <summary>
/// Lectura de documentos de punta a punta: imagen/PDF → páginas (OCR con orientación, rescate de MRZ, relectura por franjas)
/// → reglas de extracción. Port de ocr_service.py (parte de lectura). Reglas R-MP-02, 03, 07.
/// En esta versión se replican a propósito algunos comportamientos del Python para medir paridad (p. ej. el rescate del MRZ
/// recorta la imagen original con coordenadas de la reducida); las mejoras van aparte, medidas contra esta base.
/// </summary>
public sealed class LectorDocumentos : IDisposable
{
    const int MaxLado = 2000, MinScore = 20, MrzZoom = 2, MrzLadoMax = 4000, Bandas = 4, BandaAnchoMax = 3000;
    const double BandaSolape = 0.15;
    static readonly Regex NoAlnum = new("[^A-Za-z0-9]");

    readonly OcrEngine motor;

    /// <summary>Diagnóstico del taller: el motor, para leerle los contadores de tiempo. No cambia nada.</summary>
    public OcrEngine Motor => motor;

    // Diagnóstico del taller: cuántas lecturas pide cada paso y cuánto se lleva cada uno. Solo
    // cuenta y cronometra; no cambia ni una letra de lo que se lee. Lo usa el banco de pruebas
    // para saber dónde se va el tiempo (ver VELOCIDAD.md).
    static readonly string[] Pasos = { "primera", "angulo", "mrz", "bandas", "zonas" };
    readonly Dictionary<string, int> cuenta = Pasos.Concat(new[] { "franjas_guardadas" }).ToDictionary(p => p, _ => 0);
    readonly Dictionary<string, long> ms = Pasos.ToDictionary(p => p, _ => 0L);

    /// <summary>Diagnóstico: lecturas que ha pedido cada paso.</summary>
    public IReadOnlyDictionary<string, int> Cuenta => cuenta;
    /// <summary>Diagnóstico: milisegundos que se ha llevado cada paso (los pasos que leen; «franjas_guardadas» solo se cuenta).</summary>
    public IReadOnlyDictionary<string, long> Ms => ms;

    T Mide<T>(string paso, Func<T> hazlo)
    {
        cuenta[paso]++;
        var c = System.Diagnostics.Stopwatch.StartNew();
        try { return hazlo(); } finally { ms[paso] += c.ElapsedMilliseconds; }
    }
    public LectorDocumentos(string carpetaModelos) { motor = new OcrEngine(carpetaModelos); }
    public void Dispose() => motor.Dispose();

    // ---------------------------------------------------------- entrada
    public static Mat Decodifica(byte[] datos)
    {
        // Pillow no aplica la orientación EXIF (paridad); L1 la aplica
        var m = Cv2.ImDecode(datos, Mejoras.L1_Exif ? ImreadModes.Color : ImreadModes.Color | ImreadModes.IgnoreOrientation);
        if (m.Empty()) throw new InvalidDataException("No se pudo leer la imagen.");
        return m;
    }

    /// <summary>Escala a la que se dibujan las páginas de un PDF (2 = 144 ppp).</summary>
    public const double EscalaPdf = 2.0;

    public static List<Mat> PdfAImagenes(byte[] datos, double escala = EscalaPdf, int maxPaginas = 10)
    {
        var res = new List<Mat>();
        using var doc = DocLib.Instance.GetDocReader(datos, new PageDimensions(escala));
        for (int i = 0; i < Math.Min(doc.GetPageCount(), maxPaginas); i++)
        {
            using var p = doc.GetPageReader(i);
            int w = p.GetPageWidth(), h = p.GetPageHeight();
            var bgra = p.GetImage();
            // BGRA → BGR compuesto sobre blanco (pypdfium2 también pinta la página sobre fondo blanco)
            var bgr = new byte[w * h * 3];
            for (int px = 0, o = 0, s = 0; px < w * h; px++, s += 4, o += 3)
            {
                int a = bgra[s + 3];
                bgr[o] = (byte)((bgra[s] * a + 255 * (255 - a) + 127) / 255);
                bgr[o + 1] = (byte)((bgra[s + 1] * a + 255 * (255 - a) + 127) / 255);
                bgr[o + 2] = (byte)((bgra[s + 2] * a + 255 * (255 - a) + 127) / 255);
            }
            var m = new Mat(h, w, MatType.CV_8UC3);
            System.Runtime.InteropServices.Marshal.Copy(bgr, 0, m.Data, bgr.Length);
            res.Add(m);
        }
        return res;
    }

    static bool EsPdf(string nombre) => Path.GetExtension(nombre).Equals(".pdf", StringComparison.OrdinalIgnoreCase);

    public static List<Mat> ArchivoAImagenes(string nombre, byte[] datos) =>
        EsPdf(nombre) ? PdfAImagenes(datos, maxPaginas: Mejoras.L110_PdfEnteros ? PaginasDePdf.Maximo : 10) : new List<Mat> { Decodifica(datos) };

    // ------------------------------------------------------------- OCR
    static Mat Reduce(Mat img)
    {
        int m = Math.Max(img.Cols, img.Rows);
        if (m <= MaxLado) return img.Clone();
        double r = (double)MaxLado / m;
        return PilResize.Reescala(img, (int)(img.Cols * r), (int)(img.Rows * r));
    }

    // Devuelve también (ancho, alto) de la imagen reducida que entra al OCR: es el espacio en el que están
    // medidas las cajas, y el clasificador nuevo necesita ese tamaño para situarlas (tercio superior, apaisado).
    // Se lee de 'pequena' mientras está viva (el using la libera al salir).
    (List<string> lineas, int score, List<Caja> cajas, int ancho, int alto) EjecutaOcr(Mat img)
    {
        using var pequena = Reduce(img);
        var res = motor.Lee(pequena);
        var lineas = res.Select(r => r.Texto).ToList();
        int score = res.Where(r => r.Confianza > 0.4).Sum(r => NoAlnum.Replace(r.Texto, "").Length);
        var cajas = res.Select(Caja.DesdeRenglon).Where(c => c != null).Select(c => c!).ToList();
        return (lineas, score, cajas, pequena.Cols, pequena.Rows);
    }

    static double Mediana(IEnumerable<double> v)
    {
        var a = v.OrderBy(x => x).ToList(); int n = a.Count;
        return n % 2 == 1 ? a[n / 2] : (a[n / 2 - 1] + a[n / 2]) / 2.0;
    }

    public static bool TextoTumbado(List<Caja> cajas)
    {
        var aspectos = cajas.Where(c => c.Alto > 0).Select(c => (c.X1 - c.X0) / c.Alto).ToList();
        return aspectos.Count >= 4 && Mediana(aspectos) < 1.0;
    }

    public static bool MrzBocaAbajo(List<Caja> cajas)
    {
        var banda = cajas.Where(c => Mrz.ParecidaAMrz(c.Texto)).ToList(); var resto = cajas.Where(c => !Mrz.ParecidaAMrz(c.Texto)).ToList();
        if (banda.Count == 0 || resto.Count == 0) return false;
        return Mediana(banda.Select(c => c.CentroY)) < Mediana(resto.Select(c => c.CentroY));
    }

    const int RenglonesParaJuzgar = 4;

    /// <summary>
    /// L90: la foto está del revés. El motor endereza cada renglón por su cuenta, así que las palabras salen bien leídas, pero el orden de la página queda
    /// invertido (el rótulo debajo de su dato, el segundo apellido antes que el primero). Cuenta por letras: un número corto engaña al clasificador de giro.
    /// </summary>
    public static bool PaginaBocaAbajo(List<Caja> cajas) =>
        Mejoras.L90_PaginaBocaAbajo && cajas.Count >= RenglonesParaJuzgar
        && cajas.Where(c => c.BocaAbajo).Sum(c => c.Texto.Length) * 2 > cajas.Sum(c => c.Texto.Length);

    static bool DelReves(List<Caja> cajas) => MrzBocaAbajo(cajas) || PaginaBocaAbajo(cajas);

    public static bool BienOrientada(List<Caja> cajas) => !TextoTumbado(cajas) && !DelReves(cajas);

    internal static Mat Gira(Mat img, int angulo)   // PIL rotate(ang, expand=True): antihorario
    {
        var r = new Mat();
        Cv2.Rotate(img, r, angulo switch { 90 => RotateFlags.Rotate90Counterclockwise, 180 => RotateFlags.Rotate180, 270 => RotateFlags.Rotate90Clockwise, _ => throw new ArgumentException() });
        return r;
    }

    Pagina OcrOrientada(Mat img)
    {
        var (lineas, score, cajas, ancho, alto) = Mide("primera", () => EjecutaOcr(img));
        bool derecha = BienOrientada(cajas);
        bool legible = score >= MinScore || Mrz.ParseaDesdeTexto(lineas) != null;
        if (legible && derecha) return new Pagina { Cajas = cajas, Lineas = lineas, Ancho = ancho, Alto = alto };

        var mejor = new Pagina { Cajas = cajas, Lineas = lineas, Ancho = ancho, Alto = alto };
        int mejorScore = derecha ? score : -1;
        int[] angulos = TextoTumbado(cajas) ? new[] { 270, 90 } : DelReves(cajas) ? new[] { 180 } : new[] { 270, 90, 180 };
        foreach (var ang in angulos)
        {
            var girada = Gira(img, ang);
            var (l2, s2, c2, a2, h2) = Mide("angulo", () => EjecutaOcr(girada));
            if (!BienOrientada(c2)) { girada.Dispose(); continue; }
            if (Mrz.ParseaDesdeTexto(l2) != null) { mejor.ImagenOrientada?.Dispose(); return new Pagina { Cajas = c2, Lineas = l2, Ancho = a2, Alto = h2, Giro = ang, ImagenOrientada = Mejoras.L2_Mrz ? girada : Libera(girada) }; }
            if (s2 > mejorScore)
            {
                mejor.ImagenOrientada?.Dispose();
                mejor = new Pagina { Cajas = c2, Lineas = l2, Ancho = a2, Alto = h2, Giro = ang, ImagenOrientada = Mejoras.L2_Mrz ? girada : Libera(girada) }; mejorScore = s2;
            }
            else girada.Dispose();
        }
        return mejor;
    }

    static Mat? Libera(Mat m) { m.Dispose(); return null; }

    Pagina RescataMrz(Mat img, Pagina pag)
    {
        var banda = pag.Cajas.Where(c => Mrz.ParecidaAMrz(c.Texto)).ToList();
        if (banda.Count < 2) return pag;
        // L2: las cajas están medidas sobre la imagen orientada y reducida a MaxLado; se recorta sobre esa misma imagen a escala completa
        var origen = Mejoras.L2_Mrz && pag.ImagenOrientada != null ? pag.ImagenOrientada : img;
        double f = Mejoras.L2_Mrz ? Math.Max(1.0, (double)Math.Max(origen.Cols, origen.Rows) / MaxLado) : 1.0;
        double alto = banda.Max(c => c.Y1) - banda.Min(c => c.Y0);
        double margen = Math.Max(alto * 0.9, 20);
        int y0 = Math.Max(0, (int)((banda.Min(c => c.Y0) - margen) * f)), y1 = Math.Min(origen.Rows, (int)((banda.Max(c => c.Y1) + margen) * f));
        if (origen.Cols < 10 || y1 - y0 < 10) return pag;
        using var recorte = new Mat(origen, new Rect(0, y0, origen.Cols, y1 - y0));
        int zoom = Math.Min(MrzZoom, Math.Max(1, MrzLadoMax / Math.Max(recorte.Cols, 1)));
        if (zoom < 2 && !Mejoras.L2_Mrz) return pag;
        using var ampliada = zoom >= 2 ? PilResize.Reescala(recorte, recorte.Cols * zoom, recorte.Rows * zoom, PilResize.Filtro.Lanczos) : recorte.Clone();
        var (lineas, _, _, _, _) = Mide("mrz", () => EjecutaOcr(ampliada));
        if (Mrz.ParseaDesdeTexto(lineas) == null) return pag;
        pag.Lineas = pag.Lineas.Where(l => !Mrz.ParecidaAMrz(l)).Concat(lineas.Where(Mrz.ParecidaAMrz)).ToList();
        return pag;
    }

    public List<string> ReleeEnBandas(Mat img, int bandas = Bandas)
    {
        if (img.Rows < 40) return new();
        int zoom = img.Cols * 2 <= BandaAnchoMax ? 2 : 1;
        double alto = (double)img.Rows / bandas, solape = alto * BandaSolape;
        var lineas = new List<string>();
        for (int i = 0; i < bandas; i++)
        {
            int y0 = Math.Max(0, (int)(i * alto - solape)), y1 = Math.Min(img.Rows, (int)((i + 1) * alto + solape));
            if (y1 - y0 < 10) continue;
            using var banda = new Mat(img, new Rect(0, y0, img.Cols, y1 - y0));
            using var ampliada = zoom > 1 ? PilResize.Reescala(banda, banda.Cols * zoom, banda.Rows * zoom, PilResize.Filtro.Lanczos) : banda.Clone();
            var ampl = ampliada;
            lineas.AddRange(Mide("bandas", () => motor.Lee(ampl)).Select(r => r.Texto));
        }
        return lineas;
    }

    public Pagina OcrPagina(Mat img)
    {
        var pagina = OcrOrientada(img);
        if (Mrz.ParseaDesdeTexto(pagina.Lineas) == null) pagina = RescataMrz(img, pagina);
        if (Mejoras.L68_Enderezado) Enderezado.Aplica(pagina);   // después del rescate: RescataMrz recorta la foto con las cajas sin girar
        return pagina;
    }

    // ------------------------------------------------------------ expediente
    public sealed record Archivo(string Nombre, byte[] Datos);

    /// <summary>Una página por leer. El texto propio solo lo traen los PDF digitales; en el resto va vacío.</summary>
    sealed record Entrada(string Nombre, Mat Img, string Texto);

    static List<Entrada> Prepara(Archivo a)
    {
        var imagenes = ArchivoAImagenes(a.Nombre, a.Datos);
        var textos = Mejoras.L110_PdfEnteros && EsPdf(a.Nombre) ? PaginasDePdf.Textos(a.Datos) : new();
        return imagenes.Select((m, i) => new Entrada(a.Nombre, m, textos.ElementAtOrDefault(i) ?? "")).ToList();
    }

    /// <summary>Avance de la lectura para la pantalla: paso («preparar», «leer», «reglas»), archivo actual y contador.</summary>
    public sealed record ProgresoLectura(string Paso, string? Archivo, int Hecho, int Total);

    /// <summary>Lee todas las páginas de los archivos y aplica las reglas. Devuelve también las páginas (para mostrar el origen de cada dato).</summary>
    public (ResultadoExtraccion resultado, List<Pagina> paginas) Extrae(IEnumerable<Archivo> archivos, Action<ProgresoLectura>? progreso = null, CancellationToken cancelar = default)
    {
        var lista = archivos.ToList();
        if (lista.Count == 0) throw new ArgumentException("No se ha proporcionado ningún documento.");
        var entradas = new List<Entrada>();
        var pdfDe = new Dictionary<string, byte[]>();   // L111: para volver a dibujar a más resolución la página que se parte
        foreach (var a in lista) if (EsPdf(a.Nombre)) pdfDe.TryAdd(a.Nombre, a.Datos);
        var paginas = new List<Pagina>(); var imagenDe = new Dictionary<Pagina, Mat>(ReferenceEqualityComparer.Instance);
        try
        {
            progreso?.Invoke(new ProgresoLectura("preparar", null, 0, lista.Count));
            foreach (var a in lista) { cancelar.ThrowIfCancellationRequested(); entradas.AddRange(Prepara(a)); }
            int n = 0;
            var pagsDe = new Dictionary<string, int>(); var primerTipo = new Dictionary<string, string>();
            foreach (var (nombre, img, texto) in entradas)
            {
                cancelar.ThrowIfCancellationRequested();
                // L110 sustituye a L26. L26 (velocidad): un PDF cuya primera página no es un documento útil (o que ya lleva 3 páginas) no se lee entero
                int k = pagsDe.GetValueOrDefault(nombre); pagsDe[nombre] = k + 1;
                if (Mejoras.L110_PdfEnteros) { if (PaginasDePdf.SePuedeSaltar(k, texto, primerTipo.GetValueOrDefault(nombre))) { n++; continue; } }
                else if (Mejoras.L26_PdfLargos && k >= 1 && (k >= 3 || primerTipo.GetValueOrDefault(nombre) is Clasificador.Desconocido or Clasificador.Nomina or Clasificador.SeguridadSocial)) { n++; continue; }   // vida laboral: el nº está en la 1.ª página, el resto es el historial
                progreso?.Invoke(new ProgresoLectura("leer", nombre, n, entradas.Count));
                var pag = OcrPagina(img);
                pag.Origen = nombre; pag.Tipo = Clasificador.ClasificaPagina(pag);
                if (k == 0 || Mejoras.L110_PdfEnteros) primerTipo[nombre] = pag.Tipo;   // con L110, el de la última página leída
                // L111: una hoja con varios documentos se parte, y cada trozo se lee como si hubiera llegado en su propio archivo (mismo Origen)
                var trozos = Mejoras.L111_HojaConVarios ? RecorteDeHoja.Trocea(this, pag, img, texto, pdfDe.GetValueOrDefault(nombre), k) : null;
                if (Mejoras.L131_BandaAMediasEnPdf) trozos ??= BandaAMedias.Relee(this, pag, texto, pdfDe.GetValueOrDefault(nombre), k);
                trozos ??= new() { (pag, Mejoras.L2_Mrz && pag.ImagenOrientada != null ? pag.ImagenOrientada : img) };
                foreach (var (p, imagen) in trozos)
                {
                    p.Origen = nombre; if (!ReferenceEquals(p, pag)) p.Tipo = Clasificador.ClasificaPagina(p);
                    imagenDe[p] = imagen; paginas.Add(p);
                    if (Mejoras.L67_RelecturaDeZonas) RelecturaDeZonas.Completa(p, imagen, m => Mide("zonas", () => motor.Lee(m)));
                }
                n++;
            }
            cancelar.ThrowIfCancellationRequested();
            progreso?.Invoke(new ProgresoLectura("reglas", null, entradas.Count, entradas.Count));
            // V3 (velocidad): las reglas piden la relectura por franjas desde cuatro sitios (falta el
            // IBAN, falta el nº de la Seguridad Social, no hay domicilio, el domicilio no valida). Leer
            // la misma página por segunda vez daría exactamente lo mismo, así que se guarda la primera
            // y se reparte. Mismo resultado, una sola lectura por página.
            var franjasDe = new Dictionary<Pagina, List<string>>(ReferenceEqualityComparer.Instance);
            var res = Extractor.Extrae(paginas, p =>
            {
                if (franjasDe.TryGetValue(p, out var ya)) { cuenta["franjas_guardadas"]++; return ya; }
                var leido = imagenDe.TryGetValue(p, out var m) ? ReleeEnBandas(m) : new List<string>();
                franjasDe[p] = leido;
                return leido;
            });
            if (Mejoras.L25_Faltantes) res.Faltan = Faltantes.Calcula(paginas, res.Datos);
            progreso?.Invoke(new ProgresoLectura("listo", null, entradas.Count, entradas.Count));
            return (res, paginas);
        }
        finally { foreach (var m in imagenDe.Values) m.Dispose(); foreach (var e in entradas) e.Img.Dispose(); foreach (var pg in paginas) pg.ImagenOrientada?.Dispose(); }
    }
}
