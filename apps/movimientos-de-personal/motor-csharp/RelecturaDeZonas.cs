using System.Text.RegularExpressions;
using OpenCvSharp;

namespace Lector.Core;

/// <summary>
/// L67: el detector pierde caracteres sueltos (el «5» de «C MAYOR 5», la «M» del sexo) porque son una mancha pequeña separada del resto.
/// Si el dato falta donde tendría que estar, se vuelve a leer ampliado SOLO ese trozo de la foto. No sustituye una lectura por otra:
/// la línea nueva tiene que empezar igual que la que había, y lo que añade pasa por los mismos controles que todo lo demás.
/// </summary>
public static class RelecturaDeZonas
{
    /// <summary>Anchura de trabajo de la zona ampliada: más no mejora la lectura y cuesta tiempo.</summary>
    const int AnchoObjetivo = 1600, ZoomMaximo = 4;


    /// <param name="imagen">La foto completa, ya derecha.</param>
    /// <param name="lee">El motor de lectura.</param>
    /// <returns>Cuántos trozos se han completado.</returns>
    public static int Completa(Pagina pag, Mat imagen, Func<Mat, List<Renglon>> lee)
    {
        if (pag.Ancho <= 0 || pag.Cajas.Count == 0) return 0;
        int hechos = 0;
        if (pag.Tipo is Clasificador.DniReverso or Clasificador.DniAnverso && CompletaPortal(pag, imagen, lee)) hechos++;
        if (pag.Tipo == Clasificador.DniAnverso && CompletaSexo(pag, imagen, lee)) hechos++;
        return hechos;
    }

    // ---------------------------------------------------------------- el número de la calle
    static bool CompletaPortal(Pagina pag, Mat imagen, Func<Mat, List<Renglon>> lee)
    {
        var rotulo = pag.Cajas.FirstOrDefault(c => Texto.Plano(c.Texto).StartsWith("DOMICILI", StringComparison.Ordinal));
        if (rotulo == null) return false;
        var calle = pag.Cajas.Where(c => Debajo(rotulo, c, 2.5)).OrderBy(c => c.CentroY).FirstOrDefault();
        if (calle == null) return false;
        var mismaFila = pag.Cajas.Where(c => Math.Abs(c.CentroY - calle.CentroY) < calle.Alto * 0.6);
        if (mismaFila.Any(c => c.Texto.Any(char.IsAsciiDigit))) return false;

        double h = calle.Alto, ancho = Math.Max(calle.X1 - calle.X0, 18 * h);
        var nuevas = LeeZona(pag, imagen, lee, calle.X0 - h, rotulo.Y0 - h * 0.3, calle.X1 + ancho, calle.Y1 + 2.5 * h);
        var fila = nuevas.Where(c => Math.Abs(c.CentroY - calle.CentroY) < h * 0.6 && c.Alto < 2 * h).OrderBy(c => c.X0).ToList();
        if (Mejoras.L67b_UnSoloRenglon) fila = UnSoloRenglon(fila, h);
        if (fila.Count == 0 || !fila.Any(c => c.Texto.Any(char.IsAsciiDigit))) return false;
        var antes = Texto.Plano(calle.Texto); var ahora = Texto.Plano(string.Concat(fila.Select(c => c.Texto)));
        if (antes.Length < 4 || ahora.Length <= antes.Length || Difflib.Ratio(antes, ahora[..antes.Length]) < 0.8) return false;
        Cambia(pag, mismaFila.Where(c => !Mejoras.L67b_UnSoloRenglon || c.X0 <= fila[^1].X1).ToList(), fila);   // lo que ya estaba más allá del hueco no es de este renglón: se queda
        return true;
    }

    /// <summary>Hueco máximo, en alturas de letra, entre dos trozos del mismo renglón.</summary>
    const double HuecoMaximo = 4;

    /// <summary>
    /// De las cajas de la fila (de izquierda a derecha), las que forman UN renglón: desde la primera, mientras no haya un hueco de más de
    /// <see cref="HuecoMaximo"/> alturas. Una cifra suelta al otro lado de la hoja, en la misma fila, no es el número de la calle.
    /// </summary>
    static List<Caja> UnSoloRenglon(List<Caja> fila, double alto)
    {
        var renglon = new List<Caja>();
        foreach (var c in fila)
        {
            if (renglon.Count > 0 && c.X0 - renglon[^1].X1 > HuecoMaximo * alto) break;
            renglon.Add(c);
        }
        return renglon;
    }

    // ---------------------------------------------------------------- la letra del sexo
    static bool CompletaSexo(Pagina pag, Mat imagen, Func<Mat, List<Renglon>> lee)
    {
        var rotulo = pag.Cajas.FirstOrDefault(c => Texto.Plano(c.Texto).StartsWith("SEX", StringComparison.Ordinal));
        if (rotulo == null || pag.Cajas.Any(c => Texto.Plano(c.Texto) is "M" or "F" && Debajo(rotulo, c, 2.0))) return false;
        double h = rotulo.Alto;
        foreach (double derecha in new[] { 4.0, 14.0 })   // primero solo la letra; si el detector no la ve aislada, con lo que tiene al lado
        {
            var nuevas = LeeZona(pag, imagen, lee, rotulo.X0 - h, rotulo.Y0 - h * 0.3, rotulo.X0 + derecha * h, rotulo.Y1 + 2.2 * h);
            var letra = nuevas.FirstOrDefault(c => Debajo(rotulo, c, 2.0) && LetraDelSexo(c) != null);
            if (letra == null) continue;
            Cambia(pag, new List<Caja>(), new List<Caja> { letra with { Texto = LetraDelSexo(letra)! } });
            return true;
        }
        return false;
    }

