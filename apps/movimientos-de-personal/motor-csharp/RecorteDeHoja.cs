using Docnet.Core;
using Docnet.Core.Models;
using OpenCvSharp;

namespace Lector.Core;

/// <summary>
/// L111: recorta de la hoja los trozos que <see cref="HojaConVarios"/> ha propuesto y los lee cada uno como si hubiera llegado en su propio archivo
/// (<see cref="LectorDocumentos.OcrPagina"/>: cada cara se orienta y se endereza por su cuenta). Si leídos así se lee peor que la hoja entera
/// (menos texto, o se pierde la banda), se queda con la hoja entera.
/// </summary>
public static class RecorteDeHoja
{
    /// <summary>Resolución a la que se vuelve a dibujar una página de PDF que se va a partir (la normal es 144 ppp: una tarjeta en un A4 queda en ~480 px de ancho).</summary>
    const double PuntosPorPulgada = 300, PuntosDelPdf = 72, LadoMaximoPdf = 4600;
    /// <summary>Letras de texto propio de una página digital de PDF a partir de las cuales no se parte: es un papel, no un escaneo.</summary>
    public const int LetrasDePaginaDigital = 50;
    /// <summary>Varios trozos: se admite hasta un 10 % menos de texto que la hoja entera (el ruido del fondo cuenta en la entera).</summary>
    const double TextoMinimoVarios = 0.9;
    /// <summary>Lado largo de la imagen que entra al OCR (el de <c>LectorDocumentos.MaxLado</c>): más grande se reduce.</summary>
    const double LadoDelOcr = 2000;
    /// <summary>Una tarjeta suelta solo se recorta si así se lee con al menos 1,8 veces más píxeles por letra que dentro de la hoja entera. Si no, se lee igual y solo cambia el azar del detector (en un caso real empeoró sin ganar nada).</summary>
    public const double GananciaMinimaDelRecorte = 1.8;

    /// <summary>Cuántas veces más píxeles por letra tiene un trozo leído por su cuenta que la hoja entera. <paramref name="px"/> = píxeles de la imagen de origen por unidad del marco de la hoja.</summary>
    public static double Ganancia(HojaConVarios.Zona z, double px) => px * Math.Min(1.0, LadoDelOcr / Math.Max(1.0, Math.Max(z.An, z.Al) * px));

    /// <summary>
    /// Parte (o recorta) la hoja ya leída. Devuelve los trozos con la imagen sobre la que están medidas sus cajas, o null si la hoja se queda entera.
    /// Quien llama pone el <c>Origen</c> y el <c>Tipo</c> y se encarga de liberar las imágenes (y la <c>ImagenOrientada</c> de la hoja si se sustituye).
    /// </summary>
    /// <param name="entera">La hoja ya leída y clasificada.</param>
    /// <param name="imagen">La hoja tal como se cargó (sin girar).</param>
    /// <param name="textoDigital">El texto propio de la página (PDF digital); vacío en un escaneo.</param>
    /// <param name="pdf">Los bytes del PDF del que sale la página (null si es una imagen) y su número de página.</param>
    public static List<(Pagina pagina, Mat imagen)>? Trocea(LectorDocumentos lector, Pagina entera, Mat imagen, string? textoDigital, byte[]? pdf, int numeroDePagina)
    {
        if (!Mejoras.L111_HojaConVarios || (textoDigital ?? "").Count(char.IsLetter) >= LetrasDePaginaDigital) return null;
        if (entera.Giro != 0 && entera.ImagenOrientada == null) return null;   // sin la imagen orientada no se puede situar nada (L2 apagada)
        var trabajo = entera.ImagenOrientada ?? imagen;
        var zonas = HojaConVarios.Propone(entera, trabajo);
        if (zonas == null) return null;

        Mat? altaResolucion = null, origen = trabajo;
        try
        {
            if (Mejoras.L114_PdfAAltaResolucion && pdf != null)
            {
                var dibujada = PdfAltaResolucion(pdf, numeroDePagina);
                if (dibujada != null)
                {
                    if (entera.Giro == 0) altaResolucion = dibujada;
                    else { altaResolucion = LectorDocumentos.Gira(dibujada, entera.Giro); dibujada.Dispose(); }   // la misma vuelta que se dio a la hoja
                    origen = altaResolucion;
                }
            }
            double f = (double)origen.Cols / entera.Ancho;
            // Una tarjeta suelta solo se recorta si hay de dónde sacar más resolución (la página de un PDF dibujada a 300 ppp). Recortar una foto que ya está a su resolución
            // no mejora nada y cambia el azar del detector: en un expediente de fotos de pruebas pasó de verde a ámbar sin ganar un solo dato.
            if (zonas.Count == 1 && (altaResolucion == null || Ganancia(zonas[0], f) < GananciaMinimaDelRecorte)) return null;
            var trozos = new List<(Pagina pagina, Mat imagen)>();
            foreach (var z in zonas)
            {
                int x = Math.Clamp((int)Math.Floor(z.X * f), 0, origen.Cols - 1), y = Math.Clamp((int)Math.Floor(z.Y * f), 0, origen.Rows - 1);
                int an = Math.Min(origen.Cols - x, (int)Math.Ceiling(z.An * f)), al = Math.Min(origen.Rows - y, (int)Math.Ceiling(z.Al * f));
                if (an < 40 || al < 40) { Libera(trozos); return null; }
                using var vista = new Mat(origen, new Rect(x, y, an, al));
                var recorte = vista.Clone();   // propio: la hoja de alta resolución se libera al salir
                var pag = lector.OcrPagina(recorte);
                Apunta(pag, entera, z);
                var base_ = pag.ImagenOrientada ?? recorte;
                if (!ReferenceEquals(base_, recorte)) recorte.Dispose();   // las cajas están medidas sobre la orientada
                trozos.Add((pag, base_));
            }
            if (!LeeMejor(entera, trozos.Select(t => t.pagina).ToList(), zonas.Count == 1)) { Libera(trozos); return null; }
            entera.ImagenOrientada?.Dispose(); entera.ImagenOrientada = null;
            return trozos;
        }
        finally { altaResolucion?.Dispose(); }
    }

