using OpenCvSharp;

namespace Lector.Core;

/// <summary>Un trozo de texto reconocido y dónde está en la página (rectángulo envolvente).</summary>
public sealed record Caja(string Texto, double X0, double Y0, double X1, double Y1, double Confianza = 1.0,
                          string? TextoOtro = null, double ConfianzaOtro = 0, float[]? ConfCaracteres = null)
{
    /// <summary>Las cuatro esquinas del renglón (arriba-izquierda y en el sentido del reloj): hacen falta para saber si está torcido.</summary>
    [System.Text.Json.Serialization.JsonIgnore] public float[][]? Esquinas { get; init; }
    /// <summary>L90: el renglón estaba boca abajo en la imagen.</summary>
    [System.Text.Json.Serialization.JsonIgnore] public bool BocaAbajo { get; init; }
    public double Alto => Y1 - Y0;
    public double CentroY => (Y0 + Y1) / 2;

    /// <summary>Confianza mínima de la otra lectura para fiarse de ella.</summary>
    public const double ConfianzaMinimaOtra = 0.5;
    /// <summary>L62: el otro reconocedor leyó este renglón de verdad y con confianza suficiente. Sin esto, «las dos lecturas coinciden» no prueba nada.</summary>
    [System.Text.Json.Serialization.JsonIgnore]
    public bool TieneSegundaLectura => !string.IsNullOrWhiteSpace(TextoOtro) && ConfianzaOtro >= ConfianzaMinimaOtra;

    public static Caja? DesdeRenglon(Renglon r)
    {
        if (string.IsNullOrEmpty(r.Texto)) return null;
        var xs = r.Caja.Select(p => (double)p[0]); var ys = r.Caja.Select(p => (double)p[1]);
        return new Caja(r.Texto, xs.Min(), ys.Min(), xs.Max(), ys.Max(), r.Confianza, r.TextoOtro, r.ConfianzaOtro, r.ConfCaracteres) { Esquinas = r.Caja, BocaAbajo = r.BocaAbajo };
    }
}

/// <summary>Una página ya leída: texto y geometría (port de pagina.py).</summary>
public sealed class Pagina
{
    public List<Caja> Cajas { get; set; } = new();
    public List<string> Lineas { get; set; } = new();
    public string Tipo { get; set; } = "desconocido";
    public string Origen { get; set; } = "";
    /// <summary>Tamaño en píxeles de la imagen sobre la que están medidas las <see cref="Cajas"/> (la ya orientada y reducida para el OCR,
    /// no la original: si se giró 90° ancho y alto van intercambiados). Lo pide el clasificador para situar cajas y distinguir tarjeta de folio. 0 = no se sabe.</summary>
    public int Ancho { get; set; }
    public int Alto { get; set; }
    /// <summary>L68: radianes que se han girado las <see cref="Cajas"/> para dejarlas rectas (0 = la foto ya lo estaba). La imagen sigue torcida.</summary>
    public double Inclinacion { get; set; }
    /// <summary>L2: imagen ya orientada sobre la que están medidas las cajas (a su escala original). Quien la recibe la libera.</summary>
    [System.Text.Json.Serialization.JsonIgnore] public Mat? ImagenOrientada { get; set; }
    /// <summary>Grados (antihorario) que se giró la imagen para orientarla antes de medir las cajas: 0, 90, 180 o 270.</summary>
    public int Giro { get; set; }

    // ---- L111: un trozo recortado de una hoja con varios documentos. Sus cajas están medidas sobre el TROZO (a la escala en que lo leyó el OCR); para
    // pintarlas sobre la hoja entera: xHoja = RecorteX + x * EscalaDelRecorte, yHoja = RecorteY + y * EscalaDelRecorte, en el marco de la hoja
    // (HojaAncho x HojaAlto, la hoja orientada y reducida para el OCR). Vale si Giro == 0; con Giro distinto, el trozo hay que girarlo antes. HojaAncho = 0: no es un trozo.
    public double RecorteX { get; set; }
    public double RecorteY { get; set; }
    public double EscalaDelRecorte { get; set; } = 1;
    public int HojaAncho { get; set; }
    public int HojaAlto { get; set; }

