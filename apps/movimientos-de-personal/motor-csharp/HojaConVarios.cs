using OpenCvSharp;

namespace Lector.Core;

/// <summary>
/// L111: en una oficina lo normal es escanear las dos caras del DNI/NIE en la misma hoja, o una tarjeta pequeña en medio de un A4. Leída como un solo papel,
/// la hoja se clasifica «dni_reverso», se pierde el anverso y se mezclan rótulos y valores de una cara con los de la otra. Aquí se decide SI hay que partirla
/// y por dónde (las zonas); recortar y leer cada trozo es cosa de <see cref="RecorteDeHoja"/>.
/// Se parte solo con prueba: o hay varias fotos sólidas separadas por papel en blanco (imagen), o los renglones se separan por un hueco grande Y a los dos lados
/// hay caras distintas de documentos de identidad (anverso y reverso, dos reversos, dos anversos). Un padrón, una nómina o un certificado no se parten:
/// se perdería la relación entre rótulos y valores.
/// </summary>
public static class HojaConVarios
{
    /// <summary>Zona de la hoja, en píxeles de la imagen (orientada y reducida) en la que están medidas las cajas de la hoja, sin enderezar.</summary>
    public sealed record Zona(double X, double Y, double An, double Al)
    {
        public double X1 => X + An;
        public double Y1 => Y + Al;
        public double Area => An * Al;
    }

    // ---- umbrales (todos relativos a la hoja o a la altura del texto: nada depende de una foto concreta)
    const int LetrasMinimasDeUnaZona = 12;          // con menos texto no es un documento
    const double TextoCubiertoMinimo = 0.85;        // las fotos sólidas tienen que contener casi todo el texto de la hoja
    const double TarjetaSueltaMaximo = 0.55;        // una sola foto que ocupa más de esto de la hoja ya es «la hoja»
    const double ContenidoSueltoMaximo = 0.40;      // lo mismo para el texto de una hoja sin fotos sólidas
    const double AnchoMaximoDeTarjeta = 0.68;       // un bloque de texto más ancho que esto de la hoja es un papel, no una tarjeta
    const double HuecoVertical = 2.5, HuecoHorizontal = 3.0;   // alturas de letra que separan dos bloques candidatos
    const int MaximoDeZonas = 4, MaximoDeCortes = 6;
    const double MargenDeLaFoto = 0.02, MargenDelTexto = 1.5;  // de la hoja / de la altura de letra

