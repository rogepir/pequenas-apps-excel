using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Carpeta de los datos de referencia (pgeocode, poblaciones cercanas, callejero, modelos).</summary>
public static class Datos
{
    public static string Carpeta = Path.Combine(AppContext.BaseDirectory, "datos");

    /// <summary>Lector CSV mínimo (RFC 4180) con el separador que se indique.</summary>
    public static List<string[]> LeeCsv(TextReader r, char sep)
    {
        var filas = new List<string[]>(); var campo = new StringBuilder(); var fila = new List<string>();
        bool comillas = false; int c;
        while ((c = r.Read()) != -1)
        {
            char ch = (char)c;
            if (comillas)
            {
                if (ch == '"') { if (r.Peek() == '"') { campo.Append('"'); r.Read(); } else comillas = false; }
                else campo.Append(ch);
            }
            else if (ch == '"') comillas = true;
            else if (ch == sep) { fila.Add(campo.ToString()); campo.Clear(); }
            else if (ch == '\r') { }
            else if (ch == '\n') { fila.Add(campo.ToString()); campo.Clear(); filas.Add(fila.ToArray()); fila.Clear(); }
            else campo.Append(ch);
        }
        if (campo.Length > 0 || fila.Count > 0) { fila.Add(campo.ToString()); filas.Add(fila.ToArray()); }
        return filas;
    }
}

/// <summary>Validación de población y provincia contra datos oficiales (port de geo.py).</summary>
public static class Geo
{
    static readonly Dictionary<string, string> ProvAlias = new()
    {
        ["GIPUZKOA"] = "Guipúzcoa", ["BIZKAIA"] = "Vizcaya", ["VIZCAIA"] = "Vizcaya", ["ARABA"] = "Álava", ["ARABA ALAVA"] = "Álava",
        ["ALACANT"] = "Alicante", ["CASTELLO"] = "Castellón", ["ILLES BALEARS"] = "Baleares", ["ILLES BALEAR"] = "Baleares", ["BALEARS"] = "Baleares",
        ["LA CORUNA"] = "A Coruña", ["CORUNA"] = "A Coruña", ["GERONA"] = "Girona", ["LERIDA"] = "Lleida", ["ORENSE"] = "Ourense",
    };

    public static string Norm(string s)
    {
        s = Texto.SinAcentos(s);
        s = Regex.Replace(s, @"[^A-Za-z0-9 ]", " ");
        return Regex.Replace(s, @"\s+", " ").Trim().ToUpperInvariant();
    }

    sealed record Fila(string Cp, string Poblacion, string Provincia, string NPob, string NProv);
    static List<Fila>? _filas;
    static List<(string municipio, string cp)>? _local;
    static List<(string norm, string cp)>? _localNorm;
    static Dictionary<string, string>? _provs, _munis, _locales;

    static List<Fila> Filas()
    {
        if (_filas != null) return _filas;
        using var r = new StreamReader(Path.Combine(Datos.Carpeta, "pgeocode", "ES.txt"), Encoding.UTF8);
        var csv = Datos.LeeCsv(r, ',');
        var cab = csv[0]; int ip = Array.IndexOf(cab, "postal_code"), il = Array.IndexOf(cab, "place_name"), ic = Array.IndexOf(cab, "county_name");
        return _filas = csv.Skip(1).Where(f => f.Length > Math.Max(ip, Math.Max(il, ic))).Select(f => new Fila(f[ip], f[il], f[ic], Norm(f[il]), Norm(f[ic]))).ToList();
    }

    static List<(string municipio, string cp)> Local()
    {
        if (_local != null) return _local;
        var ruta = Path.Combine(Datos.Carpeta, "poblaciones_cercanas", "poblaciones_cercanas.csv");
        if (!File.Exists(ruta)) return _local = new();
        using var r = new StreamReader(ruta, Encoding.UTF8);
        var csv = Datos.LeeCsv(r, ';'); var cab = csv[0];
        int im = Array.IndexOf(cab, "Municipio"), ic = Array.IndexOf(cab, "Código Postal");
        return _local = csv.Skip(1).Where(f => f.Length > Math.Max(im, ic)).Select(f => (f[im], f[ic])).ToList();
    }

