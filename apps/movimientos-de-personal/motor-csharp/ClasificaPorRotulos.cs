using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// Rótulos que delatan el papel aunque el resto esté mal leído: el volante del padrón en catalán, el papel del banco que dice «extracto» o «titularidad de cuenta»
/// (con o sin IBAN legible) y el visado. Se mira el texto sin espacios, signos ni acentos: las letras que el OCR cambia («Padró» → «Padr�») no cuentan.
/// </summary>
public static class ClasificaPorRotulos
{
    static readonly Regex ReSoloLetras = new("[^a-z]", RegexOptions.CultureInvariant);
    // «Padró Municipal» / «Padron Municipal»: tras «padr» cabe una letra mal leída o ninguna (la «ó» se pierde al quitar lo que no es a-z)
    static readonly Regex RePadron = new("padr[a-z]{0,2}municipal", RegexOptions.CultureInvariant);
    static readonly string[] CabecerasDelVolante = { "dadesdelhabitatge", "datosdelavivienda", "datosdelhabitante", "dadesdelhabitant" };
    static readonly string[] TitulosDeBanco = { "extractodecuenta", "extractedecompte", "extractodecuentas", "titularidaddecuenta", "titularitatdecompte", "certificadobancario", "certificatbancari" };
    static readonly string[] SenalesDeVisado = { "visadovisa", "devisadovisano", "validforvalidopara", "validoparavalidfor", "entradasentries", "visanovisado" };

    static string Letras(string texto) => ReSoloLetras.Replace(Texto.SinAcentos(texto).ToLowerInvariant(), "");

    /// <summary>«Padró Municipal», o las dos cabeceras de la rejilla del volante («Dades de l'habitatge» y «Dades de l'habitant»).</summary>
    public static bool EsPadron(string texto)
    {
        var l = Letras(texto);
        return RePadron.IsMatch(l) || CabecerasDelVolante.Count(l.Contains) >= 2;
    }

    /// <summary>«Extracto de cuenta», «certificado de titularidad de cuenta» y su forma catalana: el papel es del banco.</summary>
    public static bool EsDelBanco(string texto)
    {
        var l = Letras(texto);
        return TitulosDeBanco.Any(l.Contains);
    }

    /// <summary>«VISADO / VISA» más al menos otro rótulo bilingüe de la hoja del visado.</summary>
    public static bool EsVisado(string texto)
    {
        var l = Letras(texto);
        return l.Contains("visadovisa") && SenalesDeVisado.Count(l.Contains) >= 2;
    }
}
