using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;

namespace Lector.Core;

public sealed record Partes(string Tipo, string Nombre, string Resto)
{
    public string Unida() => string.Join(" ", new[] { Tipo, Nombre, Resto }.Where(p => p.Length > 0));
}

/// <summary>
/// Resultado de contrastar una dirección con el callejero. <c>Validada</c> significa que la CALLE existe en el INE; no dice nada del número, piso y puerta.
/// L40 (Mejoras.L40_DomicilioCotejado): <c>Resto</c> es lo que va detrás del nombre de la vía (portal, piso, puerta) y <c>RestoSinContrastar</c> es true cuando la calle
/// está validada pero ese resto no está vacío, es decir, cuando alguien ha dado por bueno un número que ninguna fuente ha contrastado. Con L40 apagado valen
/// «» y false, así que quien ya llamaba a Corregir no nota nada.
/// </summary>
public sealed record Correccion(string Texto, bool Validada, string? Oficial = null, double Parecido = 0.0, bool Cambiada = false, string Resto = "", bool RestoSinContrastar = false);

/// <summary>Corrige el nombre de la calle contra el callejero oficial (port de callejero.py).</summary>
public static class Callejero
{
    public const double Umbral = 0.86;
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;

    static readonly Dictionary<string, string> Tipos = new();
    static readonly List<string> TiposOrden = new();
    static void Alias(string canonico, params string[] formas)
    {
        foreach (var f in new[] { canonico }.Concat(formas)) { if (!Tipos.ContainsKey(f)) TiposOrden.Add(f); Tipos[f] = canonico; }
    }

    static Callejero()
    {
        Alias("C/", "C", "CL", "CALLE", "CARRER", "CARRE", "CAL", "CLLE", "CARR");
        Alias("AV", "AVDA", "AVENIDA", "AVINGUDA", "AVGDA", "AVD", "AVG");
        Alias("PG", "PASEO", "PASSEIG", "PSEO", "PSJE", "PASS");
        Alias("PL", "PLAZA", "PLAÇA", "PLACA", "PZA", "PLZ", "PLA", "PLAC");
        Alias("PTGE", "PASAJE", "PASSATGE", "PSJ", "PJE", "PTGE.");
        Alias("CTRA", "CARRETERA", "CRA", "CTRA.", "CARRET");
        Alias("CAMI", "CAMINO", "CAMÍ", "CMNO", "CM");
        Alias("RBLA", "RAMBLA", "RMBLA", "RBL");
        Alias("TRAV", "TRAVESIA", "TRAVESSERA", "TRVA", "TRV");
        Alias("RDA", "RONDA", "RD");
        Alias("BXDA", "BAJADA", "BAIXADA");
        Alias("PUJ", "SUBIDA", "PUJADA");
        Alias("URB", "URBANIZACION", "URBANITZACIO", "URBAT");
        Alias("POL", "POLIGONO", "POLIGON", "PGIND");
        Alias("GV", "G.V.", "GRAN VIA", "GRANVIA");
        Alias("MAS", "MASIA", "MASÍA");
        Alias("PJE", "PARAJE", "PARATGE", "PRAJE");
        Alias("LUGAR", "LLOC");
        Alias("BDA", "BARRIADA", "BARRIO", "BARRI");
        Alias("PZA", "PLACETA");
    }

    static readonly Regex ReArranqueResto = new(@"(?:^|\s)((?:S\s*/?\s*N\b|N[ºO°]\s*\d|\d)[^\s]*.*)$", I);
    static readonly Regex ReArticulo = new(@"^(DE LES|DE LA|DE LOS|DE LAS|DE L|DELS|DEL|DE|D|EL|LA|ELS|LES|LOS|LAS)\s+");
    static readonly Regex RePuntoPegado = new(@"(?<=[A-Za-zÀ-ÿ])\.(?=[A-Za-zÀ-ÿ])");
    static readonly Regex ReCifraPegada = new(@"(?<=[A-Za-zÀ-ÿ\)])(?=\d)");

    static string Limpia(string? texto)
    {
        var t = RePuntoPegado.Replace(texto ?? "", " ");
        t = ReCifraPegada.Replace(t, " ");
        return Regex.Replace(t, @"\s+", " ").Trim();
    }