    /// <summary>{normalizado: original}, conservando el orden de primera aparición; el último duplicado manda (dict comprehension).</summary>
    static Dictionary<string, string> Mapa(IEnumerable<string> valores)
    {
        var d = new Dictionary<string, string>(); var vistos = new HashSet<string>();
        foreach (var v in valores) { if (v.Length == 0 || !vistos.Add(v)) continue; d[Norm(v)] = v; }
        return d;
    }

    static Dictionary<string, string> Provs() => _provs ??= Mapa(Filas().Select(f => f.Provincia));
    static Dictionary<string, string> Munis() => _munis ??= Mapa(Filas().Select(f => f.Poblacion));
    static Dictionary<string, string> Locales() => _locales ??= Mapa(Local().Select(l => l.municipio));

    public static Dictionary<string, string> PorCp(string? cp)
    {
        var o = new Dictionary<string, string>();
        if (string.IsNullOrEmpty(cp)) return o;
        var buscado = cp.PadLeft(5, '0');
        var f = Filas().FirstOrDefault(x => x.Cp == buscado);
        if (f == null) return o;
        // L41: si la primera fila de ese código es una localidad, el municipio cuando el listado lo garantiza (sin texto leído con el que contrastar).
        var pob = Mejoras.L41_PoblacionEsMunicipio ? MunicipioDeLocalidad(f.Poblacion, null) ?? f.Poblacion : f.Poblacion;
        if (pob.Length > 0) o["poblacion"] = pob;
        if (f.Provincia.Length > 0) o["provincia"] = f.Provincia;
        return o;
    }

    static List<string> CodigosNacional(string poblacion, string? provincia)
    {
        // L41: si la población es el municipio, sus códigos incluyen los de las localidades que dicen pertenecerle; si no, el municipio
        // «parecería» tener un único código (el de una localidad) y CpUnico lo daría por suyo.
        return CodigosDe(FilasDelMunicipio(Norm(poblacion), provincia, Mejoras.L41_PoblacionEsMunicipio));
    }

    public static string? CpUnico(string? poblacion, string? provincia = null)
    {
        if (string.IsNullOrEmpty(poblacion)) return null;
        var np = Norm(poblacion);
        _localNorm ??= Local().Select(l => (Norm(l.municipio), l.cp)).ToList();
        var locales = _localNorm.Where(l => l.norm == np).Select(l => l.cp).Where(c => c.Length > 0).Distinct().OrderBy(c => c, StringComparer.Ordinal).ToList();
        if (locales.Count == 1) return locales[0];
        var cods = CodigosNacional(poblacion, provincia);
        return cods.Count == 1 ? cods[0] : null;
    }

    /// <param name="estricto">L65: solo los códigos del municipio EN esa provincia. Si el municipio no está en ella, o no hay provincia y el nombre existe en
    /// varias, ninguno: no se tira de un municipio homónimo de otra provincia.</param>
    public static List<string> CpsDePoblacion(string? poblacion, string? provincia = null, bool estricto = false)
    {
        if (string.IsNullOrEmpty(poblacion)) return new();
        if (!estricto) return CodigosNacional(poblacion, provincia);
        var filas = FilasDelMunicipio(Norm(poblacion), provincia, Mejoras.L41_PoblacionEsMunicipio, estricto: true);
        return filas.Select(f => f.NProv).Distinct().Count() > 1 ? new() : CodigosDe(filas);
    }

    public static (string? nombre, bool validada) NormalizaProvincia(string? texto)
    {
        if (string.IsNullOrEmpty(texto)) return (null, false);
        var n = Norm(texto); var provs = Provs();
        if (provs.TryGetValue(n, out var p)) return (p, true);
        if (ProvAlias.TryGetValue(n, out var a)) return (a, true);
        foreach (var kv in ProvAlias) if (kv.Key.Length >= 5 && n.Contains(kv.Key)) return (kv.Value, true);
        // L39: el fragmento corto vale en los dos sentidos. «n.Contains(kv.Key)» ya obliga a que n tenga 4 letras,
        // pero «kv.Key.Contains(n)» no obligaba a nada: una «a» suelta está dentro de «barcelona».
        bool corta = Mejoras.L39_ProvinciaNoPorFragmento && n.Length < 4;
        foreach (var kv in provs) if (kv.Key.Length >= 4 && (n.Contains(kv.Key) || (!corta && kv.Key.Contains(n)))) return (kv.Value, true);
        var cerca = Difflib.MejorParecida(n, provs.Keys, 0.84);
        if (cerca != null) return (provs[cerca], true);
        return (texto, false);
    }

