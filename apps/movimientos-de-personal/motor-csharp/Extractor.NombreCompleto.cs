using System.Text.RegularExpressions;

namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>El nombre tal como lo trae otro papel: con sus tres rótulos (padrón) o solo las palabras de «Titular: …».</summary>
    sealed record NombreImpreso(Pagina Pagina, string? Primer, string? Segundo, string? Nombre, List<string> Palabras);

    static readonly Regex ReTitular = new(@"TITULAR(?:IDAD)?(?:\s+DE)?(?:\s+LA\s+CUENTA)?\s*[:.\-]?\s*(?:D\.|DON|DONA|SR\.?|SRA\.?)?\s*([A-Z][A-Z ]{4,60}?)\s*(?:,|\.|;|\bCON\b|\bNIF\b|\bNIE\b|\bDNI\b|\bN\.|$)", RegexOptions.CultureInvariant);

    /// <summary>Valor de un rótulo: lo que sigue en su línea o, si no hay nada, la línea de debajo.</summary>
    static string? ValorDelRotulo(List<string> lineas, Regex rotulo)
    {
        for (int i = 0; i < lineas.Count; i++)
        {
            var m = rotulo.Match(lineas[i]);
            if (!m.Success) continue;
            var valor = Regex.Replace(lineas[i][(m.Index + m.Length)..], @"^[\s:.\-]+", "").Trim();
            if (valor.Length == 0 && i + 1 < lineas.Count) valor = lineas[i + 1].Trim();
            return Regex.IsMatch(valor, @"^[A-Z][A-Z ]{1,40}$") ? valor : null;
        }
        return null;
    }

    static readonly Regex RotuloPrimer = new(@"PRIMER\s*APELLIDO"), RotuloSegundo = new(@"SEGUNDO\s*APELLIDO"), RotuloNombre = new(@"(?<![A-Z])NOMBRE(?![A-Z])");

    static NombreImpreso? LeeElNombreImpreso(Pagina pag)
    {
        var lineas = pag.Lineas.Select(l => Texto.Colapsa(Texto.Mayus(Texto.SinAcentos(l)))).ToList();
        string? primer = ValorDelRotulo(lineas, RotuloPrimer), segundo = ValorDelRotulo(lineas, RotuloSegundo), nombre = ValorDelRotulo(lineas, RotuloNombre);
        if (primer != null && nombre != null) return new NombreImpreso(pag, primer, segundo, nombre, Palabras(primer, segundo, nombre));
        foreach (var l in lineas)
        {
            var m = ReTitular.Match(l);
            if (m.Success) return new NombreImpreso(pag, null, null, null, Palabras(m.Groups[1].Value));
        }
        return null;
    }

    static List<string> Palabras(params string?[] trozos) =>
        trozos.Where(t => t != null).SelectMany(t => t!.Split(' ', StringSplitOptions.RemoveEmptyEntries)).Where(w => !Cotejo.Particulas.Contains(w)).Order(StringComparer.Ordinal).ToList();

    /// <summary>
    /// L91c: con la banda tapada o contradicha por otro papel, dos papeles con el mismo DNI/NIE que traen el MISMO nombre completo (uno con sus rótulos, el otro como «Titular:»)
    /// valen más que una banda a medias: se propone ese nombre, siempre a revisar. Con uno solo no se cambia nada (solo se avisa).
    /// </summary>
    static void ProponeElNombreDeOtrosPapeles(Contexto c, List<Pagina> contradicen)
    {
        if (!Mejoras.L91c_NombreDeDosPapeles || (!c.NombresTapados && contradicen.Count == 0)) return;
        var dni = Texto.Plano(c.Datos.GetValueOrDefault("dni_nie"));
        if (dni.Length == 0) return;
        var propios = new HashSet<string>(c.OrigenesIdentidad);
        var impresos = c.Paginas.Where(p => !propios.Contains(p.Origen ?? "") && p.Tipo != Clasificador.DniAnverso && Cotejo.Plano(p.Lineas).Contains(dni))
            .Select(LeeElNombreImpreso).Where(n => n != null).Select(n => n!).ToList();
        var estructurado = impresos.FirstOrDefault(n => n.Primer != null);
        if (estructurado == null || !impresos.Any(n => n != estructurado && n.Pagina != estructurado.Pagina && n.Palabras.SequenceEqual(estructurado.Palabras))) return;
        // lo que la banda sí leyó tiene que estar en el nombre propuesto: si no, es de otra persona
        var enLaBanda = new[] { "primer_apellido", "segundo_apellido", "nombre" }.SelectMany(k => Palabras(Texto.Plano(c.Datos.GetValueOrDefault(k)).Length == 0 ? null : c.Datos[k])).ToList();
        if (enLaBanda.Any(w => !estructurado.Palabras.Contains(w))) return;
        c.Datos["primer_apellido"] = estructurado.Primer!;
        if (estructurado.Segundo != null) c.Datos["segundo_apellido"] = estructurado.Segundo; else c.Datos.Remove("segundo_apellido");
        c.Datos["nombre"] = estructurado.Nombre!;
        foreach (var campo in new[] { "primer_apellido", "segundo_apellido", "nombre" })
        {
            c.DeFusion.Add(campo);
            if (c.Datos.ContainsKey(campo)) { c.ARevisar(campo); c.Origen(campo, estructurado.Pagina, "nombre completo con rótulos, y el mismo en otro papel con el mismo DNI/NIE: revisar"); }
        }
        c.Notas.Add("Nombre y apellidos tomados de dos papeles con el mismo DNI/NIE, que coinciden entre sí y no con la banda MRZ: compruébalos.");
    }
}