    static string Norm(string s) => Geo.Norm(s);

    sealed record Via(string Tipo, string Norm, string Oficial);
    static Dictionary<string, List<Via>>? _indice;
    static List<string>? _tiposCallejero;

    static Dictionary<string, List<Via>> Indice()
    {
        if (_indice != null) return _indice;
        var d = new Dictionary<string, List<Via>>();
        var ruta = Path.Combine(Datos.Carpeta, "callejero", "callejero.csv.gz");
        if (!File.Exists(ruta)) return _indice = d;
        using var gz = new GZipStream(File.OpenRead(ruta), CompressionMode.Decompress);
        using var r = new StreamReader(gz, Encoding.UTF8);
        var csv = Datos.LeeCsv(r, ';'); var cab = csv[0];
        int icp = Array.IndexOf(cab, "cp"), ivia = Array.IndexOf(cab, "via"), itipo = Array.IndexOf(cab, "tipo");
        foreach (var f in csv.Skip(1))
        {
            if (f.Length <= Math.Max(icp, Math.Max(ivia, itipo))) continue;
            if (!d.TryGetValue(f[icp], out var l)) d[f[icp]] = l = new();
            l.Add(new Via(f[itipo], Norm(f[ivia]), Legible(f[ivia])));
        }
        return _indice = d;
    }

    /// <summary>Tipos de vía que usa el propio callejero (orden determinista; en Python es un frozenset sin orden).</summary>
    static List<string> TiposDelCallejero() =>
        _tiposCallejero ??= Indice().Values.SelectMany(v => v).Select(v => v.Tipo).Where(t => t.Length > 0).Distinct().OrderBy(t => t, StringComparer.Ordinal).ToList();

    public static bool Disponible() => Indice().Count > 0;

    public static string Legible(string nombreIne)
    {
        var m = Regex.Match(nombreIne.Trim(), @"^(.*?)\s*\(([^)]+)\)\s*$");
        if (!m.Success) return nombreIne.Trim();
        var cuerpo = m.Groups[1].Value.Trim(); var art = m.Groups[2].Value.Trim();
        return art.Length > 0 ? $"{art} {cuerpo}" : cuerpo;
    }

    static string? ReconoceTipo(string cabeza)
    {
        if (cabeza.Length == 0 || cabeza.Length > 8) return null;
        if (Tipos.TryGetValue(cabeza, out var t)) return t;
        var delCall = TiposDelCallejero();
        if (delCall.Contains(cabeza)) return Tipos.TryGetValue(cabeza, out var t2) ? t2 : cabeza;
        foreach (var conocido in TiposOrden.Concat(delCall))
            if (Difflib.Ratio(cabeza, conocido) >= 0.8) return Tipos.TryGetValue(conocido, out var t3) ? t3 : conocido;
        return null;
    }

    public static Partes Partir(string texto)
    {
        var limpio = Limpia(texto);
        if (limpio.Length == 0) return new Partes("", "", "");
        string tipo = ""; var palabras = limpio.Split(' ').ToList();
        foreach (var cuantas in new[] { 2, 1 })
        {
            if (palabras.Count <= cuantas) continue;
            var cabeza = cuantas == 2 ? Norm(string.Join(" ", palabras.Take(2))).Replace(" ", "") : Norm(palabras[0]);
            var cand = ReconoceTipo(cabeza);
            if (cand != null) { tipo = cand; palabras = palabras.Skip(cuantas).ToList(); break; }
        }
        var cuerpo = string.Join(" ", palabras).Trim(' ', ',', '.', '-');
        var m = ReArranqueResto.Match(cuerpo);
        if (m.Success) return new Partes(tipo, cuerpo[..m.Groups[1].Index].Trim(' ', ',', '.', '-'), m.Groups[1].Value.Trim());
        return new Partes(tipo, cuerpo, "");
    }

    static List<Via> Candidatas(IEnumerable<string> cps)
    {
        var vistas = new Dictionary<string, Via>(); var orden = new List<string>(); var idx = Indice();
        foreach (var cp in cps)
            if (idx.TryGetValue(cp.PadLeft(5, '0'), out var l))
                foreach (var v in l) if (vistas.TryAdd(v.Norm, v)) orden.Add(v.Norm);
        return orden.Select(k => vistas[k]).ToList();
    }