    public static (string? nombre, bool validada) NormalizaPoblacion(string? texto)
    {
        if (string.IsNullOrEmpty(texto)) return (null, false);
        var n = Norm(texto); var locales = Locales();
        if (locales.TryGetValue(n, out var l)) return (l, true);
        var munis = Munis();
        if (munis.TryGetValue(n, out var m)) return (AlMunicipio(m, n), true);
        if (Mejoras.L41_PoblacionEsMunicipio && MunicipioExacto(n) is { } muni) return (muni, true);
        var cerca = Difflib.MejorParecida(n, munis.Keys, 0.86);
        if (cerca != null) return (AlMunicipio(munis[cerca], n), true);
        var cercaLocal = Difflib.MejorParecida(n, locales.Keys, 0.86);
        if (cercaLocal != null) return (locales[cercaLocal], true);
        return (texto, false);
    }

    // ================= L41: la población es el MUNICIPIO, no la localidad =================
    // El listado de códigos postales (pgeocode) trae, para algunos municipios, solo sus localidades con el formato
    // «Localidad (Municipio)» o «Localidad (Municipio, Artículo)». Lo que valida entonces es una localidad. En un contrato
    // va el municipio. El listado NO dice qué paréntesis es un municipio (a veces es una parroquia, una partida o una
    // urbanización), así que el municipio solo se devuelve con pruebas; si no las hay, se deja lo de hoy.

    static readonly Regex ReGrupo = new(@"\(([^)]*)\)", RegexOptions.CultureInvariant);
    static readonly Regex ReGrupoSimple = new(@"^[\p{L}' ]+(, ?[\p{L}']+)?$", RegexOptions.CultureInvariant);
    const int ProvinciasGenericas = 3;      // un nombre que sale en 3 o más provincias («Santa Maria», «Urbanizacion») no es un municipio
    const double UmbralMunicipio = 0.86;    // el mismo parecido que el resto de validaciones difusas de este archivo

    /// <summary>Artículos que el INE deja detrás de la coma: «Coruña, A», «Palmas de Gran Canaria, Las», «Hospitalet de Llobregat, L'».</summary>
    static readonly HashSet<string> Articulos = new() { "A", "O", "AS", "OS", "LA", "LAS", "EL", "LOS", "LES", "ELS", "L", "LO", "ES", "SA", "SES" };

    /// <summary>Lo que va entre paréntesis y NO es un municipio (descriptores del listado). Normalizados.</summary>
    static readonly HashSet<string> NoMunicipio = new()
    {
        "PARTIDA", "URBANIZACION", "URBANITZACIO", "FINCA", "CASCO URBANO", "CAPITAL MUNICIPAL", "CAPITAL", "LUGAR", "NUCLEO", "CENTRO MILITAR",
        "PUEBLO", "POBLADO", "ESTACION", "CARRETERA", "POLIGONO INDUSTRIAL", "CASERIO", "ZONA", "MONASTERIO", "PLAYA", "PLATJA", "GRANJA", "CAMPING",
        "VEREDA", "CAMINO", "CAMI", "DISEMINADO", "BARRIO", "BARRIADA", "ALDEA", "MASIA", "CASA", "GRUPO", "PARAJE", "EDIFICIO", "SECTOR",
        "MUNICIPIO", "BALNEARIO", "SANTUARIO", "VIVIENDAS", "DEHESA", "CANTERAS", "ESCALERAS", "CRECIENTE", "MALLORCA", "MENORCA", "RIO",
        "LA", "EL", "LAS", "LOS", "LES", "ELS", "SES",
    };

