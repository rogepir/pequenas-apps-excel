using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L65: el DNI no imprime el código postal, pero el papel de la Seguridad Social o el del banco sí. Solo se acepta uno que sea del mismo
/// municipio que la dirección del DNI (listado oficial, en su provincia) y, si hay varios, el único en el que existe esa calle.
/// Es seguro (verde) solo si la hoja trae también la dirección del DNI: la misma calle y el mismo portal, con ese código en su línea o en la
/// siguiente. Una calle nombrada con otro portal (la oficina del banco), una calle solo parecida o el código de otra dirección: ámbar.
/// </summary>
public static class CodigoPostalLeido
{
    /// <param name="MismaDireccion">La hoja trae la dirección del DNI con ese código: no es el de una oficina del mismo pueblo.</param>
    public sealed record Hallazgo(string Cp, Pagina Pagina, bool MismaDireccion);

    static readonly Regex ReCp = new(@"(?<!\d)\d{5}(?!\d)", RegexOptions.CultureInvariant);
    static readonly Regex ReCpAlPrincipio = new(@"^\s*(\d{5})(?!\d)", RegexOptions.CultureInvariant);
    static readonly Regex RePortal = new(@"^\s*(\d+)", RegexOptions.CultureInvariant);
    // lo que el papel pone entre la calle y su número («N.º 10») y los artículos de las calles («de la Pau» / «Pau»)
    static readonly HashSet<string> Sobran = new() { "N", "NUM", "NO", "DE", "DEL", "LA", "LAS", "LO", "LOS", "EL", "ELS", "LES", "D", "L", "DELS" };

    public static Hallazgo? Busca(List<Pagina> paginas, string poblacion, string? provincia, string? domicilio)
    {
        var posibles = Geo.CpsDePoblacion(poblacion, provincia, Mejoras.L65b_CpConDireccion).ToHashSet();
        if (posibles.Count == 0) return null;
        var hallados = new List<Hallazgo>();
        foreach (var pag in paginas)
        {
            if (pag.Tipo is Clasificador.DniAnverso or Clasificador.DniReverso or Clasificador.PermisoConduccion) continue;
            foreach (var cp in pag.Lineas.SelectMany(l => ReCp.Matches(l)).Select(m => m.Value).Where(posibles.Contains).Distinct())
                hallados.Add(new Hallazgo(cp, pag, Mejoras.L65b_CpConDireccion && TrajoLaDireccion(pag, cp, domicilio)));
        }
        // Un código del municipio donde esa calle no existe es el de otra dirección (la oficina del banco, la empresa).
        if (Callejero.Corregir(domicilio, posibles).Validada) hallados.RemoveAll(h => !Callejero.Corregir(domicilio, new[] { h.Cp }).Validada);
        return Unico(hallados) ?? Unico(hallados.Where(h => h.MismaDireccion));
    }

    static Hallazgo? Unico(IEnumerable<Hallazgo> hallados)
    {
        var l = hallados.ToList();
        return l.Select(h => h.Cp).Distinct().Count() == 1 ? l.OrderByDescending(h => h.MismaDireccion).First() : null;
    }

    /// <summary>La calle existe en ese código (callejero) y la hoja la trae, con el mismo portal, en una línea que lleva ese código o va justo antes de la que empieza por él.</summary>
    static bool TrajoLaDireccion(Pagina pag, string cp, string? domicilio)
    {
        if (!Callejero.Corregir(domicilio, new[] { cp }).Validada) return false;
        var partes = Callejero.Partir(domicilio ?? "");
        var calle = Palabras(partes.Nombre);
        var portal = RePortal.Match(partes.Resto) is { Success: true } m ? m.Groups[1].Value : null;
        if (portal == null || calle.Count == 0 || Geo.Norm(partes.Nombre).Replace(" ", "").Length < 4) return false;
        var lineas = pag.LineasVisuales();
        for (int i = 0; i < lineas.Count; i++)
        {
            if (!LlevaLaDireccion(lineas[i], calle, portal)) continue;
            var suyos = ReCp.Matches(lineas[i]).Select(c => c.Value).ToList();
            if (suyos.Count > 0 ? suyos.Contains(cp) : i + 1 < lineas.Count && ReCpAlPrincipio.Match(lineas[i + 1]) is { Success: true } sig && sig.Groups[1].Value == cp) return true;
        }
        return false;
    }

    /// <summary>La línea tiene las palabras de la calle seguidas y, justo detrás, el portal.</summary>
    static bool LlevaLaDireccion(string linea, List<string> calle, string portal)
    {
        var p = Palabras(linea);
        for (int i = 0; i + calle.Count < p.Count; i++)
            if (p.Skip(i).Take(calle.Count).SequenceEqual(calle) && RePortal.Match(p[i + calle.Count]) is { Success: true } m && m.Groups[1].Value == portal) return true;
        return false;
    }

    static List<string> Palabras(string s) => Geo.Norm(s).Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(t => !Sobran.Contains(t)).ToList();
}
