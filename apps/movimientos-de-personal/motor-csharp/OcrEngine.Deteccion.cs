// Segunda parte de OcrEngine: encontrar dónde hay renglones en la imagen (el modelo de
// detección DB de PaddleOCR y su posproceso). Está en su propio archivo para que el motor no
// sea un archivo enorme; es el mismo código, movido tal cual.
using Clipper2Lib;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;
using OpenCvSharp;

namespace Lector.Core;

public sealed partial class OcrEngine
{
    // ------------------------------------------------------------ detección
    List<Point2f[]> Detecta(Mat img)
    {
        int h = img.Rows, w = img.Cols;
        // DetPreProcess (limit_type=min, 736)
        double ratio = 1.0;
        if (Math.Min(h, w) < LimitSideLen) ratio = h < w ? (double)LimitSideLen / h : (double)LimitSideLen / w;
        int rh = Redondea32((int)(h * ratio)), rw = Redondea32((int)(w * ratio));
        if (rh <= 0 || rw <= 0) return new();
        using var rs = new Mat(); Cv2.Resize(img, rs, new Size(rw, rh));
        var datos = new float[3 * rh * rw];
        if (detV6) NormalizaImageNet(rs, datos, detInvierte); else Normaliza(rs, datos, 0.5f, 0.5f);   // L70: v6 usa media/desviación de ImageNet
        var entrada = new DenseTensor<float>(datos, new[] { 1, 3, rh, rw });
        float[] pred; int mh, mw;
        lock (bloqueo)
        {
            using var res = det.Run(new[] { NamedOnnxValue.CreateFromTensor(det.InputNames[0], entrada) });
            var t = res.First().AsTensor<float>(); mh = t.Dimensions[2]; mw = t.Dimensions[3]; pred = t.ToArray();
        }

        // DBPostProcess
        using var seg = new Mat(mh, mw, MatType.CV_8UC1);
        for (int y = 0; y < mh; y++) for (int x = 0; x < mw; x++) seg.Set(y, x, (byte)(pred[y * mw + x] > detThresh ? 1 : 0));
        using var mascara = new Mat();
        using (var k = Mat.Ones(2, 2, MatType.CV_8UC1).ToMat()) Cv2.Dilate(seg, mascara, k);
        using var bin = new Mat(); Cv2.Multiply(mascara, Scalar.All(255), bin);
        // mismo resultado que (bitmap*255).astype(uint8): valores 0/255
        Cv2.FindContours(bin, out Point[][] contornos, out _, RetrievalModes.List, ContourApproximationModes.ApproxSimple);
        using var mapa = new Mat(mh, mw, MatType.CV_32FC1);
        mapa.SetArray(pred);

        var cajas = new List<Point2f[]>();
        int n = Math.Min(contornos.Length, detMaxCandidatos);
        for (int i = 0; i < n; i++)
        {
            var (puntos, lado) = MiniCaja(contornos[i]);
            if (lado < MinSize) continue;
            double score = PuntuacionRapida(mapa, puntos);
            if (detBoxThresh > score) continue;
            var expandida = Expande(puntos, detUnclip);
            if (expandida.Length < 3) continue;
            var (caja, lado2) = MiniCaja(expandida.Select(p => new Point((int)p.X, (int)p.Y)).ToArray());
            if (lado2 < MinSize + 2) continue;
            for (int k = 0; k < 4; k++)
            {
                caja[k].X = (float)Math.Clamp(Math.Round(caja[k].X / mw * w, MidpointRounding.ToEven), 0, w);
                caja[k].Y = (float)Math.Clamp(Math.Round(caja[k].Y / mh * h, MidpointRounding.ToEven), 0, h);
                caja[k].X = (int)caja[k].X; caja[k].Y = (int)caja[k].Y;
            }
            cajas.Add(caja);
        }
        // filter_tag_det_res
        var filtradas = new List<Point2f[]>();
        foreach (var c0 in cajas)
        {
            var c = OrdenaHorario(c0);
            for (int k = 0; k < 4; k++) { c[k].X = (int)Math.Min(Math.Max(c[k].X, 0), w - 1); c[k].Y = (int)Math.Min(Math.Max(c[k].Y, 0), h - 1); }
            int ancho = (int)Dist(c[0], c[1]), alto = (int)Dist(c[0], c[3]);
            if (ancho <= 3 || alto <= 3) continue;
            filtradas.Add(c);
        }
        return filtradas;
    }

    static void Normaliza(Mat bgr, float[] destino, float media, float desv)
    {
        int h = bgr.Rows, w = bgr.Cols;
        bgr.GetArray(out Vec3b[] px);
        int plano = h * w;
        for (int i = 0; i < plano; i++)
        {
            destino[i] = (px[i].Item0 / 255f - media) / desv;
            destino[plano + i] = (px[i].Item1 / 255f - media) / desv;
            destino[2 * plano + i] = (px[i].Item2 / 255f - media) / desv;
        }
    }