    // ------------------------------------------------------------------ decisión
    /// <summary>
    /// Las zonas en que partir (o recortar) la hoja ya leída; null si se queda entera.
    /// <paramref name="imagen"/> es la imagen orientada a escala completa (la de las cajas), para buscar fotos sólidas; null = solo por el texto.
    /// </summary>
    public static List<Zona>? Propone(Pagina pag, Mat? imagen)
    {
        if (!Mejoras.L111_HojaConVarios || pag.Ancho <= 0 || pag.Alto <= 0 || pag.Cajas.Count < 4) return null;
        if (pag.Tipo is Clasificador.Nomina or Clasificador.Empadronamiento or Clasificador.SeguridadSocial) return null;   // estos papeles ni se parten ni se recortan
        bool estricta = EsDocumentoDeIdentidad(pag);   // sin esto, solo se parte lo que sean fotos sólidas con documentos de identidad dentro
        if (!estricta && imagen == null) return null;
        bool hojaBlanca = true;   // sin imagen (pruebas) se da por buena

        int total = pag.Cajas.Sum(c => Letras(c.Texto));
        var bloques = new List<(Zona zona, List<Caja> cajas)>();
        if (imagen != null)
        {
            var (solidas, blanca) = BuscaFotos(imagen, pag.Ancho);
            hojaBlanca = blanca;
            var fotos = AsignaLasCajas(pag, solidas);
            var validas = fotos.Where(f => f.cajas.Sum(c => Letras(c.Texto)) >= LetrasMinimasDeUnaZona).ToList();
            if (validas.Count > 0 && validas.Any(f => HayIdentidad(f.cajas)) && validas.Count <= MaximoDeZonas && validas.Sum(f => f.cajas.Sum(c => Letras(c.Texto))) >= TextoCubiertoMinimo * total)
                bloques = validas.Select(f => (Alarga(pag, f.zona, MargenDeLaFoto * pag.Ancho), f.cajas)).ToList();
        }
        bool deFotos = bloques.Count > 0;
        if (!deFotos && !estricta) return null;
        if (!deFotos) bloques.Add((new Zona(0, 0, pag.Ancho, pag.Alto), pag.Cajas));

        var finales = new List<(Zona zona, List<Caja> cajas)>();
        foreach (var b in bloques)
            finales.AddRange(Mejoras.L112_PartePorHuecos && (estricta || deFotos) ? PartePorHuecos(pag, b) : new() { b });
        if (finales.Count > MaximoDeZonas || SeSolapan(finales.Select(f => f.zona).ToList())) return null;
        if (finales.Count >= 2) return finales.Select(f => f.zona).ToList();

        // una sola tarjeta suelta en una hoja grande: recortar a lo que ocupa
        if (!Mejoras.L113_RecortaTarjetaSuelta || finales.Count == 0) return null;
        var unica = finales[0];
        if (!deFotos && !hojaBlanca) return null;   // sin papel en blanco alrededor no hay «tarjeta en medio de una hoja»: la foto ya es la hoja
        var zona = deFotos && unica.zona.Area < pag.Ancho * pag.Alto ? unica.zona : AlrededorDelTexto(pag, unica.cajas);
        double maximo = deFotos ? TarjetaSueltaMaximo : ContenidoSueltoMaximo;
        return zona.Area <= maximo * pag.Ancho * pag.Alto ? new List<Zona> { zona } : null;
    }

    // ------------------------------------------------------------------ ¿es un documento de identidad?
    /// <summary>La hoja ya está clasificada como DNI/NIE (con banda MRZ también: el clasificador la da por reverso), permiso o resguardo.</summary>
    public static bool EsDocumentoDeIdentidad(Pagina pag) =>
        pag.Tipo is Clasificador.DniAnverso or Clasificador.DniReverso or Clasificador.PermisoConduccion or Clasificador.ResolucionExtranjeria;

    static readonly string[] RotulosDeIdentidad = { "APELLIDOS", "SURNAME", "DOMICILIO", "DOCUMENTONACIONAL", "IDENTIDAD", "IDENTITY", "RESIDENCIA", "PASAPORTE", "PASSPORT", "NACIONALIDAD" };

    /// <summary>Estas cajas llevan una banda MRZ o rótulos de documento de identidad. La hoja entera puede salir mal clasificada (un certificado de registro con «cuenta» y «certifica» sale «banco»): se mira lo de cada foto.</summary>
    static bool HayIdentidad(List<Caja> cajas) =>
        cajas.Count(c => Mrz.ParecidaAMrz(c.Texto)) >= 2 || cajas.Any(c => { var p = Texto.Plano(c.Texto); return RotulosDeIdentidad.Any(p.Contains); });

    // ------------------------------------------------------------------ fotos sólidas en la imagen
    /// <summary>
    /// Rectángulos (en unidades de la imagen reducida de ancho <paramref name="anchoReducido"/>) de las fotos de tarjetas: manchas que no son papel en blanco y
    /// están casi llenas. Un papel con texto tiene mucho blanco entre renglones y no cuenta.
    /// </summary>
    public static List<Zona> FotosSolidas(Mat img, int anchoReducido) => BuscaFotos(img, anchoReducido).fotos;

