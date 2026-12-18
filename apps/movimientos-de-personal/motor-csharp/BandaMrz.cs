namespace Lector.Core;

/// <summary>Cómo está colocada la banda MRZ en la foto (L91b).</summary>
public static class BandaMrz
{
    /// <summary>Cuánto, en anchos de línea, puede empezar más a la derecha la tercera línea antes de decir que le falta el principio (el ruido del detector es de un par de puntos).</summary>
    const double DesplazamientoMinimo = 0.05;

    /// <summary>
    /// Las líneas de una banda empiezan todas en el mismo sitio: la 1 con «IDESP», la 2 con la fecha, la 3 con el primer apellido (nunca con «&lt;»). Si la 3 empieza
    /// claramente más a la derecha que la 1 y la 2, algo le tapa el principio y «MUESTRA&lt;&lt;ANA» es en realidad «EJEMPLO&lt;MUESTRA&lt;&lt;ANA». Que sea más corta, sin más,
    /// no cuenta: el OCR pierde los «&lt;» del final y la línea queda corta aunque esté entera. Sin cajas con su posición no se puede saber: false.
    /// </summary>
    public static bool TerceraLineaTapada(Pagina pagina)
    {
        var cajas = pagina.Cajas.Where(c => Mrz.ParecidaAMrz(c.Texto)).OrderBy(c => c.CentroY).ToList();
        if (cajas.Count < 3) return false;
        var (l1, l2, l3) = (cajas[^3], cajas[^2], cajas[^1]);
        double ancho = Math.Max(l1.X1 - l1.X0, l2.X1 - l2.X0);
        return ancho > 0 && l3.X0 - Math.Min(l1.X0, l2.X0) > ancho * DesplazamientoMinimo;
    }
}
