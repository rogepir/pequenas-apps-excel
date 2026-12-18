using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L80: «Z1111111D» leído «21111111D» pasa la letra de control, porque en un NIE la Z cuenta como 2. El control no distingue un DNI que empieza por 2
/// de un NIE con la Z mal leída: lo distingue la nacionalidad. Quien consta como español en firme se queda con su DNI. Un extranjero en firme no tiene
/// DNI: es un NIE. Si no se sabe, el número no se toca y va a revisar. (La X y el 0, la Y y el 1 no se confunden: esos no se miran.)
/// </summary>
public static class DniONie
{
    public enum Duda { Ninguna, EraUnNie, Revisar, InicialDudosa }

    /// <param name="Numero">El DNI/NIE que hay que poner.</param>
    /// <param name="Verde">Si puede quedar en verde.</param>
    public sealed record Decision(string Numero, bool Verde, Duda Duda);

    static readonly Regex ReDniQueEmpiezaPor2 = new(@"^2\d{7}[A-Z]\z", RegexOptions.CultureInvariant);

    public static Decision Decide(string numero, string? nacionalidad, bool nacionalidadSegura, IEnumerable<string> lecturas)
    {
        if (!ReDniQueEmpiezaPor2.IsMatch(numero))
        {
            bool dudosa = InicialContradice(numero, nacionalidad, nacionalidadSegura);
            return new(numero, !dudosa, dudosa ? Duda.InicialDudosa : Duda.Ninguna);
        }
        if (string.IsNullOrEmpty(nacionalidad) || !nacionalidadSegura) return new(numero, false, Duda.Revisar);
        if (nacionalidad == "ESP") return new(numero, true, Duda.Ninguna);
        var nie = "Z" + numero[1..];
        return new(nie, lecturas.Any(l => Compacta(l).Contains(nie, StringComparison.Ordinal)), Duda.EraUnNie);   // en verde, si otra lectura vio la Z
    }

    /// <summary>
    /// L96: la inicial de un NIE (X, Y, Z) vale lo mismo que 0, 1 y 2 en la letra de control, así que el control tampoco ve ese cambio. Un español en firme con un NIE (un 2 leído Z,
    /// o un NIE de antes de nacionalizarse) o un extranjero en firme con un «DNI» que empieza por 0 o 1 (una Y leída 1) no cuadran: a revisar, sin tocar el número.
    /// </summary>
    static bool InicialContradice(string numero, string? nacionalidad, bool segura)
    {
        if (!Mejoras.L96_InicialConfundible || !segura || string.IsNullOrEmpty(nacionalidad)) return false;
        if (nacionalidad == "ESP") return Regex.IsMatch(numero, @"^[XYZ]\d{7}[A-Z]$");
        return Regex.IsMatch(numero, @"^[01]\d{7}[A-Z]$");
    }

    static string Compacta(string linea) => Regex.Replace(Texto.Mayus(linea), @"[\s\-.]", "");
}