    sealed class IndiceGeo
    {
        public readonly Dictionary<string, Dictionary<string, string>> Propios = new();         // provincia → {nombre normalizado: texto} de las filas SIN paréntesis
        public readonly Dictionary<string, HashSet<string>> Cabezas = new();                    // provincia → nombres que son localidad de otro sitio («Moreda (Aller)»)
        public readonly Dictionary<string, HashSet<string>> ProvinciasDeGrupo = new();          // paréntesis normalizado → provincias donde sale
        public readonly Dictionary<string, HashSet<string>> ProvinciasDeLugar = new();          // texto de una fila de localidad → su provincia
        public readonly Dictionary<string, List<Fila>> PorGrupo = new();                        // municipio (paréntesis aceptable) → sus filas
        public readonly Dictionary<string, Dictionary<string, int>> Exactos = new();            // forma normalizada de un municipio → {texto: filas}

        public bool EsFiable(string n, string prov) =>
            ProvinciasDeGrupo.TryGetValue(n, out var p) && p.Count < ProvinciasGenericas
            && !(Cabezas.TryGetValue(prov, out var c) && c.Contains(n));

        public string? PropioDe(string prov, string n) =>
            Propios.TryGetValue(prov, out var d) && d.TryGetValue(n, out var t) ? t : null;

        /// <summary>Texto con el que el propio listado escribe ese municipio en esa provincia (en cualquiera de sus dos órdenes), si tiene fila propia.</summary>
        public string? OficialDe(string prov, string grupo, string n)
        {
            var antepuesta = FormaAntepuesta(grupo);
            return PropioDe(prov, n) ?? (antepuesta == null ? null : PropioDe(prov, antepuesta));
        }
    }

    static IndiceGeo? _indiceGeo;
    static IndiceGeo IndiceMunicipios()
    {
        if (_indiceGeo != null) return _indiceGeo;
        var idx = new IndiceGeo();
        foreach (var f in Filas()) RegistraFila(idx, f);
        foreach (var f in Filas()) RegistraGrupos(idx, f);
        return _indiceGeo = idx;
    }

    static List<string> GruposDe(string lugar) =>
        ReGrupo.Matches(lugar).Select(m => m.Groups[1].Value.Trim()).Where(g => g.Length > 0).ToList();

    static void RegistraFila(IndiceGeo idx, Fila f)
    {
        var grupos = GruposDe(f.Poblacion);
        if (grupos.Count == 0)
        {
            if (!idx.Propios.TryGetValue(f.NProv, out var d)) idx.Propios[f.NProv] = d = new();
            d.TryAdd(f.NPob, f.Poblacion);
            return;
        }
        idx.ProvinciasDeLugar.TryAdd(f.Poblacion, new()); idx.ProvinciasDeLugar[f.Poblacion].Add(f.NProv);
        foreach (var g in grupos)
        {
            var n = Norm(g);
            if (!idx.ProvinciasDeGrupo.TryGetValue(n, out var p)) idx.ProvinciasDeGrupo[n] = p = new();
            p.Add(f.NProv);
        }
        // Una cabeza es «localidad de otro sitio» cuando su primer paréntesis con forma de municipio es otro nombre; «Elche (Partida)» no lo es.
        var cabeza = Norm(f.Poblacion[..f.Poblacion.IndexOf('(')]);
        var primero = grupos.Select(ClaveGrupo).FirstOrDefault(n => n != null);
        if (cabeza.Length == 0 || primero == null || cabeza == primero) return;
        if (!idx.Cabezas.TryGetValue(f.NProv, out var c)) idx.Cabezas[f.NProv] = c = new();
        c.Add(cabeza);
    }

    static void RegistraGrupos(IndiceGeo idx, Fila f)
    {
        foreach (var g in GruposDe(f.Poblacion))
        {
            var n = ClaveGrupo(g);
            if (n == null || !idx.EsFiable(n, f.NProv)) continue;
            if (!idx.PorGrupo.TryGetValue(n, out var filas)) idx.PorGrupo[n] = filas = new();
            filas.Add(f);
            var oficial = idx.OficialDe(f.NProv, g, n) ?? g;
            foreach (var forma in new[] { n, FormaAntepuesta(g) }.Where(x => x != null).Distinct())
            {
                if (!idx.Exactos.TryGetValue(forma!, out var textos)) idx.Exactos[forma!] = textos = new();
                textos[oficial] = textos.GetValueOrDefault(oficial) + 1;
            }
        }
    }

