namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>L104: ninguna página dio dirección con rótulo; se prueba el reverso del DNI/NIE por el orden fijo de sus líneas (<see cref="DomicilioSinRotulo"/>).</summary>
    static void TomaLaDireccionSinRotulo(Contexto c, EstadoDomicilio dm, List<Pagina> paginas)
    {
        foreach (var pag in paginas)
        {
            if (pag.Tipo != Clasificador.DniReverso || DatosDelPasaporte.EsPasaporteLeido(pag) || Domicilio.EsDeEmpresa(pag)) continue;
            var direccion = DomicilioSinRotulo.Extrae(pag, EsProvincia);
            if (Mejoras.L15_SinBasura) QuitaBasura(direccion);
            if (direccion.Count == 0 || CuantosValidan(direccion) < 2) continue;
            dm.Direccion = direccion; dm.Pagina = pag; dm.SinRotulo = true;
            c.Notas.Add("Domicilio leído sin el rótulo «DOMICILIO» (no se ve): se toma lo que hay encima del lugar de nacimiento. Compruébalo.");
            return;
        }
    }

    /// <summary>L104: lo que sale del orden de las líneas y no de un rótulo va siempre a revisar, aunque el cotejo con otro papel lo hubiera dado por bueno.</summary>
    static void MarcaElDomicilioSinRotulo(Contexto c)
    {
        foreach (var campo in new[] { "domicilio", "poblacion", "provincia", "codigo_postal" })
            if (c.Datos.ContainsKey(campo)) c.ARevisar(campo);
    }
}