    /// <summary>L70: normalización de PP-OCRv6 (media y desviación de ImageNet por canal, orden BGR del entrenamiento; <paramref name="invierte"/> deshace el cambio RGB↔BGR de <see cref="CanalesRgbComoBgr"/>).</summary>
    static void NormalizaImageNet(Mat bgr, float[] destino, bool invierte)
    {
        int h = bgr.Rows, w = bgr.Cols;
        bgr.GetArray(out Vec3b[] px);
        int plano = h * w;
        const float m0 = 0.485f, m1 = 0.456f, m2 = 0.406f, s0 = 0.229f, s1 = 0.224f, s2 = 0.225f;
        for (int i = 0; i < plano; i++)
        {
            byte a = invierte ? px[i].Item2 : px[i].Item0, c = px[i].Item1, b = invierte ? px[i].Item0 : px[i].Item2;
            destino[i] = (a / 255f - m0) / s0;
            destino[plano + i] = (c / 255f - m1) / s1;
            destino[2 * plano + i] = (b / 255f - m2) / s2;
        }
    }

    static double Dist(Point2f a, Point2f b) => Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Y - b.Y) * (a.Y - b.Y));

    static (Point2f[] puntos, float lado) MiniCaja(Point[] contorno)
    {
        var rect = Cv2.MinAreaRect(contorno);
        var pts = Cv2.BoxPoints(rect).OrderBy(p => p.X).ToArray();   // orden estable por x, como sorted() de Python
        int i1, i2, i3, i4;
        if (pts[1].Y > pts[0].Y) { i1 = 0; i4 = 1; } else { i1 = 1; i4 = 0; }
        if (pts[3].Y > pts[2].Y) { i2 = 2; i3 = 3; } else { i2 = 3; i3 = 2; }
        return (new[] { pts[i1], pts[i2], pts[i3], pts[i4] }, Math.Min(rect.Size.Width, rect.Size.Height));
    }

    static double PuntuacionRapida(Mat mapa, Point2f[] caja)
    {
        int h = mapa.Rows, w = mapa.Cols;
        int xmin = Math.Clamp((int)Math.Floor(caja.Min(p => p.X)), 0, w - 1), xmax = Math.Clamp((int)Math.Ceiling(caja.Max(p => p.X)), 0, w - 1);
        int ymin = Math.Clamp((int)Math.Floor(caja.Min(p => p.Y)), 0, h - 1), ymax = Math.Clamp((int)Math.Ceiling(caja.Max(p => p.Y)), 0, h - 1);
        using var m = new Mat(ymax - ymin + 1, xmax - xmin + 1, MatType.CV_8UC1, Scalar.All(0));
        var poly = caja.Select(p => new Point((int)(p.X - xmin), (int)(p.Y - ymin))).ToArray();
        Cv2.FillPoly(m, new[] { poly }, Scalar.All(1));
        using var roi = new Mat(mapa, new Rect(xmin, ymin, xmax - xmin + 1, ymax - ymin + 1));
        return Cv2.Mean(roi, m).Val0;
    }

    static Point2f[] Expande(Point2f[] caja, float unclipRatio)
    {
        // unclip: distancia = área * ratio / perímetro (Shapely), offset redondeado con Clipper
        double area = 0, per = 0;
        for (int i = 0; i < 4; i++)
        {
            var a = caja[i]; var b = caja[(i + 1) % 4];
            area += (double)a.X * b.Y - (double)b.X * a.Y; per += Dist(a, b);
        }
        area = Math.Abs(area) / 2;
        if (per <= 0) return Array.Empty<Point2f>();
        double distancia = area * unclipRatio / per;
        var path = new Path64(caja.Select(p => new Point64((long)p.X, (long)p.Y)));   // pyclipper trunca a entero
        var co = new ClipperOffset();
        co.AddPath(path, JoinType.Round, EndType.Polygon);
        var sol = new Paths64(); co.Execute(distancia, sol);
        if (sol.Count == 0) return Array.Empty<Point2f>();
        return sol[0].Select(p => new Point2f(p.X, p.Y)).ToArray();
    }

    static Point2f[] OrdenaHorario(Point2f[] pts)
    {
        var x = pts.OrderBy(p => p.X).ToArray();
        var izq = x.Take(2).OrderBy(p => p.Y).ToArray(); var der = x.Skip(2).OrderBy(p => p.Y).ToArray();
        return new[] { izq[0], der[0], der[1], izq[1] };   // tl, tr, br, bl
    }

    static List<Point2f[]> Ordena(List<Point2f[]> cajas)
    {
        var b = cajas.OrderBy(c => c[0].Y).ThenBy(c => c[0].X).ToList();   // sorted estable
        for (int i = 0; i < b.Count - 1; i++)
            for (int j = i; j >= 0; j--)
            {
                if (Math.Abs(b[j + 1][0].Y - b[j][0].Y) < 10 && b[j + 1][0].X < b[j][0].X) (b[j], b[j + 1]) = (b[j + 1], b[j]);
                else break;
            }
        return b;
    }

}