    static string SinArticulo(string normalizado) => ReArticulo.Replace(normalizado, "", 1).Trim();

    static List<(string norm, Partes partes, string articulo)> Objetivos(string texto)
    {
        var partes = Partir(texto); var fuera = new List<(string, Partes, string)>();
        var normal = Norm(partes.Nombre);
        if (normal.Length > 0)
        {
            fuera.Add((normal, partes, ""));
            var desnudo = SinArticulo(normal);
            if (desnudo.Length > 0 && desnudo != normal) fuera.Add((desnudo, partes, normal[..(normal.Length - desnudo.Length)].Trim()));
        }
        var entero = Norm(string.Join(" ", new[] { partes.Nombre, partes.Resto }.Where(p => p.Length > 0)));
        if (entero.Length > 0 && entero != normal) fuera.Add((entero, new Partes(partes.Tipo, entero, ""), ""));
        if (partes.Tipo.Length > 0)
        {
            var conTipo = new Partes("", $"{partes.Tipo} {partes.Nombre}".Trim(), partes.Resto);
            fuera.Add((Norm(conTipo.Nombre), conTipo, ""));
        }
        return fuera;
    }

    public static Correccion Corregir(string? domicilio, IEnumerable<string>? cps = null)
    {
        var texto = Regex.Replace((domicilio ?? "").Trim(), @"\s+", " ");
        var lista = cps?.ToList();
        if (texto.Length == 0 || lista == null || lista.Count == 0) return new Correccion(texto, false);
        var candidatas = Candidatas(lista);
        if (candidatas.Count == 0) return new Correccion(texto, false);
        var objetivos = Objetivos(texto).Where(o => o.norm.Length >= 3).ToList();
        if (objetivos.Count == 0) return new Correccion(texto, false);

        (string tipoIne, string oficial, Partes partes, string articulo, string objetivo)? mejor = null; double mejorRatio = 0.0;
        foreach (var (objetivo, partes, articulo) in objetivos)
            foreach (var v in candidatas)
                foreach (var forma in new[] { v.Norm, SinArticulo(v.Norm) }.Distinct())
                {
                    double ratio = Difflib.Ratio(objetivo, forma);
                    if (ratio > mejorRatio) { mejor = (v.Tipo, v.Oficial, partes, articulo, objetivo); mejorRatio = ratio; }
                }
        if (Mejoras.L17_CalleGarabateada)
        {
            var alt = CorrigeGarabato(texto, candidatas);
            if (alt != null && alt.Value.ratio > mejorRatio && alt.Value.ratio >= UmbralGarabato)
                return ConResto(new Correccion(alt.Value.texto, true, alt.Value.oficial, alt.Value.ratio, true), alt.Value.resto);
        }
        if (mejor == null || mejorRatio < Umbral) return new Correccion(texto, false, Parecido: mejorRatio);

        var (tipoIne, oficial, pp, art, _) = mejor.Value;
        var leido = Norm(Partir(texto).Nombre);
        if (art.Length > 0 && !Norm(oficial).StartsWith(art, StringComparison.Ordinal)) oficial = $"{art} {oficial}";
        var tipo = pp.Tipo.Length > 0 ? pp.Tipo : (Tipos.TryGetValue(Norm(tipoIne), out var t) ? t : tipoIne);
        var corregida = new Partes(tipo, oficial, pp.Resto).Unida();
        return ConResto(new Correccion(corregida, true, oficial, mejorRatio, Norm(oficial) != leido), pp.Resto);
    }

    /// <summary>L40: anota qué parte de una dirección validada NO se ha contrastado. El INE solo conoce la calle: el número, el piso y la puerta (<paramref name="resto"/>)
    /// pasan intactos. Sin esto, el sello «validado con el callejero» cubría también un número que nadie miró, y de ahí salen errores silenciosos. Con L40 apagado devuelve la corrección sin tocar.</summary>
    static Correccion ConResto(Correccion c, string resto) =>
        Mejoras.L40_DomicilioCotejado ? c with { Resto = resto, RestoSinContrastar = c.Validada && resto.Length > 0 } : c;