    static void Libera(List<(Pagina pagina, Mat imagen)> trozos)
    {
        foreach (var (p, im) in trozos) { p.ImagenOrientada?.Dispose(); im.Dispose(); }
        trozos.Clear();
    }

    /// <summary>Dónde estaba este trozo en la hoja: lo que necesita quien pinte de dónde sale cada dato.</summary>
    public static void Apunta(Pagina trozo, Pagina hoja, HojaConVarios.Zona z)
    {
        trozo.RecorteX = z.X; trozo.RecorteY = z.Y;
        trozo.HojaAncho = hoja.Ancho; trozo.HojaAlto = hoja.Alto;
        double propio = trozo.Giro % 180 == 0 ? trozo.Ancho : trozo.Alto;   // ancho del trozo antes de girarlo
        trozo.EscalaDelRecorte = propio > 0 ? z.An / propio : 1;
    }

    public static int Puntos(Pagina p) => p.Cajas.Where(c => c.Confianza > 0.4).Sum(c => c.Texto.Count(char.IsLetterOrDigit));

    /// <summary>¿Leídos por separado se lee al menos como la hoja entera? Si no, o si se pierde la banda MRZ, no vale la pena.</summary>
    public static bool LeeMejor(Pagina entera, List<Pagina> trozos, bool unSolo)
    {
        if (Mrz.ParseaDesdeTexto(entera.Lineas) != null && !trozos.Any(t => Mrz.ParseaDesdeTexto(t.Lineas) != null)) return false;
        int antes = Puntos(entera), ahora = trozos.Sum(Puntos);
        return unSolo ? ahora >= antes : ahora >= TextoMinimoVarios * antes;
    }

    // ------------------------------------------------------------------ PDF a más resolución
    /// <summary>La página del PDF a ~300 ppp, sobre blanco (BGR); null si no se puede.</summary>
    public static Mat? PdfAltaResolucion(byte[] datos, int pagina)
    {
        try
        {
            double escala;
            using (var doc1 = DocLib.Instance.GetDocReader(datos, new PageDimensions(1.0)))
            {
                if (pagina >= doc1.GetPageCount()) return null;
                using var p1 = doc1.GetPageReader(pagina);
                escala = Math.Min(PuntosPorPulgada / PuntosDelPdf, LadoMaximoPdf / Math.Max(1, Math.Max(p1.GetPageWidth(), p1.GetPageHeight())));
            }
            using var doc = DocLib.Instance.GetDocReader(datos, new PageDimensions(escala));
            using var p = doc.GetPageReader(pagina);
            int w = p.GetPageWidth(), h = p.GetPageHeight();
            var bgra = p.GetImage();
            var bgr = new byte[w * h * 3];
            for (int px = 0, o = 0, s = 0; px < w * h; px++, s += 4, o += 3)
            {
                int a = bgra[s + 3];   // sobre blanco, como PdfAImagenes
                bgr[o] = (byte)((bgra[s] * a + 255 * (255 - a) + 127) / 255);
                bgr[o + 1] = (byte)((bgra[s + 1] * a + 255 * (255 - a) + 127) / 255);
                bgr[o + 2] = (byte)((bgra[s + 2] * a + 255 * (255 - a) + 127) / 255);
            }
            var m = new Mat(h, w, MatType.CV_8UC3);
            System.Runtime.InteropServices.Marshal.Copy(bgr, 0, m.Data, bgr.Length);
            return m;
        }
        catch (Exception) { return null; }   // sin alta resolución se recorta de la normal
    }
}
