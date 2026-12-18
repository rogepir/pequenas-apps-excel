using System.Text.RegularExpressions;

namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>IBAN con dígito de control mod-97, del certificado bancario; si la primera lectura no lo da, una segunda por franjas.</summary>
    static void LeeBanco(Contexto c)
    {
        var banco = LosPropiosPrimero(c, c.Para("iban"));
        foreach (var pag in banco)
        {
            var texto = string.Join("\n", pag.Lineas);
            var iban = FindIban(texto); var bic = FindBic(texto);
            if (iban != null) { c.Datos["iban"] = iban; c.Origen("iban", pag, "IBAN válido (mod-97)"); c.Notas.Add("IBAN validado (mod-97)."); RevisaElIban(c, texto); RevisaLasCuentasDeOtrosPapeles(c, banco, pag, iban); AvisaSiEsDeOtraPersona(c, pag, "iban"); AvisaSiEsLaCuentaDeQuienCobra(c, pag, iban); }
            if (bic != null) c.SetDefault("swift_bic", bic);
            if (iban != null) break;
        }
        if (!c.Datos.ContainsKey("iban") && Mejoras.L84_IbanConLaSLeidaComoCinco) LeeElIbanEnLaOtraLectura(c, banco);
        if (c.Datos.ContainsKey("iban") || c.ReleeBandas == null) return;
        foreach (var pag in banco)
        {
            if (pag.Tipo != Clasificador.CertificadoBancario) continue;
            var banda = c.ReleeBandas(pag);
            if (banda.Count == 0) continue;
            var texto = string.Join("\n", banda);
            var iban = FindIban(texto); var bic = FindBic(texto);
            if (bic != null) c.SetDefault("swift_bic", bic);
            if (iban == null) continue;
            c.Datos["iban"] = iban; c.Origen("iban", pag, "IBAN válido (mod-97), segunda lectura por franjas");
            pag.Lineas = pag.Lineas.Concat(banda).ToList();   // lo releído queda en la página: el cotejo de nombres lo necesita
            c.Notas.Add("IBAN validado (mod-97), leído en una segunda pasada del certificado.");
            RevisaElIban(c, texto);
            break;
        }
    }

    /// <summary>
    /// L84: la primera lectura no dio IBAN: se prueba con la que hizo el otro reconocedor. Una sola lectura no se contrasta con nada, así que lo
    /// hallado así va siempre a revisar.
    /// </summary>
    static void LeeElIbanEnLaOtraLectura(Contexto c, List<Pagina> banco)
    {
        foreach (var pag in banco)
        {
            if (!pag.Cajas.Any(x => x.TieneSegundaLectura)) continue;
            var texto = string.Join("\n", pag.Alternativa().Lineas);
            var iban = FindIban(texto);
            if (iban == null) continue;
            c.Datos["iban"] = iban; c.Dudosos.Add("iban");
            c.Origen("iban", pag, "IBAN válido (mod-97) en la segunda lectura del papel: revisar");
            c.Notas.Add("IBAN leído solo por el segundo reconocedor (la primera lectura no lo daba): compruébalo.");
            if (FindBic(texto) is { } bic) c.SetDefault("swift_bic", bic);
            return;
        }
    }

    /// <summary>L97: otro papel del expediente con una cuenta válida distinta (la de la nómina, la del contrato de alquiler, la de la empresa): no se sabe cuál es la del trabajador.</summary>
    static void RevisaLasCuentasDeOtrosPapeles(Contexto c, List<Pagina> banco, Pagina elegida, string iban)
    {
        if (!Mejoras.L97_CuentasEnDosPapeles) return;
        var otras = banco.Where(p => p != elegida).Select(p => FindIban(string.Join("\n", p.Lineas))).Where(i => i != null && i != iban).Distinct().ToList();
        if (otras.Count == 0) return;
        c.ARevisar("iban");
        c.Notas.Add("Hay más de una cuenta bancaria en el expediente (en papeles distintos): comprueba que la elegida es la del trabajador.");
    }

    /// <summary>L79: un IBAN de otro país, o uno entre varias cuentas distintas del mismo papel (la de una transferencia, la de la empresa), va a revisar.</summary>
    static void RevisaElIban(Contexto c, string texto)
    {
        if (!Mejoras.L79_IbanFiable || Iban.Busca(texto) is not { Seguro: false }) return;
        c.Dudosos.Add("iban");
        c.Notas.Add("IBAN de otro país, o hay más de una cuenta en el mismo papel: comprueba que es la del trabajador.");
    }

    /// <summary>Nº de afiliación: del texto del documento (L28 lo relee por franjas; L36 lo busca en nóminas). Solo se da por bueno con el dígito de control correcto.</summary>
    static void LeeSeguridadSocial(Contexto c)
    {
        foreach (var pag in LosPropiosPrimero(c, c.Para("numero_ss")))
        {
            var hallazgo = BuscaNuss(pag.Lineas);
            if (hallazgo == null) continue;
            var ss = hallazgo.Numero;
            c.Datos["numero_ss"] = ss; c.Origen("numero_ss", pag, Nuss.EsValido(ss) ? "dígito de control correcto" : "el dígito de control NO cuadra");
            AvisaSiEsDeOtraPersona(c, pag, "numero_ss"); AvisaSiEsDeUnaTarjetaSanitaria(c, pag);
            if (Nuss.EsValido(ss) && !hallazgo.Segura)
            {
                c.Dudosos.Add("numero_ss");
                c.Notas.Add("Nº Seguridad Social: el dígito de control cuadra, pero hay más cifras alrededor, otro número válido o la provincia no existe: compruébalo.");
            }
            else if (Nuss.EsValido(ss)) c.Notas.Add("Nº Seguridad Social validado (dígito de control).");
            else { c.Dudosos.Add("numero_ss"); c.Notas.Add("Nº Seguridad Social: el dígito de control NO cuadra, compruébalo contra el documento."); }
            break;
        }
        if (Mejoras.L28_NussRelee && !c.Datos.ContainsKey("numero_ss") && c.ReleeBandas != null) ReleeLaSeguridadSocial(c, c.ReleeBandas);
        if (Mejoras.L36_NominaAportaSs && !c.Datos.ContainsKey("numero_ss")) LeeLaSeguridadSocialDeLaNomina(c);
        if (Mejoras.L103_NussEnLaOtraLectura && !(c.Datos.TryGetValue("numero_ss", out var ssLeido) && Nuss.EsValido(ssLeido))) LeeElNussEnLaOtraLectura(c);
    }

    /// <summary>L28: página de la Seguridad Social sin número legible → segunda lectura por franjas ampliadas. Solo se acepta con dígito de control correcto (mod 97).</summary>
    static void ReleeLaSeguridadSocial(Contexto c, Func<Pagina, List<string>> releeBandas)
    {
        foreach (var pag in c.Para("numero_ss"))
        {
            if (pag.Tipo != Clasificador.SeguridadSocial && !(pag.Tipo == Clasificador.Desconocido && pag.Lineas.Count <= 20)) continue;   // también tarjetas cortas sin clasificar (p. ej. tarjeta sanitaria)
            var banda = releeBandas(pag);
            if (banda.Count == 0) continue;
            var texto = string.Join(" ", pag.Lineas.Concat(banda));
            string? hallado = null;
            // solo un número de exactamente 12 cifras (2+8+2, con o sin separadores) y que el texto hable de afiliación: un hueco de 12 cifras cualquiera cuadra por azar el 1 % de las veces
            foreach (Match m in Regex.Matches(texto, @"(?<!\d)\d{2}[\s/\-.]?\d{8}[\s/\-.]?\d{2}(?!\d)"))
            {
                var digitos = Regex.Replace(m.Value, @"\D", "");
                if (Nuss.EsValido(digitos) && Nuss.ProvinciaPlausible(digitos)) { hallado = digitos; break; }
            }
            if (hallado == null) continue;
            c.Datos["numero_ss"] = hallado; c.Origen("numero_ss", pag, "dígito de control correcto, segunda lectura por franjas");
            AvisaSiEsDeOtraPersona(c, pag, "numero_ss"); AvisaSiEsDeUnaTarjetaSanitaria(c, pag);
            c.Notas.Add("Nº Seguridad Social validado (dígito de control), leído en una segunda pasada.");
            break;
        }
    }

    /// <summary>
    /// L36: el nº de afiliación solo está en un recorte de nómina. Allí la etiqueta y el número van en líneas
    /// distintas, así que FindNuss (que exige el número pegado a la etiqueta) y L28 (que descarta las nóminas)
    /// no llegan. FindNussSuelto busca el número solo y solo lo da si cuadra el dígito de control (mod 97),
    /// la provincia es plausible y en la página no hay más de un candidato válido. Sin dígito de control esto
    /// sería un error silencioso: una nómina trae otras rachas largas de cifras.
    /// Se limita a las páginas de nómina a propósito: en una página de la Seguridad Social ese hueco ya lo cubre L28.
    /// </summary>
    static void LeeLaSeguridadSocialDeLaNomina(Contexto c)
    {
        foreach (var pag in c.Para("numero_ss"))
        {
            if (pag.Tipo != Clasificador.Nomina) continue;
            var suelto = FindNussSuelto(pag.Lineas);
            if (suelto == null) continue;
            c.Datos["numero_ss"] = suelto;
            c.Origen("numero_ss", pag, "dígito de control correcto, leído en la nómina (no hay documento de la Seguridad Social)");
            c.Notas.Add("Nº Seguridad Social validado (dígito de control), leído en la nómina: el expediente no trae el documento de la Seguridad Social.");
            break;
        }
    }
}