    /// <summary>Debajo de «SEXO» solo puede haber una M o una F: manda el reconocedor que haya leído una de las dos, y si no, la letra a la que se parece.</summary>
    static string? LetraDelSexo(Caja c)
    {
        var lecturas = new[] { Texto.Plano(c.Texto), Texto.Plano(c.TextoOtro ?? "") };
        return lecturas.FirstOrDefault(l => l is "M" or "F") ?? lecturas.Select(l => l switch { "H" or "N" or "W" => "M", "E" or "P" => "F", _ => null }).FirstOrDefault(l => l != null);
    }

    static bool Debajo(Caja rotulo, Caja c, double alturas) =>
        c.CentroY > rotulo.Y1 && c.Y0 - rotulo.Y1 < rotulo.Alto * alturas && c.X0 < rotulo.X1 && c.X1 > rotulo.X0;

    /// <summary>Lee ampliado el rectángulo dado (en coordenadas de la página) y devuelve las cajas en esas mismas coordenadas.</summary>
    static List<Caja> LeeZona(Pagina pag, Mat imagen, Func<Mat, List<Renglon>> lee, double x0, double y0, double x1, double y1)
    {
        double f = (double)imagen.Cols / pag.Ancho;   // la página se redujo para leerla; aquí se recorta de la foto original
        int ix = Math.Clamp((int)(x0 * f), 0, imagen.Cols - 1), iy = Math.Clamp((int)(y0 * f), 0, imagen.Rows - 1);
        int an = Math.Min(imagen.Cols - ix, (int)((x1 - x0) * f)), al = Math.Min(imagen.Rows - iy, (int)((y1 - y0) * f));
        if (an < 12 || al < 12) return new();
        double zoom = Math.Clamp((double)AnchoObjetivo / an, 1.0, ZoomMaximo);
        using var ampliada = pag.Inclinacion == 0 ? Recorta(imagen, new Rect(ix, iy, an, al), zoom) : RecortaRecto(pag, imagen, f, ix, iy, an, al, zoom);
        double ex = f * zoom;
        return lee(ampliada).Select(Caja.DesdeRenglon).Where(c => c != null)
            .Select(c => c! with { X0 = c.X0 / ex + ix / f, X1 = c.X1 / ex + ix / f, Y0 = c.Y0 / ex + iy / f, Y1 = c.Y1 / ex + iy / f }).ToList();
    }

    static Mat Recorta(Mat imagen, Rect zona, double zoom)
    {
        using var recorte = new Mat(imagen, zona);
        return PilResize.Reescala(recorte, (int)(zona.Width * zoom), (int)(zona.Height * zoom), PilResize.Filtro.Lanczos);
    }

    /// <summary>Con la página torcida las cajas están giradas respecto a la foto: se recorta deshaciendo el giro, y de paso el trozo sale recto.</summary>
    static Mat RecortaRecto(Pagina pag, Mat imagen, double f, int x, int y, int ancho, int alto, double zoom)
    {
        double cos = Math.Cos(pag.Inclinacion), sen = Math.Sin(pag.Inclinacion), cx = pag.Ancho * f / 2, cy = pag.Alto * f / 2;
        using var m = new Mat(2, 3, MatType.CV_64FC1);
        m.Set(0, 0, zoom * cos); m.Set(0, 1, zoom * sen); m.Set(0, 2, zoom * (cx - cos * cx - sen * cy - x));
        m.Set(1, 0, -zoom * sen); m.Set(1, 1, zoom * cos); m.Set(1, 2, zoom * (cy + sen * cx - cos * cy - y));
        var recta = new Mat();
        Cv2.WarpAffine(imagen, recta, m, new Size((int)(ancho * zoom), (int)(alto * zoom)), InterpolationFlags.Cubic, BorderTypes.Replicate);
        return recta;
    }

    static void Cambia(Pagina pag, List<Caja> fuera, List<Caja> dentro)
    {
        int donde = fuera.Count > 0 ? pag.Cajas.IndexOf(fuera[0]) : pag.Cajas.Count;
        pag.Cajas = pag.Cajas.Take(donde).Where(c => !fuera.Contains(c)).Concat(dentro).Concat(pag.Cajas.Skip(donde).Where(c => !fuera.Contains(c))).ToList();
        var textos = fuera.Select(c => c.Texto).ToHashSet();
        int linea = fuera.Count > 0 ? pag.Lineas.FindIndex(textos.Contains) : -1;
        var lineas = pag.Lineas.Where(l => !textos.Contains(l)).ToList();
        lineas.InsertRange(linea < 0 ? lineas.Count : Math.Min(linea, lineas.Count), dentro.Select(c => c.Texto));
        pag.Lineas = lineas;
    }
}