    /// <summary>Nombre normalizado de un paréntesis si TIENE FORMA de municipio (letras, y como mucho «, Artículo»); null si no.</summary>
    static string? ClaveGrupo(string g)
    {
        if (g.Length < 3 || g.IndexOfAny(new[] { 'ª', 'º' }) >= 0 || !ReGrupoSimple.IsMatch(g)) return null;
        var coma = g.IndexOf(',');
        if (coma >= 0 && !Articulos.Contains(Norm(g[(coma + 1)..]))) return null;
        var n = Norm(g);
        return n.Length < 3 || NoMunicipio.Contains(n) || n.StartsWith("VER ", StringComparison.Ordinal) ? null : n;
    }

    /// <summary>«Franqueses Del Valles, Les» → «LES FRANQUESES DEL VALLES» (como lo escribe el DNI); null si no lleva artículo detrás de la coma.</summary>
    static string? FormaAntepuesta(string g)
    {
        var coma = g.IndexOf(',');
        return coma < 0 ? null : Norm($"{g[(coma + 1)..].Trim()} {g[..coma].Trim()}");
    }

    static bool Corrobora(string nTexto, string grupo) =>
        new[] { Norm(grupo), FormaAntepuesta(grupo) }.Any(x => x != null && Difflib.Ratio(x, nTexto) >= UmbralMunicipio);

    /// <summary>
    /// L41: municipio de una fila de localidad, o null si no se puede sacar de forma fiable (entonces se deja lo de hoy). Dos pruebas:
    /// (1) el texto leído del documento se parece a ese paréntesis: el DNI imprime el municipio, así que el propio documento lo confirma;
    /// (2) ese paréntesis es además una fila propia del listado en esa provincia. Con varios paréntesis posibles y ninguna prueba, null.
    /// </summary>
    static string? MunicipioDeLocalidad(string lugar, string? nTexto)
    {
        if (!lugar.Contains('(')) return null;
        var idx = IndiceMunicipios();
        if (!idx.ProvinciasDeLugar.TryGetValue(lugar, out var provs)) return null;
        string? res = null;
        foreach (var prov in provs)
        {
            var m = MunicipioEnProvincia(idx, lugar, prov, nTexto);
            if (m == null || (res != null && res != m)) return null;
            res = m;
        }
        return res;
    }

    static string? MunicipioEnProvincia(IndiceGeo idx, string lugar, string prov, string? nTexto)
    {
        var cand = new List<(string texto, string n)>();
        foreach (var g in GruposDe(lugar))
        {
            var n = ClaveGrupo(g);
            if (n != null && idx.EsFiable(n, prov)) cand.Add((g, n));
        }
        if (nTexto != null)
        {
            var corr = cand.Where(c => Corrobora(nTexto, c.texto)).ToList();
            if (corr.Count == 1) return idx.OficialDe(prov, corr[0].texto, corr[0].n) ?? corr[0].texto;
        }
        var propios = cand.Where(c => idx.OficialDe(prov, c.texto, c.n) != null).ToList();
        return propios.Count == 1 ? idx.OficialDe(prov, propios[0].texto, propios[0].n) : null;
    }

    /// <summary>L41: un municipio que el listado solo trae dentro de paréntesis de localidades, escrito igual que el texto leído. Validación exacta, sin difuso.</summary>
    static string? MunicipioExacto(string nTexto)
    {
        if (!IndiceMunicipios().Exactos.TryGetValue(nTexto, out var textos)) return null;
        return textos.OrderByDescending(kv => kv.Value).ThenBy(kv => kv.Key, StringComparer.Ordinal).First().Key;
    }

    /// <summary>L41: si lo que validó es una fila de localidad, el municipio; si no hay forma fiable, lo mismo que hoy.</summary>
    static string AlMunicipio(string lugar, string nTexto) =>
        Mejoras.L41_PoblacionEsMunicipio ? MunicipioDeLocalidad(lugar, nTexto) ?? lugar : lugar;

