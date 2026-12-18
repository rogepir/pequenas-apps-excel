namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>
    /// L103: el número de la Seguridad Social solo se buscaba en la lectura del primer reconocedor. Si ahí no hay número, o el que hay no cuadra el mod 97, se mira la del
    /// otro (como L84 con el IBAN). Solo vale uno que cuadre el dígito de control y tenga provincia que exista; sale de UNA lectura, así que va siempre a revisar.
    /// </summary>
    static void LeeElNussEnLaOtraLectura(Contexto c)
    {
        foreach (var pag in c.Para("numero_ss"))
        {
            if (!pag.Cajas.Any(x => x.TieneSegundaLectura)) continue;
            var otra = pag.Alternativa().Lineas;
            var hallado = BuscaNuss(otra) is { Segura: true } h && Nuss.EsValido(h.Numero) ? h.Numero
                : pag.Tipo is Clasificador.Nomina or Clasificador.SeguridadSocial ? FindNussSuelto(otra) : null;
            if (hallado == null) continue;
            c.Datos["numero_ss"] = hallado; c.ARevisar("numero_ss");
            c.Origen("numero_ss", pag, "dígito de control correcto en la segunda lectura del papel: revisar");
            c.Notas.Add("Nº Seguridad Social leído solo por el segundo reconocedor (la primera lectura no lo daba o no cuadraba): compruébalo.");
            return;
        }
    }
}