    /// <summary>Las fotos sólidas y si la hoja tiene fondo de papel en blanco (si no, la imagen entera es una foto).</summary>
    static (List<Zona> fotos, bool papelBlanco) BuscaFotos(Mat img, int anchoReducido)
    {
        var res = new List<Zona>();
        double s = Math.Min(1.0, 480.0 / img.Cols), a = (double)anchoReducido / img.Cols;
        using var pequena = new Mat(); using var gris = new Mat();
        Cv2.Resize(img, pequena, new Size(Math.Max(8, (int)(img.Cols * s)), Math.Max(8, (int)(img.Rows * s))), 0, 0, InterpolationFlags.Area);
        Cv2.CvtColor(pequena, gris, ColorConversionCodes.BGR2GRAY);
        int fondo = Percentil90(gris);
        if (fondo < 200) return (res, false);   // la foto ocupa toda la hoja: no hay papel en blanco que separe nada
        using var mancha = new Mat(); using var cerrada = new Mat();
        Cv2.Threshold(gris, mancha, Math.Min(fondo - 12, 243), 255, ThresholdTypes.BinaryInv);
        int k = Math.Max(3, (int)(gris.Cols * 0.01));
        using var nucleo = Cv2.GetStructuringElement(MorphShapes.Ellipse, new Size(k, k));
        Cv2.MorphologyEx(mancha, cerrada, MorphTypes.Close, nucleo);
        Cv2.FindContours(cerrada, out var contornos, out _, RetrievalModes.External, ContourApproximationModes.ApproxSimple);
        double hoja = (double)gris.Cols * gris.Rows;
        foreach (var c in contornos)
        {
            var r = Cv2.BoundingRect(c);
            if (r.Width < gris.Cols * 0.12 || r.Height < gris.Rows * 0.06 || r.Width * (double)r.Height < hoja * 0.03) continue;
            using var dentro = new Mat(mancha, r);
            if (Cv2.CountNonZero(dentro) < 0.55 * r.Width * r.Height) continue;   // casi llena = foto; con huecos = texto
            double f = a / s;   // de la imagen pequeña a la reducida del OCR
            res.Add(new Zona(r.X * f, r.Y * f, r.Width * f, r.Height * f));
        }
        return (res.OrderBy(z => z.Y).ThenBy(z => z.X).ToList(), true);
    }

    static int Percentil90(Mat gris)
    {
        gris.GetArray(out byte[] datos);
        var h = new int[256];
        foreach (var b in datos) h[b]++;
        long hasta = 0, objetivo = (long)(datos.Length * 0.9);
        for (int i = 0; i < 256; i++) { hasta += h[i]; if (hasta >= objetivo) return i; }
        return 255;
    }

    static List<(Zona zona, List<Caja> cajas)> AsignaLasCajas(Pagina pag, List<Zona> fotos)
    {
        var res = new List<(Zona, List<Caja>)>();
        double margen = MargenDeLaFoto * pag.Ancho;
        foreach (var f in fotos)
        {
            var dentro = pag.Cajas.Where(c => { var (x, y) = CentroEnLaImagen(pag, c); return x >= f.X - margen && x <= f.X1 + margen && y >= f.Y - margen && y <= f.Y1 + margen; }).ToList();
            res.Add((f, dentro));
        }
        return res;
    }

    // ------------------------------------------------------------------ partir por los huecos del texto
    sealed record Rasgos(bool Apellidos, int Reverso, bool Banda, bool Pasaporte, bool NoEsIdentidad);

    // un bit por rótulo del reverso: dos bloques que repiten el mismo no son de la misma tarjeta
    static readonly (string clave, int bit)[] RotulosDelReverso =
        { ("DOMICILI", 1), ("LUGARDENAC", 2), ("LLOCDENAIX", 2), ("HIJOADE", 4), ("FILLADE", 4), ("EQUIPO", 8) };

    static Rasgos Mira(List<Caja> cajas)
    {
        bool apellidos = false, pasaporte = false; int reverso = 0, bandas = 0;
        foreach (var c in cajas)
        {
            var p = Texto.Plano(c.Texto);
            if (p.Contains("APELLIDOS") || p.Contains("SURNAME") || p.Contains("COGNOMS")) apellidos = true;
            foreach (var (clave, bit) in RotulosDelReverso) if (p.Contains(clave)) reverso |= bit;
            if (Mrz.ParecidaAMrz(c.Texto)) { bandas++; if (Texto.Plano(c.Texto).Length >= 40) pasaporte = true; }
        }
        var tipo = Clasificador.Clasifica(Pagina.TextoDeFilas(Pagina.FilasVisuales(cajas)));
        bool otro = tipo is Clasificador.Nomina or Clasificador.CertificadoBancario or Clasificador.SeguridadSocial or Clasificador.Empadronamiento;
        return new Rasgos(apellidos, reverso, bandas >= 2, pasaporte, otro);
    }

