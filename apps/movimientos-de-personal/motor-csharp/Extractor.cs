using System.Text.RegularExpressions;

namespace Lector.Core;

public sealed class ResultadoExtraccion
{
    public Dictionary<string, string> Datos { get; } = new();
    public List<string> Dudosos { get; set; } = new();
    public string Notas { get; set; } = "";
    /// <summary>De dónde sale cada dato y por qué es fiable (para mostrarlo junto al campo). No forma parte de la paridad con el Python.</summary>
    public Dictionary<string, string> Procedencia { get; } = new();
    /// <summary>Lo que el expediente no trae (L25): «dni_reverso», «numero_ss», «certificado_bancario», «documento_identidad». Aviso para quien revisa; no forma parte de la paridad con el Python.</summary>
    public List<string> Faltan { get; set; } = new();
}

/// <summary>Avisos de lo que falta en un expediente, a partir de los tipos de página y de los datos leídos.</summary>
public static class Faltantes
{
    public static List<string> Calcula(IReadOnlyList<Pagina> paginas, IReadOnlyDictionary<string, string> datos)
    {
        var f = new List<string>();
        bool Hay(string t) => paginas.Any(p => p.Tipo == t);
        // L38: el permiso de conduccion y el resguardo de extranjeria aportan nombre, apellidos y fecha
        // de nacimiento, pero no son el documento de identidad de un alta. Se lee lo que llevan y se avisa igual
        // de que falta el DNI, el NIE o el pasaporte. Sin esto, reconocer bien el permiso (L37) TAPA el aviso y
        // el expediente parece completo sin estarlo.
        bool idPropio = Hay(Clasificador.DniAnverso) || Hay(Clasificador.DniReverso);
        bool tieneId = idPropio || Hay(Clasificador.PermisoConduccion) || Hay(Clasificador.ResolucionExtranjeria);
        if (Mejoras.L38_PermisoNoEsDocumentoIdentidad) tieneId = idPropio;
        if (!tieneId) f.Add("documento_identidad");
        else if (Hay(Clasificador.DniAnverso) && !Hay(Clasificador.DniReverso)) f.Add("dni_reverso");
        // «falta» = el expediente no trae el documento; «_ilegible» = hay documento pero no se pudo leer el dato (a mano)
        if (string.IsNullOrEmpty(datos.GetValueOrDefault("numero_ss"))) f.Add(Hay(Clasificador.SeguridadSocial) ? "numero_ss_ilegible" : "numero_ss");
        if (string.IsNullOrEmpty(datos.GetValueOrDefault("iban"))) f.Add(Hay(Clasificador.CertificadoBancario) ? "iban_ilegible" : "certificado_bancario");
        return f;
    }
}

/// <summary>
/// Reglas de extracción sobre páginas YA leídas (OCR hecho): identidad, banco, Seguridad Social, domicilio y cotejo.
/// Port de la parte lógica de <c>ocr_service.extract_from_documents</c>. Cada paso vive en su archivo parcial
/// (Identidad, Banco, Domicilio, Cotejo) y comparte un <see cref="Contexto"/>.
/// </summary>
public static partial class Extractor
{
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;

    /// <summary>
    /// El orden de los pasos importa: el domicilio y el cotejo final leen lo que dejaron los anteriores (por ejemplo, el cotejo no
    /// confirma el nombre con los mismos archivos de los que salió) y varios pasos solo rellenan lo que aún falta.
    /// </summary>
    public static ResultadoExtraccion Extrae(List<Pagina> paginas, Func<Pagina, List<string>>? releeBandas = null)
    {
        var c = new Contexto(ConElReversoMasNuevoPrimero(paginas), releeBandas);
        LeeIdentidad(c);
        LeeBanco(c);
        LeeSeguridadSocial(c);
        CompletaSexoYValidezDelAnverso(c);
        if (Mejoras.L80_DniONie) DecideSiEsDniONie(c);
        LeeDomicilio(c);
        AvisaSiElAnversoEsDeOtro(c);
        AvisaSiHayDosPersonasEnLasBandas(c);
        AvisaDeLosDocumentosRenovados(c);
        ConfirmaIdentidadConOtrosDocumentos(c);
        return c.Resultado();
    }
}