    public static List<List<Caja>> FilasVisuales(IEnumerable<Caja> cajas, double tolerancia = 0.6)
    {
        // L61: el número de soporte va impreso EN VERTICAL al lado de la dirección. Su caja es tan alta que juntaba en una
        // sola fila tres o cuatro renglones distintos, y la dirección se perdía entera. Las cajas verticales van aparte, al final.
        var todas = cajas.ToList();
        bool aparte = Mejoras.L61_VerticalesAparte;
        var verticales = aparte ? todas.Where(EsVertical).ToList() : new List<Caja>();
        var ordenadas = (aparte ? todas.Where(c => !EsVertical(c)) : todas).OrderBy(c => c.CentroY).ToList();   // OrderBy es estable, igual que sorted()
        var filas = new List<List<Caja>>();
        foreach (var caja in ordenadas)
        {
            if (filas.Count > 0)
            {
                var actual = filas[^1];
                double referencia = actual.Average(c => c.Alto);
                if (referencia == 0) referencia = caja.Alto;
                double distancia = Math.Abs(caja.CentroY - actual[^1].CentroY);
                // L82: dos renglones que se pisan en horizontal no son el mismo renglón, aunque sus cajas (infladas por el detector) se toquen en vertical.
                if (distancia <= referencia * tolerancia && !(Mejoras.L82_RenglonesQueSePisan && SePisanEnHorizontal(actual, caja))) { actual.Add(caja); continue; }
            }
            filas.Add(new List<Caja> { caja });
        }
        filas.AddRange(verticales.OrderBy(c => c.CentroY).Select(c => new List<Caja> { c }));
        return filas.Select(f => f.OrderBy(c => c.X0).ToList()).ToList();
    }

    /// <summary>Parte del ancho de la caja más estrecha que tiene que estar tapada para decir que las dos cajas están una encima de la otra.</summary>
    const double SolapeHorizontalMinimo = 0.5;

    /// <summary>L82: la caja nueva cae casi encima (en horizontal) de alguna de la fila: en una misma línea de texto las cajas van una detrás de otra, no una sobre otra.</summary>
    static bool SePisanEnHorizontal(List<Caja> fila, Caja nueva)
    {
        foreach (var c in fila)
        {
            double comun = Math.Min(c.X1, nueva.X1) - Math.Max(c.X0, nueva.X0);
            double estrecha = Math.Min(c.X1 - c.X0, nueva.X1 - nueva.X0);
            if (estrecha > 0 && comun >= estrecha * SolapeHorizontalMinimo) return true;
        }
        return false;
    }

    const int LetrasVertical = 3; const double AspectoVertical = 1.5;
    /// <summary>Un texto de tres letras o más que es bastante más alto que ancho está escrito en vertical.</summary>
    static bool EsVertical(Caja c) => c.Texto.Trim().Length >= LetrasVertical && c.Alto > (c.X1 - c.X0) * AspectoVertical;

    public static List<string> TextoDeFilas(List<List<Caja>> filas) =>
        filas.Select(f => string.Join(" ", f.Select(c => c.Texto.Trim()).Where(t => t.Length > 0))).ToList();

    public List<List<Caja>> Filas(double tolerancia = 0.6) => FilasVisuales(Cajas, tolerancia);

    /// <summary>Líneas reconstruidas por posición; sin geometría, el texto original.</summary>
    public List<string> LineasVisuales() =>
        Cajas.Count == 0 ? new List<string>(Lineas) : TextoDeFilas(Filas()).Where(t => t.Length > 0).ToList();

    /// <summary>L62: la misma página tal como la leyó el otro reconocedor (donde lo hay). Sirve para contrastar un dato, nunca para rellenarlo a ciegas.</summary>
    public Pagina Alternativa()
    {
        // Se intercambian las dos lecturas. ConfCaracteres era de la lectura que se aparta: se quita, para que no se lea desalineada del texto nuevo.
        var cajas = Cajas.Select(c => !c.TieneSegundaLectura ? c
            : c with { Texto = c.TextoOtro!, Confianza = c.ConfianzaOtro, TextoOtro = c.Texto, ConfianzaOtro = c.Confianza, ConfCaracteres = null }).ToList();
        return new Pagina { Cajas = cajas, Lineas = cajas.Select(c => c.Texto).ToList(), Tipo = Tipo, Origen = Origen, Ancho = Ancho, Alto = Alto };
    }

    public string Texto => string.Join("\n", Lineas);
}
