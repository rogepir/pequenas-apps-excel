using OpenCvSharp;

namespace Lector.Core;

/// <summary>Un trozo de texto reconocido y dónde está en la página (rectángulo envolvente).</summary>
public sealed record Caja(string Texto, double X0, double Y0, double X1, double Y1, double Confianza = 1.0)
{
    public double Alto => Y1 - Y0;
    public double CentroY => (Y0 + Y1) / 2;

    public static Caja? DesdeRenglon(Renglon r)
    {
        if (string.IsNullOrEmpty(r.Texto)) return null;
        var xs = r.Caja.Select(p => (double)p[0]); var ys = r.Caja.Select(p => (double)p[1]);
        return new Caja(r.Texto, xs.Min(), ys.Min(), xs.Max(), ys.Max(), r.Confianza);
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
    /// <summary>L2: imagen ya orientada sobre la que están medidas las cajas (a su escala original). Quien la recibe la libera.</summary>
    [System.Text.Json.Serialization.JsonIgnore] public Mat? ImagenOrientada { get; set; }

    public static List<List<Caja>> FilasVisuales(IEnumerable<Caja> cajas, double tolerancia = 0.6)
    {
        var ordenadas = cajas.OrderBy(c => c.CentroY).ToList();   // OrderBy es estable, igual que sorted()
        var filas = new List<List<Caja>>();
        foreach (var caja in ordenadas)
        {
            if (filas.Count > 0)
            {
                var actual = filas[^1];
                double referencia = actual.Average(c => c.Alto);
                if (referencia == 0) referencia = caja.Alto;
                double distancia = Math.Abs(caja.CentroY - actual[^1].CentroY);
                if (distancia <= referencia * tolerancia) { actual.Add(caja); continue; }
            }
            filas.Add(new List<Caja> { caja });
        }
        return filas.Select(f => f.OrderBy(c => c.X0).ToList()).ToList();
    }

    public static List<string> TextoDeFilas(List<List<Caja>> filas) =>
        filas.Select(f => string.Join(" ", f.Select(c => c.Texto.Trim()).Where(t => t.Length > 0))).ToList();

    public List<List<Caja>> Filas(double tolerancia = 0.6) => FilasVisuales(Cajas, tolerancia);

    /// <summary>Líneas reconstruidas por posición; sin geometría, el texto original.</summary>
    public List<string> LineasVisuales() =>
        Cajas.Count == 0 ? new List<string>(Lineas) : TextoDeFilas(Filas()).Where(t => t.Length > 0).ToList();

    public string Texto => string.Join("\n", Lineas);
}
