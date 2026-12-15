using OpenCvSharp;

namespace Lector.Core;

/// <summary>
/// Reescalado idéntico a Pillow (<c>Image.resize</c> con BICUBIC o LANCZOS, con antialiasing y aritmética entera de 22 bits).
/// El Python reduce las fotos grandes y amplía franjas con Pillow; para que el motor .NET vea los MISMOS píxeles hay que
/// reproducir ese algoritmo (cv2.resize no lo hace: INTER_CUBIC no hace antialiasing al reducir).
/// </summary>
public static class PilResize
{
    public enum Filtro { Bicubico, Lanczos }
    const int PrecisionBits = 22;

    static double Soporte(Filtro f) => f == Filtro.Bicubico ? 2.0 : 3.0;

    static double Peso(Filtro f, double x)
    {
        if (f == Filtro.Bicubico)
        {
            const double a = -0.5; x = Math.Abs(x);
            if (x < 1.0) return ((a + 2.0) * x - (a + 3.0)) * x * x + 1;
            if (x < 2.0) return (((x - 5) * x + 8) * x - 4) * a;
            return 0.0;
        }
        static double Sinc(double v) => v == 0.0 ? 1.0 : Math.Sin(v * Math.PI) / (v * Math.PI);
        return -3.0 <= x && x < 3.0 ? Sinc(x) * Sinc(x / 3.0) : 0.0;
    }

    static (int[] inicio, int[] longitud, int[][] coef) Coeficientes(int entrada, int salida, Filtro filtro)
    {
        double escala = (double)entrada / salida, escalaFiltro = Math.Max(escala, 1.0);
        double soporte = Soporte(filtro) * escalaFiltro;
        var ini = new int[salida]; var lon = new int[salida]; var coef = new int[salida][];
        for (int xx = 0; xx < salida; xx++)
        {
            double centro = (xx + 0.5) * escala, ss = 1.0 / escalaFiltro;
            int xmin = (int)(centro - soporte + 0.5); if (xmin < 0) xmin = 0;
            int xmax = (int)(centro + soporte + 0.5); if (xmax > entrada) xmax = entrada;
            xmax -= xmin;
            var k = new double[xmax]; double ww = 0;
            for (int x = 0; x < xmax; x++) { double w = Peso(filtro, (x + xmin - centro + 0.5) * ss); k[x] = w; ww += w; }
            var kk = new int[xmax];
            for (int x = 0; x < xmax; x++)
            {
                if (ww != 0.0) k[x] /= ww;
                kk[x] = k[x] < 0 ? (int)(-0.5 + k[x] * (1 << PrecisionBits)) : (int)(0.5 + k[x] * (1 << PrecisionBits));
            }
            ini[xx] = xmin; lon[xx] = xmax; coef[xx] = kk;
        }
        return (ini, lon, coef);
    }

    static byte Recorta8(long v) { long r = v >> PrecisionBits; return (byte)(r < 0 ? 0 : r > 255 ? 255 : r); }

    /// <summary>Reescala una imagen de 3 canales de 8 bits (BGR o RGB: se trata igual) como lo haría Pillow.</summary>
    public static Mat Reescala(Mat origen, int nuevoAncho, int nuevoAlto, Filtro filtro = Filtro.Bicubico)
    {
        if (origen.Channels() != 3) throw new ArgumentException("Se esperan 3 canales.");
        int w = origen.Cols, h = origen.Rows;
        using var continuo = origen.IsContinuous() ? origen.Clone() : origen.Clone();
        var px = new byte[w * h * 3];
        System.Runtime.InteropServices.Marshal.Copy(continuo.Data, px, 0, px.Length);
        byte[] actual = px; int aw = w, ah = h;

        if (nuevoAncho != w)
        {
            var (ini, lon, coef) = Coeficientes(w, nuevoAncho, filtro);
            var sal = new byte[nuevoAncho * ah * 3];
            for (int y = 0; y < ah; y++)
                for (int xx = 0; xx < nuevoAncho; xx++)
                {
                    long s0 = 1L << (PrecisionBits - 1), s1 = s0, s2 = s0; var k = coef[xx]; int x0 = ini[xx];
                    for (int x = 0; x < lon[xx]; x++) { int p = (y * aw + x0 + x) * 3; s0 += (long)actual[p] * k[x]; s1 += (long)actual[p + 1] * k[x]; s2 += (long)actual[p + 2] * k[x]; }
                    int o = (y * nuevoAncho + xx) * 3; sal[o] = Recorta8(s0); sal[o + 1] = Recorta8(s1); sal[o + 2] = Recorta8(s2);
                }
            actual = sal; aw = nuevoAncho;
        }
        if (nuevoAlto != h)
        {
            var (ini, lon, coef) = Coeficientes(h, nuevoAlto, filtro);
            var sal = new byte[aw * nuevoAlto * 3];
            for (int yy = 0; yy < nuevoAlto; yy++)
            {
                var k = coef[yy]; int y0 = ini[yy];
                for (int x = 0; x < aw; x++)
                {
                    long s0 = 1L << (PrecisionBits - 1), s1 = s0, s2 = s0;
                    for (int y = 0; y < lon[yy]; y++) { int p = ((y0 + y) * aw + x) * 3; s0 += (long)actual[p] * k[y]; s1 += (long)actual[p + 1] * k[y]; s2 += (long)actual[p + 2] * k[y]; }
                    int o = (yy * aw + x) * 3; sal[o] = Recorta8(s0); sal[o + 1] = Recorta8(s1); sal[o + 2] = Recorta8(s2);
                }
            }
            actual = sal; ah = nuevoAlto;
        }
        var r = new Mat(ah, aw, MatType.CV_8UC3);
        System.Runtime.InteropServices.Marshal.Copy(actual, 0, r.Data, actual.Length);
        return r;
    }
}
