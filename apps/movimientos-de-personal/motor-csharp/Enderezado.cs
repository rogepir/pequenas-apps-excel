namespace Lector.Core;

/// <summary>
/// L68: en una foto torcida el rectángulo que envuelve cada renglón es mucho más alto que el renglón, y al reconstruir las filas se mezclan
/// dos o tres. Aquí se mide la inclinación con los propios renglones y se giran las COORDENADAS de las cajas (la imagen no se toca).
/// </summary>
public static class Enderezado
{
    const double MinimoGrados = 0.7, MaximoGrados = 30, RenglonLargo = 4;   // un renglón vale para medir si es 4 veces más ancho que alto
    const int RenglonesMinimos = 4;

    /// <summary>Inclinación del texto en radianes (positiva: baja hacia la derecha). 0 si está recta o no hay con qué medirla.</summary>
    public static double Inclinacion(IEnumerable<Caja> cajas)
    {
        var medidas = cajas.Where(c => c.Esquinas is { Length: 4 }).Select(c => Lado(c.Esquinas!)).Where(m => m.largo > m.alto * RenglonLargo && Math.Abs(m.angulo) < Math.PI / 4).OrderBy(m => m.angulo).ToList();
        if (medidas.Count < RenglonesMinimos) return 0;
        double mitad = medidas.Sum(m => m.largo) / 2, suma = 0;
        var angulo = medidas.First(m => (suma += m.largo) >= mitad).angulo;   // mediana, pesando más los renglones largos
        var grados = Math.Abs(angulo) * 180 / Math.PI;
        return grados is >= MinimoGrados and <= MaximoGrados ? angulo : 0;
    }

    static (double angulo, double largo, double alto) Lado(float[][] e)
    {
        double dx = (e[1][0] + e[2][0] - e[0][0] - e[3][0]) / 2.0, dy = (e[1][1] + e[2][1] - e[0][1] - e[3][1]) / 2.0;
        return (Math.Atan2(dy, dx), Math.Sqrt(dx * dx + dy * dy), Math.Sqrt(Math.Pow(e[3][0] - e[0][0], 2) + Math.Pow(e[3][1] - e[0][1], 2)));
    }

    /// <summary>Deja las cajas de la página como si la foto estuviera recta y apunta cuánto se han girado.</summary>
    public static void Aplica(Pagina pag)
    {
        double a = Inclinacion(pag.Cajas);
        if (a == 0 || pag.Ancho <= 0) return;
        double cos = Math.Cos(a), sen = Math.Sin(a), cx = pag.Ancho / 2.0, cy = pag.Alto / 2.0;
        pag.Cajas = pag.Cajas.Select(c =>
        {
            if (c.Esquinas is not { Length: 4 }) return c;
            var p = c.Esquinas.Select(q => new[] { (float)(cos * (q[0] - cx) + sen * (q[1] - cy) + cx), (float)(-sen * (q[0] - cx) + cos * (q[1] - cy) + cy) }).ToArray();
            double x0 = p.Min(q => q[0]), x1 = p.Max(q => q[0]), y0 = p.Min(q => q[1]), y1 = p.Max(q => q[1]);
            // En perspectiva no todos los renglones tienen el mismo giro: al que le queda algo se le da su altura de verdad, centrada.
            var (resto, largo, alto) = Lado(p);
            if (largo > alto && Math.Abs(resto) < Math.PI / 4)   // el número de soporte, impreso en vertical, se queda como está
                { double medio = (y0 + y1) / 2, mitadAlto = Math.Min(alto, y1 - y0) / 2; y0 = medio - mitadAlto; y1 = medio + mitadAlto; }
            return c with { Esquinas = p, X0 = x0, X1 = x1, Y0 = y0, Y1 = y1 };
        }).ToList();
        pag.Inclinacion = a;
    }
}