    /// <summary>Filas de un municipio: las que se llaman así y, si se pide, las localidades que dicen pertenecerle (L41/L42).</summary>
    static List<Fila> FilasDelMunicipio(string np, string? provincia, bool conLocalidades, bool estricto = false)
    {
        var filas = Filas().Where(f => f.NPob == np).ToList();
        if (conLocalidades && IndiceMunicipios().PorGrupo.TryGetValue(np, out var locs)) filas = filas.Union(locs).ToList();
        // L65: un listado pone «L'Hospitalet de Llobregat» y el otro «Hospitalet de Llobregat, L'»: es el mismo municipio.
        if (filas.Count == 0 && Mejoras.L65_CpDeOtroPapel && ArticuloAlFinal(np) is { } alReves) return FilasDelMunicipio(alReves, provincia, conLocalidades, estricto);
        if (string.IsNullOrEmpty(provincia)) return filas;
        var nv = Norm(provincia);
        var por = filas.Where(f => f.NProv == nv).ToList();
        if (por.Count > 0) return por;
        // Estricto (L42): si la provincia es una del listado y el municipio no está en ella, no se tira de un municipio homónimo de otra provincia.
        return estricto && IndiceMunicipios().Propios.ContainsKey(nv) ? new() : filas;
    }

    /// <summary>«L HOSPITALET DE X» → «HOSPITALET DE X L» (nombres ya normalizados); null si no empieza por artículo.</summary>
    static string? ArticuloAlFinal(string np)
    {
        var m = Regex.Match(np, "^(L|LA|EL|ELS|LES|LAS|LOS|SA|SES|ES|A|O|AS|OS) (.{3,})$", RegexOptions.CultureInvariant);
        return m.Success && !m.Groups[2].Value.EndsWith(" " + m.Groups[1].Value, StringComparison.Ordinal) ? $"{m.Groups[2].Value} {m.Groups[1].Value}" : null;
    }

    static List<string> CodigosDe(List<Fila> filas) =>
        filas.Select(f => f.Cp).Where(c => c.Length > 0).Distinct().OrderBy(c => c, StringComparer.Ordinal).ToList();

    // ================= L42: código postal por combinación de datos =================
    // Qué se puede saber con lo que hay en datos/ (medido en el banco de pruebas): el callejero solo cubre las provincias de Barcelona (384 de 398 códigos)
    // y Girona (230 de 248) y un único código de Tarragona. Fuera de ahí NO hay calle que consultar. Dentro, una calle es única en el 88-99 % de los
    // casos entre los códigos de los municipios grandes (los únicos con varios códigos: 10 en Barcelona, 1 en Girona).

    /// <summary>Un código postal deducido y de dónde sale. Nunca se da por cierto: la app lo marca a revisar (L34).</summary>
    public sealed record CpDeducido(string Cp, string Via, string Explicacion);

    const double MaxSinCallejeroMunicipio = 1.0 / 3;   // de los códigos de un municipio, como mucho un tercio puede faltar en el callejero
    const double MaxSinCallejeroProvincia = 0.10;      // en una provincia entera, como mucho el 10 %

    static HashSet<string>? _cpsCallejero;
    static HashSet<string> CpsConCallejero()
    {
        if (_cpsCallejero != null) return _cpsCallejero;
        var set = new HashSet<string>(); var ruta = Path.Combine(Datos.Carpeta, "callejero", "callejero.csv.gz");
        if (!File.Exists(ruta)) return _cpsCallejero = set;
        using var gz = new GZipStream(File.OpenRead(ruta), CompressionMode.Decompress);
        using var r = new StreamReader(gz, Encoding.UTF8);
        int icp = Array.IndexOf((r.ReadLine() ?? "").Split(';'), "cp");
        if (icp < 0) return _cpsCallejero = set;
        string? linea;
        while ((linea = r.ReadLine()) != null) { var c = linea.Split(';'); if (c.Length > icp && c[icp].Length > 0) set.Add(c[icp].PadLeft(5, '0')); }
        return _cpsCallejero = set;
    }

