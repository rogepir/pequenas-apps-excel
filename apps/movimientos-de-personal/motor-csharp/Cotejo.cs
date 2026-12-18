using System.Text.RegularExpressions;

namespace Lector.Core;

public sealed record Confirmacion(string Origen, string Tipo, string[] Piezas);

/// <summary>Confirma la identidad cruzando documentos entre sí (port de cotejo.py).</summary>
public static class Cotejo
{
    /// <summary>Desde estas letras, la pieza se busca dentro del texto del otro papel aunque venga pegada a otra palabra.</summary>
    public const int TokenMin = 4;
    /// <summary>Las piezas de 2 y 3 letras («GIL», «PAZ», «WU») solo valen como palabra entera: dentro de otra palabra no prueban nada.</summary>
    const int PiezaMin = 2;
    internal static readonly HashSet<string> Particulas = new() { "DE", "DEL", "LA", "LAS", "LOS", "EL", "DA", "DAS", "DO", "DOS", "VAN", "VON", "DI", "MC", "SAN", "SANT", "SANTA", "AL" };
    static readonly string[] CamposNombre = { "primer_apellido", "segundo_apellido", "nombre" };

    public static string Plano(IEnumerable<string> lineas) => Texto.Plano(string.Join(" ", lineas));

    static List<string> PiezasDe(IDictionary<string, string?> identidad, string campo)
    {
        var piezas = new List<string>();
        if (!identidad.TryGetValue(campo, out var valor) || string.IsNullOrEmpty(valor)) return piezas;
        foreach (var trozo in Regex.Split(valor, @"[^A-Za-zÀ-ÿ]+"))
        {
            var limpio = Texto.Mayus(Texto.SinAcentos(trozo));
            if (limpio.Length >= (Mejoras.L14b_CotejoPiezasCortas ? PiezaMin : TokenMin) && !Particulas.Contains(limpio)) piezas.Add(limpio);
        }
        return piezas;
    }

    public static List<string> PiezasDelNombre(IDictionary<string, string?> identidad) =>
        CamposNombre.SelectMany(c => PiezasDe(identidad, c)).ToList();

    /// <summary>Palabras del otro papel y dónde empieza cada una dentro del texto aplanado.</summary>
    internal sealed record Papel(string Plano, List<(string palabra, int desde)> Palabras, List<Palabra> Lineas);

    /// <summary>Una palabra del papel con su línea y si la siguiente va pegada (solo espacios) en la misma línea.</summary>
    internal sealed record Palabra(string Texto, int Desde, int Linea, bool PegadaALaSiguiente);

    static Papel LeePapel(IEnumerable<string> lineas)
    {
        var palabras = new List<(string, int)>(); var detalle = new List<Palabra>(); int desde = 0, n = 0;
        foreach (var linea in lineas)
        {
            var t = Texto.Mayus(Texto.SinAcentos(linea));
            var ms = Regex.Matches(t, "[A-Z0-9]+");
            for (int i = 0; i < ms.Count; i++)
            {
                bool pegada = i + 1 < ms.Count && ms[i + 1].Index - (ms[i].Index + ms[i].Length) is >= 1 and <= 3 && string.IsNullOrWhiteSpace(t.Substring(ms[i].Index + ms[i].Length, ms[i + 1].Index - ms[i].Index - ms[i].Length));
                palabras.Add((ms[i].Value, desde)); detalle.Add(new Palabra(ms[i].Value, desde, n, pegada)); desde += ms[i].Length;
            }
            n++;
        }
        return new Papel(string.Concat(palabras.Select(p => p.Item1)), palabras, detalle);
    }

    /// <summary>Dónde acaba la pieza si aparece a partir de <paramref name="desde"/>; -1 si no.</summary>
    static int Busca(Papel papel, string pieza, int desde)
    {
        if (pieza.Length >= TokenMin)
        {
            int i = papel.Plano.IndexOf(pieza, desde, StringComparison.Ordinal);
            return i < 0 ? -1 : i + pieza.Length;
        }
        foreach (var (palabra, d) in papel.Palabras)
            if (d >= desde && palabra == pieza) return d + pieza.Length;
        return -1;
    }

    /// <summary>Las piezas, en ese orden, aparecen una detrás de otra en el papel.</summary>
    static bool EnOrden(Papel papel, IEnumerable<string> piezas)
    {
        int desde = 0;
        foreach (var p in piezas)
        {
            desde = Busca(papel, p, desde);
            if (desde < 0) return false;
        }
        return true;
    }

    /// <summary>Solo para el taller: recibe el motivo (códigos y largos, nunca texto leído) por el que L91 rechaza un papel. En producción es null.</summary>
    public static Action<string>? DiagnosticoNombre { get => NombreSeguido.Diagnostico; set => NombreSeguido.Diagnostico = value; }

    public enum Veredicto { Nada, Confirma, Contradice }

    /// <summary>Los papeles que son el propio documento de identidad: el nombre va impreso con sus rótulos en columnas, y el OCR los mezcla con él.</summary>
    internal static readonly string[] PapelesDeIdentidad = { Clasificador.DniAnverso, Clasificador.DniReverso, Clasificador.PermisoConduccion, Clasificador.ResolucionExtranjeria };

    public static string[]? Confirma(IDictionary<string, string?> identidad, IEnumerable<string> lineas) => Confirma(identidad, lineas, estricto: true);