    const double UmbralGarabato = 0.92;
    static readonly Regex ReNumeroCasa = new(@"^(?:S/?N|\d+[A-Za-z]{0,2}\.?)$", I);
    static readonly Regex ReMixta = new(@"^\d[A-Za-zÀ-ÿ]{3,}$");

    static string Compacta(string s) => Regex.Replace(Norm(s), @"[^a-z0-9]", "", RegexOptions.IgnoreCase);

    /// <summary>L17: el OCR pega «C PEREZ I SOLER» como «CPEREZ1SOLER»: la «I» sale como «1» y el nombre queda partido en el primer dígito. Si hay una palabra «1SOLER» (dígito + 3 o más letras
    /// antes del número de portal) se arregla el dígito, se compara sin espacios (también sin la letra inicial pegada del tipo de vía) y solo se acepta con un parecido alto.</summary>
    static (string texto, string oficial, double ratio, string resto)? CorrigeGarabato(string texto, List<Via> candidatas)
    {
        var palabras = Limpia(texto).Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
        if (palabras.Count < 2) return null;
        int ix = palabras.FindIndex(1, p => ReNumeroCasa.IsMatch(p));
        if (ix < 0) ix = palabras.Count;
        var nombre = palabras.Take(ix).ToList();
        if (nombre.Count == 0 || !nombre.Any(p => ReMixta.IsMatch(p))) return null;
        var arreglado = string.Join("", nombre.Select(p => p.Replace('1', 'I').Replace('0', 'O').Replace('5', 'S')));
        var resto = Regex.Replace(string.Join(" ", palabras.Skip(ix)), @"(?<!\w)(\d+)([A-Za-z]{2,3})\b", "$1 $2");   // «62BJ» → «62 BJ»
        var objetivos = new List<string> { Compacta(arreglado) };
        if (arreglado.Length > 4) objetivos.Add(Compacta(arreglado[1..]));
        Via? mejorVia = null; double mejor = 0;
        foreach (var v in candidatas)
            foreach (var forma in new[] { Compacta(v.Norm), Compacta(SinArticulo(v.Norm)) }.Distinct())
                foreach (var o in objetivos)
                {
                    if (o.Length < 5) continue;
                    double r = Difflib.Ratio(o, forma);
                    if (r > mejor) { mejor = r; mejorVia = v; }
                }
        if (mejorVia == null) return null;
        var tipo = Tipos.TryGetValue(Norm(mejorVia.Tipo), out var t) ? t : mejorVia.Tipo;
        return (new Partes(tipo, mejorVia.Oficial, resto).Unida(), mejorVia.Oficial, mejor, resto);
    }

    /// <summary>L9: si la calle (ya validada) existe en un único código postal de entre <paramref name="cps"/>, devuelve ese código; si está en varios o en ninguno, null.</summary>
    public static string? CpDeVia(string? domicilio, IEnumerable<string> cps)
    {
        var texto = Regex.Replace((domicilio ?? "").Trim(), @"\s+", " ");
        var lista = cps.Where(c => c.Length > 0).Distinct().ToList();
        if (texto.Length == 0 || lista.Count < 2) return null;
        var objetivos = Objetivos(texto).Where(o => o.norm.Length >= 3).ToList();
        if (objetivos.Count == 0) return null;
        var porCp = new Dictionary<string, double>();
        foreach (var cp in lista)
        {
            double mejor = 0;
            foreach (var v in Candidatas(new[] { cp }))
                foreach (var forma in new[] { v.Norm, SinArticulo(v.Norm) }.Distinct())
                    foreach (var (obj, _, _) in objetivos) mejor = Math.Max(mejor, Difflib.Ratio(obj, forma));
            porCp[cp] = mejor;
        }
        double max = porCp.Values.Max();
        if (Environment.GetEnvironmentVariable("LECTOR_DEBUG") == "1") Console.Error.WriteLine($"[cpvia] cps={lista.Count} ratios={string.Join(",", porCp.Values.Select(v => v.ToString("0.00")))} umbral={Umbral}");
        if (max < Umbral) return null;
        var buenos = porCp.Where(kv => kv.Value >= max - 0.02).Select(kv => kv.Key).ToList();
        return buenos.Count == 1 ? buenos[0] : null;
    }
}