    /// <summary>
    /// L42: deduce el código postal cuando el municipio tiene varios, combinando con la calle (y la localidad, si se conoce).
    /// Devuelve null si no hay un único código posible. NO consulta el callejero fuera de los municipios que cubre bien.
    /// Sin municipio leído (<paramref name="poblacion"/> vacía) prueba calle + provincia, con exigencia doble.
    /// </summary>
    public static CpDeducido? CpPorCombinacion(string? poblacion, string? provincia, string? domicilio, string? localidad = null)
    {
        if (!Mejoras.L42_CpPorCombinacion) return null;
        if (string.IsNullOrEmpty(poblacion)) return PorProvincia(provincia, domicilio);
        var municipio = poblacion.Contains('(') ? MunicipioDeLocalidad(poblacion, null) : poblacion;
        return municipio == null ? null : PorMunicipio(municipio, provincia, domicilio, localidad);
    }

    static CpDeducido? PorMunicipio(string municipio, string? provincia, string? domicilio, string? localidad)
    {
        var filas = FilasDelMunicipio(Norm(municipio), provincia, true, estricto: true);
        var cps = CodigosDe(filas);
        if (cps.Count == 0) return null;
        if (cps.Count == 1) return new CpDeducido(cps[0], "unico", $"único código postal de {municipio} en el listado oficial");
        var porLocalidad = PorLocalidad(filas, municipio, localidad);
        var porCalle = PorCalle(municipio, cps, domicilio);
        if (porLocalidad != null && porCalle != null && porLocalidad.Cp != porCalle.Cp) return null;   // dos pruebas que se contradicen: ninguna
        return porLocalidad ?? porCalle;
    }

    static CpDeducido? PorLocalidad(List<Fila> filas, string municipio, string? localidad)
    {
        if (string.IsNullOrWhiteSpace(localidad)) return null;
        var nl = Norm(localidad);
        var delLugar = filas.Where(f => f.Poblacion.Contains('(') && Norm(f.Poblacion[..f.Poblacion.IndexOf('(')]) == nl).ToList();
        var cps = CodigosDe(delLugar);
        return cps.Count == 1 ? new CpDeducido(cps[0], "localidad", $"la localidad {localidad.Trim()} solo tiene el código {cps[0]} en {municipio} (listado oficial)") : null;
    }

    static CpDeducido? PorCalle(string municipio, List<string> cps, string? domicilio)
    {
        if (string.IsNullOrWhiteSpace(domicilio) || !Callejero.Disponible()) return null;
        var cubiertos = CpsConCallejero(); var con = cps.Where(cubiertos.Contains).ToList();
        if (con.Count < 2 || (cps.Count - con.Count) > cps.Count * MaxSinCallejeroMunicipio) return null;
        var cp = Callejero.CpDeVia(domicilio, con);
        return cp == null ? null : new CpDeducido(cp, "calle-municipio",
            $"la calle solo existe en el {cp} de los {con.Count} códigos de {municipio} que tiene el callejero oficial del INE");
    }

    static CpDeducido? PorProvincia(string? provincia, string? domicilio)
    {
        if (string.IsNullOrEmpty(provincia) || string.IsNullOrWhiteSpace(domicilio) || !Callejero.Disponible()) return null;
        var nv = Norm(provincia);
        var cps = CodigosDe(Filas().Where(f => f.NProv == nv).ToList());
        var cubiertos = CpsConCallejero(); var con = cps.Where(cubiertos.Contains).ToList();
        if (con.Count < 2 || (cps.Count - con.Count) > cps.Count * MaxSinCallejeroProvincia) return null;
        var cp = Callejero.CpDeVia(domicilio, con);
        if (cp == null) return null;
        var c = Callejero.Corregir(domicilio, new[] { cp });   // sin municipio no se admite una calle «parecida»: tiene que existir tal cual
        return c.Validada && !c.Cambiada ? new CpDeducido(cp, "calle-provincia",
            $"la calle solo existe en el {cp} de los {con.Count} códigos de {provincia} que tiene el callejero oficial del INE (sin municipio leído)") : null;
    }
}