    /// <summary>Prueba de que dos bloques de texto son documentos distintos: no basta con que haya un hueco entre ellos.</summary>
    public static bool SonDocumentosDistintos(Pagina pag, List<Caja> a, List<Caja> b)
    {
        if (a.Sum(c => Letras(c.Texto)) < LetrasMinimasDeUnaZona || b.Sum(c => Letras(c.Texto)) < LetrasMinimasDeUnaZona) return false;
        if (Ancho(a) > AnchoMaximoDeTarjeta * pag.Ancho || Ancho(b) > AnchoMaximoDeTarjeta * pag.Ancho) return false;   // es un papel
        var x = Mira(a); var y = Mira(b);
        if (x.Pasaporte || y.Pasaporte) return false;   // en la hoja de datos del pasaporte rótulos y banda van juntos
        bool caraA = x.Apellidos, caraB = y.Apellidos, dorsoA = x.Reverso != 0 || x.Banda, dorsoB = y.Reverso != 0 || y.Banda;
        if (caraA && caraB) return true;                                  // dos anversos
        if (x.Banda && y.Banda) return true;                               // dos bandas MRZ
        if ((x.Reverso & y.Reverso) != 0) return true;                     // el mismo rótulo del reverso a los dos lados
        if (caraA && !dorsoA && dorsoB && !caraB) return true;             // anverso y reverso
        if (caraB && !dorsoB && dorsoA && !caraA) return true;
        bool idA = caraA || dorsoA, idB = caraB || dorsoB;
        return (idA && !idB && y.NoEsIdentidad) || (idB && !idA && x.NoEsIdentidad);   // un documento de identidad junto a un papel de otra cosa
    }

    static List<(Zona zona, List<Caja> cajas)> PartePorHuecos(Pagina pag, (Zona zona, List<Caja> cajas) bloque)
    {
        var trozos = Divide(pag, bloque.cajas, 0);
        if (trozos.Count == 1) return new() { bloque };
        return trozos.Select(t => (AlrededorDelTexto(pag, t, bloque.zona), t)).ToList();
    }

    static List<List<Caja>> Divide(Pagina pag, List<Caja> cajas, int profundidad)
    {
        var entero = new List<List<Caja>> { cajas };
        if (profundidad >= 3 || cajas.Count < 6) return entero;
        double h = Mediana(cajas.Select(c => Math.Min(c.Alto, c.X1 - c.X0)).Where(v => v > 0));
        if (h <= 0) return entero;
        foreach (var (vertical, corte) in Cortes(cajas, h).Take(MaximoDeCortes))
        {
            var izq = new List<Caja>(); var der = new List<Caja>();
            foreach (var c in cajas) (((vertical ? (c.Y0 + c.Y1) / 2 : (c.X0 + c.X1) / 2) < corte) ? izq : der).Add(c);
            if (!SonDocumentosDistintos(pag, izq, der)) continue;
            return Divide(pag, izq, profundidad + 1).Concat(Divide(pag, der, profundidad + 1)).ToList();
        }
        return entero;
    }

    /// <summary>Los huecos candidatos, del mayor al menor: (¿entre filas?, posición del corte).</summary>
    static IEnumerable<(bool vertical, double corte)> Cortes(List<Caja> cajas, double h)
    {
        var res = new List<(bool, double, double)>();
        foreach (bool vertical in new[] { true, false })
        {
            var tramos = cajas.Select(c => vertical ? (c.Y0, c.Y1) : (c.X0, c.X1)).OrderBy(t => t.Item1).ToList();
            double fin = tramos[0].Item2, minimo = (vertical ? HuecoVertical : HuecoHorizontal) * h;
            foreach (var (ini, f) in tramos.Skip(1))
            {
                if (ini - fin >= minimo) res.Add((vertical, (ini + fin) / 2, (ini - fin) / h));
                fin = Math.Max(fin, f);
            }
        }
        return res.OrderByDescending(r => r.Item3).Select(r => (r.Item1, r.Item2));
    }

