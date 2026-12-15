using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Número de afiliación a la Seguridad Social y su dígito de control (port de nuss.py).</summary>
public static class Nuss
{
    public static int? DigitoControl(string diez) =>
        Regex.IsMatch(diez, @"^\d{10}$") ? (int)(long.Parse(diez) % 97) : null;

    static string SoloDigitos(string s) => Regex.Replace(s, @"\D", "");

    public static bool EsValido(string? numero)
    {
        if (string.IsNullOrEmpty(numero)) return false;
        var l = SoloDigitos(numero);
        if (l.Length != 12) return false;
        var esperado = DigitoControl(l[..10]);
        return esperado != null && esperado == int.Parse(l[10..]);
    }

    public static bool ProvinciaPlausible(string? numero)
    {
        if (string.IsNullOrEmpty(numero)) return false;
        var l = SoloDigitos(numero);
        if (l.Length < 2) return false;
        int p = int.Parse(l[..2]);
        return p >= 1 && p <= 53;
    }

    public static string? MejorLectura(string digitos)
    {
        var l = SoloDigitos(digitos);
        if (l.Length < 12) return null;
        var ventanas = Enumerable.Range(0, l.Length - 12 + 1).Select(i => l.Substring(i, 12)).ToList();
        foreach (var v in ventanas) if (EsValido(v)) return v;
        foreach (var v in ventanas) if (ProvinciaPlausible(v)) return v;
        return ventanas[^1];
    }
}
