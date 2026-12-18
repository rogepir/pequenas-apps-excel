using Docnet.Core;
using Docnet.Core.Models;

namespace Lector.Core;

/// <summary>
/// L110: qué páginas de un PDF hace falta leer. Antes se dejaba de leer tras la tercera página, o tras la primera si era de la Seguridad Social: quien
/// escaneaba todo el expediente en un solo PDF perdía el banco o el DNI sin aviso. Ahora se leen todas, y solo se salta la página digital (la que trae su propio
/// texto, sin OCR) cuyo texto demuestra que no aporta nada: la continuación de una vida laboral o de una nómina, o un papel sin datos que interesen.
/// Una página escaneada no trae texto: se lee siempre.
/// </summary>
public static class PaginasDePdf
{
    /// <summary>Tope de páginas por archivo (las digitales que no aportan cuestan casi nada).</summary>
    public const int Maximo = 20;
    /// <summary>Menos letras que estas no bastan para juzgar la página por su texto (un pie de página sobre una foto, por ejemplo).</summary>
    const int LetrasMinimas = 200;

    /// <summary>El texto propio de cada página; vacío en las escaneadas.</summary>
    public static List<string> Textos(byte[] datos)
    {
        using var doc = DocLib.Instance.GetDocReader(datos, new PageDimensions(1.0));
        var textos = new List<string>();
        for (int i = 0; i < Math.Min(doc.GetPageCount(), Maximo); i++)
        {
            using var p = doc.GetPageReader(i);
            textos.Add(p.GetText() ?? "");
        }
        return textos;
    }

    /// <summary>¿Se puede saltar sin perder nada? La primera página nunca se salta.</summary>
    /// <param name="tipoAnterior">Tipo de la última página leída de este mismo archivo.</param>
    public static bool SePuedeSaltar(int numero, string texto, string? tipoAnterior)
    {
        if (numero == 0 || texto.Count(char.IsLetter) < LetrasMinimas || Iban.Busca(texto) != null) return false;
        var tipo = Clasificador.Clasifica(texto.Split('\n').Select(l => l.Trim()).Where(l => l.Length > 0).ToList());
        return tipo == Clasificador.Desconocido || (tipo == tipoAnterior && tipo is Clasificador.SeguridadSocial or Clasificador.Nomina);
    }
}
