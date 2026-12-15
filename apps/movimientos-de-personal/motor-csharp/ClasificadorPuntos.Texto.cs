using System.Text.RegularExpressions;

namespace Lector.Core;

// L50 · clasificador por puntos, EN SOMBRA. Parte 2 de 3: el texto normalizado, las familias de palabras y el contexto de una pagina.
// Nada de este archivo escribe en la Pagina ni en ningun estado compartido: solo lee.

/// <summary>Texto de una pagina (o de su cabecera) listo para comparar: minusculas, sin tildes, sin espacios de mas.</summary>
internal sealed class TextoNormal
{
    /// <summary>Palabras separadas por un espacio; todo lo que no es letra o cifra pasa a espacio («N.A.F.» queda «n a f»).</summary>
    public string Espaciado { get; }
    /// <summary>Solo letras y cifras, sin espacios: tolera las palabras que el OCR pega («DOCUMENTONACIONAL»).</summary>
    public string Plano { get; }

    TextoNormal(string espaciado, string plano) { Espaciado = espaciado; Plano = plano; }

    public static TextoNormal De(string crudo)
    {
        var sin = Texto.SinAcentos(crudo).ToLowerInvariant();   // la tilde del OCR («CONDUCCIÓN») no debe romper la comparacion
        var espaciado = Texto.Colapsa(Regex.Replace(sin, @"[^a-z0-9]+", " "));
        return new TextoNormal(espaciado, espaciado.Replace(" ", ""));
    }

    public static TextoNormal De(IEnumerable<string> lineas) => De(string.Join(" ", lineas));
}

/// <summary>
/// Una familia de palabras o frases que apuntan a lo mismo. Cada termino cuenta UNA vez por pagina.
/// Como casa un termino (decision de L50, para que «ing» o «cuenta» no suban solos dentro de un texto largo):
///   · acaba en «*»  → prefijo de palabra («afiliaci*» casa «afiliacion» pero no «desafiliacion»).
///   · acaba en «!»  → palabra entera aunque sea larga («solicita!» no casa «solicitante»).
///   · 8 letras o mas (o varias palabras) → se busca en el texto plano: es tan distintivo que no hace falta limite y asi tolera palabras pegadas.
///   · si no → palabra entera, con limite de palabra.
/// </summary>
internal sealed class Familia
{
    const int LetrasParaSubcadena = 8;
    readonly List<(Regex? Re, string Plano)> _terminos = new();

    public Familia(params string[] terminos)
    {
        foreach (var t in terminos)
        {
            bool prefijo = t.EndsWith('*'), entera = t.EndsWith('!');
            var norm = TextoNormal.De(prefijo || entera ? t[..^1] : t);
            if (norm.Plano.Length == 0) continue;
            if (!prefijo && !entera && norm.Plano.Length >= LetrasParaSubcadena) _terminos.Add((null, norm.Plano));
            else _terminos.Add((new Regex(@"\b" + Regex.Escape(norm.Espaciado) + (prefijo ? "" : @"\b"), RegexOptions.CultureInvariant), norm.Plano));
        }
    }

    /// <summary>Cuantos terminos distintos de la familia aparecen.</summary>
    public int Cuenta(TextoNormal t) => _terminos.Count(x => x.Re == null ? t.Plano.Contains(x.Plano) : x.Re.IsMatch(t.Espaciado));

    public bool Hay(TextoNormal t) => _terminos.Any(x => x.Re == null ? t.Plano.Contains(x.Plano) : x.Re.IsMatch(t.Espaciado));

    /// <summary>Puntos de la familia: 1 el primero, +0,5 por cada otro, con un tope (3 por defecto; el diseno da 4 a los rotulos de anverso y a la Seguridad Social).</summary>
    public double Grado(TextoNormal t, double tope = 3)
    {
        int n = Cuenta(t);
        return n == 0 ? 0 : Math.Min(tope, 1 + 0.5 * (n - 1));
    }
}

/// <summary>Todo lo que se sabe de una pagina al puntuarla, calculado una sola vez.</summary>
internal sealed class ContextoPagina
{
    const double TramoCabecera = 0.30, FactorLetraGrande = 1.3, SalidaDeHoja = 1.05;
    const double AspectoMinTarjeta = 1.45, AspectoMaxTarjeta = 1.75, AspectoMaxVertical = 0.62;

    public List<string> Lineas { get; }
    public TextoNormal Todo { get; }
    public TextoNormal Cabecera { get; }
    /// <summary>Ancho/alto de la imagen que midio las cajas, o null si no se pudo saber (0) o las cajas se salen de ella: entonces no se puntua geometria.</summary>
    public double? Aspecto { get; }

    public ContextoPagina(Pagina p)
    {
        Lineas = p.Lineas;
        Todo = TextoNormal.De(p.Lineas);
        Cabecera = TextoNormal.De(TextoCabecera(p));
        Aspecto = AspectoDe(p);
    }

    public bool GeometriaUsada => Aspecto.HasValue;
    public bool EsTarjeta => Aspecto is >= AspectoMinTarjeta and <= AspectoMaxTarjeta;
    public bool EsVertical => Aspecto is < AspectoMaxVertical;

    static double? AspectoDe(Pagina p)
    {
        if (p.Ancho <= 0 || p.Alto <= 0) return null;   // 0 = «no se sabe»: no es un dato
        // Las cajas y el tamano estan en el mismo espacio (imagen reducida para el OCR). Si no lo parecen, la geometria no es de fiar.
        if (p.Cajas.Count > 0 && (p.Cajas.Max(c => c.X1) > p.Ancho * SalidaDeHoja || p.Cajas.Max(c => c.Y1) > p.Alto * SalidaDeHoja)) return null;
        return (double)p.Ancho / p.Alto;
    }

    /// <summary>
    /// Cabecera: el 30 % superior de la extension de las cajas (no de la hoja: una foto con margenes no la desplaza)
    /// o cualquier caja con letra 1,3 veces mas alta que la mediana. Sin cajas, el 30 % de las primeras lineas.
    /// </summary>
    static IEnumerable<string> TextoCabecera(Pagina p)
    {
        var cajas = p.Cajas.Where(c => c.Texto.Length > 0).ToList();
        if (cajas.Count < 3)
            return p.Lineas.Take(Math.Max(1, (int)Math.Ceiling(p.Lineas.Count * TramoCabecera)));
        double arriba = cajas.Min(c => c.Y0), abajo = cajas.Max(c => c.Y1), corte = arriba + TramoCabecera * (abajo - arriba);
        var altos = cajas.Select(c => c.Alto).Where(a => a > 0).OrderBy(a => a).ToList();
        double mediana = altos.Count == 0 ? 0 : altos[altos.Count / 2];
        return cajas.Where(c => c.CentroY <= corte || (mediana > 0 && c.Alto >= FactorLetraGrande * mediana))
                    .OrderBy(c => c.CentroY).ThenBy(c => c.X0).Select(c => c.Texto);
    }
}
