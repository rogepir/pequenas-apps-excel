using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L79: qué es un IBAN de verdad y cuándo se puede dar en verde. El mod 97 solo no basta: de cada 97 rachas cualesquiera una cuadra por azar, y
/// «ENTIDAD 24…» seguido de otro renglón de cifras es un «IBAN de Andorra» perfecto. Además del mod 97 se exige que el código de país no sea el
/// final de otra palabra y, en España, que todo lo demás sean cifras. Un IBAN de otro país, o uno de varios distintos, va a revisar.
/// </summary>
public static class Iban
{
    /// <param name="Seguro">Español, y sin ninguna otra cuenta válida distinta en el mismo texto.</param>
    public sealed record Hallazgo(string Numero, bool Seguro);

    static readonly Regex ReInicio = new(@"[A-Z]{2}\d{2}", RegexOptions.CultureInvariant);

    public static Hallazgo? Busca(string texto)
    {
        var validos = Candidatos(Texto.Mayus(texto)).Distinct().ToList();
        // L84: sin ningun IBAN valido, «E5» + 22 cifras es «ES» con la S leida como 5; solo si cuadra el mod 97 y es el unico, y siempre a revisar.
        if (validos.Count == 0 && Mejoras.L84_IbanConLaSLeidaComoCinco)
        {
            var reparados = ConLaSLeidaComoCinco(Texto.Mayus(texto)).Distinct().ToList();
            return reparados.Count == 1 ? new Hallazgo(reparados[0], false) : null;
        }
        if (validos.Count == 0) return null;
        var elegido = validos.FirstOrDefault(v => v.StartsWith("ES", StringComparison.Ordinal)) ?? validos[0];
        return new Hallazgo(elegido, elegido.StartsWith("ES", StringComparison.Ordinal) && validos.Count == 1);
    }

    static IEnumerable<string> Candidatos(string texto)
    {
        var (compacto, sitio) = SinSeparadores(texto);
        for (var m = ReInicio.Match(compacto); m.Success; m = ReInicio.Match(compacto, m.Index + 1))
        {
            int largo = Extractor.LongitudDeIban(compacto.Substring(m.Index, 2));
            if (largo == 0 || m.Index + largo > compacto.Length) continue;
            var cand = compacto.Substring(m.Index, largo);
            if (!cand.All(char.IsAsciiLetterOrDigit) || !Extractor.IbanValido(cand)) continue;
            bool vale = cand.StartsWith("ES", StringComparison.Ordinal)
                ? cand[2..].All(char.IsAsciiDigit)
                : EnUnRenglon(texto, sitio[m.Index], sitio[m.Index + largo - 1])
                  && (!EsFinalDePalabra(texto, sitio[m.Index]) || compacto[..m.Index].EndsWith("IBAN", StringComparison.Ordinal));
            if (vale) yield return cand;
        }
    }

    static readonly Regex ReEspanolConCinco = new(@"E5\d{22}", RegexOptions.CultureInvariant);

    /// <summary>L84: «E5» y 22 cifras seguidas (sin espacios ni guiones) que, con «ES», dan un IBAN español de mod 97 correcto. Una cuenta de un papel no empieza por «E5».</summary>
    static IEnumerable<string> ConLaSLeidaComoCinco(string texto)
    {
        var (compacto, _) = SinSeparadores(texto);
        for (var m = ReEspanolConCinco.Match(compacto); m.Success; m = ReEspanolConCinco.Match(compacto, m.Index + 1))
        {
            var cand = "ES" + m.Value[2..];
            if (Extractor.IbanValido(cand)) yield return cand;
        }
    }

    /// <summary>Un IBAN extranjero partido en dos renglones no se monta: es justo como sale el falso.</summary>
    static bool EnUnRenglon(string texto, int desde, int hasta) => !texto[desde..hasta].Contains('\n');

    static bool EsFinalDePalabra(string texto, int i) => i > 0 && char.IsLetter(texto[i - 1]);

    /// <summary>El texto sin espacios ni guiones, y en qué sitio del original está cada letra.</summary>
    static (string compacto, List<int> sitio) SinSeparadores(string texto)
    {
        var sitio = Enumerable.Range(0, texto.Length).Where(i => !char.IsWhiteSpace(texto[i]) && texto[i] != '-').ToList();
        return (string.Concat(sitio.Select(i => texto[i])), sitio);
    }
}
