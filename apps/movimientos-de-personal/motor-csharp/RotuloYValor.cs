using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// Lo común a todo lo que se lee emparejando un rótulo con el valor que lleva justo debajo (anverso del DNI/TIE, pasaporte, tarjeta de la UE):
/// la geometría del «debajo», las dos lecturas del OCR y la fecha. Por posición y no por orden de líneas, porque por orden de líneas se pierden:
/// una fecha pegada al número de soporte o dos rótulos en la misma caja.
/// </summary>
internal static class RotuloYValor
{
    public const double DistanciaMaxima = 2.0;   // en alturas del rótulo
    public const double MismaFila = 0.6;         // dos cajas a menos de esto (en alturas) son de la misma fila
    static readonly Regex ReFecha = new(@"(\d{2})\s?[./\-]?\s?(\d{2})\s?[./\-]?\s?(\d{4})", RegexOptions.CultureInvariant);
    static readonly Regex ReFechaAlFinal = new(@"(\d{2})\s?[./\-]?\s?(\d{2})\s?[./\-]?\s?(\d{4})\D{0,2}$", RegexOptions.CultureInvariant);

    /// <summary>La fecha de una caja que lleva UNA sola: con dos («EMISIÓN VALIDEZ» leídas juntas) no se sabe cuál es.</summary>
    public static string? Fecha(string t)
    {
        if (Mejoras.L63b_AnversoEstricto && ReFecha.Matches(t).Count != 1) return null;
        var m = ReFechaAlFinal.Match(t.Trim());
        if (!m.Success) return null;
        int d = int.Parse(m.Groups[1].Value), mes = int.Parse(m.Groups[2].Value), a = int.Parse(m.Groups[3].Value);
        bool valida = mes is >= 1 and <= 12 && (a is >= 1900 and <= 2100 && d >= 1 && d <= DateTime.DaysInMonth(a, mes) || a == 9999 && d is >= 1 and <= 31);
        return valida ? $"{d:00}/{mes:00}/{a:0000}" : null;
    }

    public static bool EstaDebajo(Caja rotulo, Caja c) =>
        !ReferenceEquals(rotulo, c) && c.CentroY > rotulo.CentroY + rotulo.Alto * 0.3 && c.Y0 - rotulo.Y1 < rotulo.Alto * DistanciaMaxima
        && Math.Min(rotulo.X1, c.X1) > Math.Max(rotulo.X0, c.X0);

    /// <summary>Lo que dice una caja con cada uno de los dos reconocedores (el segundo puede no existir).</summary>
    public static (string? uno, string? otro) LecturasDe(Caja c, Func<string, string?> lee) => (lee(c.Texto), c.TextoOtro == null ? null : lee(c.TextoOtro));

    /// <summary>
    /// El valor que hay justo debajo del rótulo. Si los dos reconocedores leen valores distintos, o si en esa misma fila hay dos valores
    /// distintos (un rótulo que abarca dos columnas), no se da ninguno.
    /// <paramref name="otroRotulo"/>: si se da, el valor tiene que venir antes del siguiente rótulo de la columna (un rótulo sin valor no se
    /// lleva el del renglón de más abajo). <paramref name="clave"/>: cómo se comparan las dos lecturas («MUÑOZ ARCOS» y «MUÑOZARCOS» son lo mismo).
    /// </summary>
    public static string? Valor(Pagina pag, Func<Caja, bool> esRotulo, Func<string, string?> lee, Func<Caja, bool>? otroRotulo = null, Func<string, string>? clave = null)
    {
        clave ??= v => v;
        foreach (var rotulo in pag.Cajas.Where(esRotulo).OrderBy(c => c.CentroY))
        {
            var debajo = pag.Cajas.Where(c => EstaDebajo(rotulo, c)).OrderBy(c => c.CentroY).ToList();
            if (otroRotulo != null) debajo = debajo.TakeWhile(c => !otroRotulo(c)).ToList();
            var primera = debajo.FirstOrDefault(c => LecturasDe(c, lee) != (null, null));
            if (primera == null) continue;
            var valores = new Dictionary<string, string>();
            foreach (var c in debajo.Where(c => !Mejoras.L63b_AnversoEstricto ? c == primera : c.CentroY - primera.CentroY < primera.Alto * MismaFila))
            {
                var (uno, otro) = LecturasDe(c, lee);
                if (uno != null && otro != null && clave(uno) != clave(otro)) return null;
                if ((uno ?? otro) is { } v) valores.TryAdd(clave(v), v);
            }
            return valores.Count == 1 ? valores.Values.First() : null;
        }
        return null;
    }

    public static string? Valor(Pagina pag, Func<string, bool> esRotulo, Func<string, string?> lee) =>
        Valor(pag, c => esRotulo(Texto.Plano(c.Texto)), lee);

    /// <summary>
    /// El valor que va a la DERECHA del rótulo, en su misma fila («Apellidos:  PRUEBA»): el de la caja más cercana que se lea. Con los dos reconocedores
    /// discrepando (según <paramref name="clave"/>), ninguno; con <paramref name="exigeAmbas"/>, tampoco si solo una de las dos lecturas da valor. <paramref name="otroRotulo"/>: la caja que es otro rótulo corta la búsqueda.
    /// </summary>
    public static string? ValorADerecha(Pagina pag, Func<Caja, bool> esRotulo, Func<string, string?> lee, Func<Caja, bool>? otroRotulo = null, Func<string, string>? clave = null, bool exigeAmbas = false)
    {
        clave ??= v => v;
        foreach (var rotulo in pag.Cajas.Where(esRotulo).OrderBy(c => c.CentroY))
        {
            var fila = pag.Cajas.Where(c => !ReferenceEquals(c, rotulo) && c.X0 >= rotulo.X1 - (rotulo.X1 - rotulo.X0) * 0.1
                                            && Math.Abs(c.CentroY - rotulo.CentroY) <= rotulo.Alto * MismaFila).OrderBy(c => c.X0).ToList();
            if (otroRotulo != null) fila = fila.TakeWhile(c => !otroRotulo(c)).ToList();
            var primera = fila.FirstOrDefault(c => LecturasDe(c, lee) != (null, null));
            if (primera == null) continue;
            var (uno, otro) = LecturasDe(primera, lee);
            if (uno != null && otro != null && clave(uno) != clave(otro)) return null;
            if (exigeAmbas && primera.TieneSegundaLectura && (uno == null) != (otro == null)) return null;   // una lectura sí y la otra no: no se fía
            return uno ?? otro;
        }
        return null;
    }
}
