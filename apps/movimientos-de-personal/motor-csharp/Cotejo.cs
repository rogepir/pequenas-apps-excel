using System.Text.RegularExpressions;

namespace Lector.Core;

public sealed record Confirmacion(string Origen, string Tipo, string[] Piezas);

/// <summary>Confirma la identidad cruzando documentos entre sí (port de cotejo.py).</summary>
public static class Cotejo
{
    public const int TokenMin = 4;
    static readonly HashSet<string> Particulas = new() { "DE", "DEL", "LA", "LAS", "LOS", "EL", "DA", "DAS", "DO", "DOS", "VAN", "VON", "DI", "MC", "SAN", "SANT", "SANTA" };
    static readonly string[] CamposNombre = { "primer_apellido", "segundo_apellido", "nombre" };

    public static string Plano(IEnumerable<string> lineas) =>
        Regex.Replace(Texto.Mayus(Texto.SinAcentos(string.Join(" ", lineas))), @"[^A-Z0-9]", "");

    public static List<string> PiezasDelNombre(IDictionary<string, string?> identidad)
    {
        var piezas = new List<string>();
        foreach (var campo in CamposNombre)
        {
            if (!identidad.TryGetValue(campo, out var valor) || string.IsNullOrEmpty(valor)) continue;
            foreach (var trozo in Regex.Split(valor, @"[^A-Za-zÀ-ÿ]+"))
            {
                var limpio = Texto.Mayus(Texto.SinAcentos(trozo));
                if (limpio.Length >= TokenMin && !Particulas.Contains(limpio)) piezas.Add(limpio);
            }
        }
        return piezas;
    }

    public static string[]? Confirma(IDictionary<string, string?> identidad, IEnumerable<string> lineas)
    {
        identidad.TryGetValue("dni_nie", out var d);
        var dni = Texto.Mayus((d ?? "").Trim());
        var piezas = PiezasDelNombre(identidad);
        if (dni.Length == 0 || piezas.Count == 0) return null;
        var texto = Plano(lineas);
        if (!texto.Contains(dni)) return null;
        if (piezas.Any(p => !texto.Contains(p))) return null;
        if (Mejoras.L14_Cautela)
        {
            // L14: «EJEMP» no queda confirmado por «EJEMPLO»: si el otro documento tiene una palabra entera que es la pieza + 1-2 letras, y ninguna igual, es una lectura truncada.
            var tokens = lineas.SelectMany(l => Regex.Split(Texto.Mayus(Texto.SinAcentos(l)), @"[^A-Z0-9]+")).Where(t => t.Length > 0).ToList();
            foreach (var p in piezas)
                if (!tokens.Any(t => t == p || t.EndsWith(p)) && tokens.Any(t => t.Length > p.Length && t.Length <= p.Length + 2 && t.StartsWith(p))) return null;
        }
        return piezas.ToArray();
    }

    public static List<Confirmacion> Buscar(IDictionary<string, string?> identidad, IEnumerable<Pagina> paginas, IEnumerable<string> excluir)
    {
        var fuera = new HashSet<string>(excluir.Where(e => e.Length > 0));
        var vistos = new HashSet<string>(); var res = new List<Confirmacion>();
        foreach (var p in paginas)
        {
            var origen = p.Origen ?? "";
            if (fuera.Contains(origen) || vistos.Contains(origen)) continue;
            var piezas = Confirma(identidad, p.Lineas);
            if (piezas != null) { vistos.Add(origen); res.Add(new Confirmacion(origen, p.Tipo, piezas)); }
        }
        return res;
    }
}