    // ------------------------------------------------------------------ geometría
    static int Letras(string t) => t.Count(char.IsLetterOrDigit);

    static double Ancho(List<Caja> cajas) => cajas.Count == 0 ? 0 : cajas.Max(c => c.X1) - cajas.Min(c => c.X0);

    static double Mediana(IEnumerable<double> v)
    {
        var l = v.OrderBy(x => x).ToList();
        return l.Count == 0 ? 0 : l.Count % 2 == 1 ? l[l.Count / 2] : (l[l.Count / 2 - 1] + l[l.Count / 2]) / 2;
    }

    /// <summary>Las cajas están en el marco enderezado (L68); la imagen, no. Pasa un punto del marco de las cajas al de la imagen.</summary>
    public static (double x, double y) EnLaImagen(Pagina p, double x, double y)
    {
        if (p.Inclinacion == 0) return (x, y);
        double cos = Math.Cos(p.Inclinacion), sen = Math.Sin(p.Inclinacion), cx = p.Ancho / 2.0, cy = p.Alto / 2.0;
        return (cos * (x - cx) - sen * (y - cy) + cx, sen * (x - cx) + cos * (y - cy) + cy);
    }

    static (double x, double y) CentroEnLaImagen(Pagina p, Caja c) => EnLaImagen(p, (c.X0 + c.X1) / 2, (c.Y0 + c.Y1) / 2);

    /// <summary>El rectángulo de la imagen que envuelve estas cajas más un margen, sin salirse de <paramref name="limite"/> (o de la hoja).</summary>
    static Zona AlrededorDelTexto(Pagina pag, List<Caja> cajas, Zona? limite = null)
    {
        var esquinas = cajas.SelectMany(c => new[] { EnLaImagen(pag, c.X0, c.Y0), EnLaImagen(pag, c.X1, c.Y0), EnLaImagen(pag, c.X0, c.Y1), EnLaImagen(pag, c.X1, c.Y1) }).ToList();
        double margen = MargenDelTexto * Mediana(cajas.Select(c => Math.Min(c.Alto, c.X1 - c.X0)).Where(v => v > 0));
        double x0 = esquinas.Min(p => p.x) - margen, y0 = esquinas.Min(p => p.y) - margen, x1 = esquinas.Max(p => p.x) + margen, y1 = esquinas.Max(p => p.y) + margen;
        var l = limite ?? new Zona(0, 0, pag.Ancho, pag.Alto);
        x0 = Math.Max(x0, Math.Max(0, l.X)); y0 = Math.Max(y0, Math.Max(0, l.Y)); x1 = Math.Min(x1, Math.Min(pag.Ancho, l.X1)); y1 = Math.Min(y1, Math.Min(pag.Alto, l.Y1));
        return new Zona(x0, y0, Math.Max(1, x1 - x0), Math.Max(1, y1 - y0));
    }

    static Zona Alarga(Pagina pag, Zona z, double margen)
    {
        double x0 = Math.Max(0, z.X - margen), y0 = Math.Max(0, z.Y - margen), x1 = Math.Min(pag.Ancho, z.X1 + margen), y1 = Math.Min(pag.Alto, z.Y1 + margen);
        return new Zona(x0, y0, x1 - x0, y1 - y0);
    }

    static bool SeSolapan(List<Zona> zonas)
    {
        for (int i = 0; i < zonas.Count; i++)
            for (int j = i + 1; j < zonas.Count; j++)
            {
                double ax = Math.Min(zonas[i].X1, zonas[j].X1) - Math.Max(zonas[i].X, zonas[j].X), ay = Math.Min(zonas[i].Y1, zonas[j].Y1) - Math.Max(zonas[i].Y, zonas[j].Y);
                if (ax > 0 && ay > 0 && ax * ay > 0.25 * Math.Min(zonas[i].Area, zonas[j].Area)) return true;   // dos zonas encima una de otra: algo no cuadra
            }
        return false;
    }
}