    static string[]? Confirma(IDictionary<string, string?> identidad, IEnumerable<string> lineas, bool estricto) =>
        Juzga(identidad, lineas, out var piezas, estricto) == Veredicto.Confirma ? piezas : null;

    /// <summary>
    /// Qué dice el otro papel del nombre (con <paramref name="estricto"/> a false, un documento de identidad, no se exige que lo traiga seguido): lo confirma, no habla de esta persona, o la contradice (las piezas están, en orden, pero rotas por otras palabras o con un
    /// apellido de más pegado: es otra versión del nombre con el mismo DNI/NIE, y eso es prueba en contra).
    /// </summary>
    public static Veredicto Juzga(IDictionary<string, string?> identidad, IEnumerable<string> lineas, out string[]? piezasConfirmadas, bool estricto = true)
    {
        piezasConfirmadas = null;
        var piezas = Compara(identidad, lineas, out var papel);
        if (piezas == null) return Veredicto.Nada;
        if (estricto && Mejoras.L91_NombreSeguido && !NombreSeguido.Esta(papel, ParaBuscar(identidad))) return Veredicto.Contradice;
        if (!estricto && Mejoras.L91_NombreSeguido && NombreSeguido.FaltaElPrimerApellido(papel, PiezasDe(identidad, "primer_apellido"))) return Veredicto.Contradice;
        piezasConfirmadas = piezas.ToArray();
        return Veredicto.Confirma;
    }

    /// <summary>Las piezas del reparto en los dos órdenes posibles: apellidos y luego nombre, o nombre y luego apellidos.</summary>
    static List<List<string>> ParaBuscar(IDictionary<string, string?> identidad)
    {
        var (a1, a2, nombre) = (PiezasDe(identidad, "primer_apellido"), PiezasDe(identidad, "segundo_apellido"), PiezasDe(identidad, "nombre"));
        return new() { a1.Concat(a2).Concat(nombre).ToList(), nombre.Concat(a1).Concat(a2).ToList() };
    }

    /// <summary>Las piezas del nombre, si el papel lleva el DNI y todas están en el orden que toca; null si no.</summary>
    static List<string>? Compara(IDictionary<string, string?> identidad, IEnumerable<string> lineas, out Papel papel)
    {
        papel = null!;
        identidad.TryGetValue("dni_nie", out var d);
        var dni = Texto.Mayus((d ?? "").Trim());
        var piezas = PiezasDelNombre(identidad);
        if (dni.Length == 0 || piezas.Count == 0) return null;
        var lista = lineas as IList<string> ?? lineas.ToList();
        var leido = papel = LeePapel(lista);
        if (!Plano(lista).Contains(dni)) return null;
        if (piezas.Any(p => Busca(leido, p, 0) < 0)) return null;
        // el reparto: apellidos y luego nombre, o nombre y luego apellidos; el primer apellido antes del segundo. Todas las piezas están, pero
        // «LOPEZ GARCIA» no confirma a quien se leyó «GARCIA LOPEZ», ni «MARIA, CARMEN» a quien se leyó «CARMEN, MARIA».
        var (a1, a2, nombre) = (PiezasDe(identidad, "primer_apellido"), PiezasDe(identidad, "segundo_apellido"), PiezasDe(identidad, "nombre"));
        if (Mejoras.L14c_CotejoEnOrden && !EnOrden(leido, a1.Concat(a2).Concat(nombre)) && !EnOrden(leido, nombre.Concat(a1).Concat(a2))) return null;
        if (Mejoras.L14_Cautela)
        {
            // L14: «EJEMP» no queda confirmado por «EJEMPLO»: si el otro documento tiene una palabra entera que es la pieza + 1-2 letras, y ninguna igual, es una lectura truncada.
            var tokens = leido.Palabras.Select(p => p.palabra).ToList();
            foreach (var p in piezas.Where(p => p.Length >= TokenMin))
                if (!tokens.Any(t => t == p || t.EndsWith(p)) && tokens.Any(t => t.Length > p.Length && t.Length <= p.Length + 2 && t.StartsWith(p))) return null;
        }
        return piezas;
    }

    public static List<Confirmacion> Buscar(IDictionary<string, string?> identidad, IEnumerable<Pagina> paginas, IEnumerable<string> excluir)
    {
        var fuera = new HashSet<string>(excluir.Where(e => e.Length > 0));
        var vistos = new HashSet<string>(); var res = new List<Confirmacion>();
        foreach (var p in paginas)
        {
            var origen = p.Origen ?? "";
            if (fuera.Contains(origen) || vistos.Contains(origen)) continue;
            var piezas = Confirma(identidad, p.Lineas, estricto: !PapelesDeIdentidad.Contains(p.Tipo));
            if (piezas != null) { vistos.Add(origen); res.Add(new Confirmacion(origen, p.Tipo, piezas)); }
        }
        return res;
    }

    /// <summary>Los papeles (fuera de los de los que sale la identidad) con el mismo DNI/NIE que traen el nombre roto o con un apellido de más: la lectura de la banda queda en contra.</summary>
    public static List<Pagina> Contradicen(IDictionary<string, string?> identidad, IEnumerable<Pagina> paginas, IEnumerable<string> excluir)
    {
        var fuera = new HashSet<string>(excluir.Where(e => e.Length > 0));
        return paginas.Where(p => !fuera.Contains(p.Origen ?? "") && Juzga(identidad, p.Lineas, out _, !PapelesDeIdentidad.Contains(p.Tipo)) == Veredicto.Contradice).ToList();
    }
}
