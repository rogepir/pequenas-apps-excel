using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Lectores de documentos distintos del DNI (port de documentos.py).</summary>
public static class Documentos
{
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
    static readonly string[] PermisoPistas = { "permiso de conduccion", "permiso deconduccion", "permis de conduire", "driving licence", "conduccion" };
    static readonly Regex MarcaCampo = new(@"^\s*(\d{1,2}[a-e]?)\s*[.\-:]\s*(.*)$");
    static readonly Regex Fecha = new(@"(\d{2})[-/.](\d{2})[-/.](\d{4})");

    static string Lower(string s) => s.ToLowerInvariant();

    public static bool EsPermisoConduccion(IEnumerable<string> lines)
    {
        if (Mejoras.L37_PermisoConduccionAmplio) return PuntosPermisoConduccion(lines.ToList()) >= UmbralPermiso;   // L37
        var texto = Lower(string.Join(" ", lines)).Replace("  ", " ");
        return PermisoPistas.Any(p => texto.Contains(p));
    }

    // ---- L37: detector del permiso de conduccion por VARIAS senales (solo con el interruptor encendido) ----
    // Problema: el detector de antes buscaba cadenas SIN tilde («conduccion») en un texto que conserva la tilde
    // («CONDUCCIÓN»), asi que el rotulo de la cabecera nunca encajaba; y el reverso no lleva ese rotulo.
    // Ahora se suman puntos por senales fijas de la tarjeta y se exige un umbral; una palabra suelta no basta.
    const int UmbralPermiso = 3;
    const int LineasTarjetaCorta = 40;      // una tarjeta fotografiada da pocas lineas; mas = documento largo que la menciona
    const int LongMaxLineaTitulo = 60;      // letras de la linea de cabecera («PERMISO DE CONDUCCION REINO DE ESPANA» ocupa unas 32)
    const int LineasMaxAproximado = 60;     // la busqueda con tolerancia a letras mal leidas solo en paginas cortas
    static readonly string[] L37Titulos = { "permisodeconduccion", "permisdeconduire", "permisdeconduccio", "drivinglicence" };
    static readonly string[] L37Leyenda = { "fechaylugardenacimiento", "fechadeexpedicion", "fechadeexpiracion", "expedidopor", "numerodelpermiso", "validohastael" };
    static readonly HashSet<string> L37Categorias = new() { "AM", "A1", "A2", "B1", "C1", "D1", "BE", "C1E", "CE", "D1E" };   // sin A, B, C, D, DE: son palabras corrientes
    static readonly string[] L37NoUtil = { "solvencia", "antecedentes penales", "delitos de naturaleza sexual", "delitos sexuales", "justificante de registro", "solicitud de tramite", "solicita:" };
    static readonly Regex L37Campo4 = new(@"(?<![0-9A-Za-z])4\s?(?:([ab])\s*[.:]\s*\d{2}\s*[-/. ]\s*\d{2}|(c)\s*[.:]\s*\S{2})", I);   // 4a y 4b llevan fecha; 4c, el organismo
    static readonly Regex L37CampoBasico = new(@"^\s*([1235])\s*[.\-:]\s*\S");
    static readonly Regex L37Columna = new(@"^\s*(9|1[0-2])\s*[.\-:]");
    static readonly Regex L37Inline = new(@"(?<![0-9])\d{1,2}[a-e]?\.\s");

    static string L37Plano(string s) => Regex.Replace(Texto.SinAcentos(s).ToLowerInvariant(), @"[^a-z0-9]", "");

    /// <summary>El rotulo del titulo abre una linea corta (cabecera de la tarjeta); una frase larga que lo menciona
    /// («El trabajador aportara permiso de conduccion…») no cuenta.</summary>
    static bool L37EsLineaTitulo(string linea, bool aproximado)
    {
        var p = L37Plano(linea);
        if (p.Length > LongMaxLineaTitulo) return false;
        return L37Titulos.Any(t => L37Contiene(p.Length > t.Length + 3 ? p[..(t.Length + 3)] : p, t, aproximado));
    }

    /// <summary>La cadena (ya en plano) aparece tal cual o, en paginas cortas, con una o dos letras mal leidas.</summary>
    static bool L37Contiene(string plano, string patron, bool aproximado)
    {
        if (plano.Contains(patron)) return true;
        if (!aproximado) return false;
        for (int i = 0; i + patron.Length <= plano.Length; i++)
            if (Difflib.Ratio(plano.Substring(i, patron.Length), patron) >= 0.85) return true;
        return false;
    }

    /// <summary>Puntos de «parece un permiso de conduccion»: titulo (3 en tarjeta corta, 2 si no), campos 4a/4b/4c
    /// (2 si hay dos o mas), campos 1, 2, 3, 5 (1 si hay tres), leyenda del reverso (2 si hay dos rotulos),
    /// categorias AM, A1, A2, B1, C1, D1, BE, CE… (1 con tres, 2 con cinco), columnas 9 a 12 (1 con tres).
    /// Un documento que huele a nomina, extranjeria o tramite no puntua.</summary>
    public static int PuntosPermisoConduccion(IReadOnlyList<string> lines)
    {
        var texto = Texto.Colapsa(Texto.SinAcentos(string.Join(" ", lines)).ToLowerInvariant());
        if (EsNomina(lines) || EsResolucionExtranjeria(lines)) return 0;
        if (L37NoUtil.Any(texto.Contains) || Regex.IsMatch(texto, @"\bexpone\b")) return 0;
        var plano = L37Plano(texto); bool corta = lines.Count <= LineasTarjetaCorta;
        bool aprox = lines.Count <= LineasMaxAproximado && plano.Length <= 3000;
        int puntos = 0;
        if (lines.Any(l => L37EsLineaTitulo(l, aprox))) puntos += corta ? 3 : 2;
        else if (plano.Contains("conduccion")) puntos += 1;                                   // la palabra suelta ya no basta
        int c4 = L37Campo4.Matches(string.Join(" ", lines)).Select(m => Lower(m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value)).Distinct().Count();
        puntos += c4 >= 2 ? 2 : c4;
        // los campos 1, 2, 3, 5 solos los lleva cualquier lista numerada: solo suman junto a un 4a/4b/4c
        if (c4 >= 1 && lines.Select(l => L37CampoBasico.Match(l)).Where(m => m.Success).Select(m => m.Groups[1].Value).Distinct().Count() >= 3) puntos += 1;
        int ley = L37Leyenda.Count(p => L37Contiene(plano, p, aprox));
        puntos += ley >= 2 ? 2 : ley;
        int cat = lines.SelectMany(l => Regex.Split(l, @"[^A-Za-z0-9]+")).Where(L37Categorias.Contains).Distinct().Count();
        puntos += cat >= 5 ? 2 : cat >= 3 ? 1 : 0;
        if (lines.Select(l => L37Columna.Match(l)).Where(m => m.Success).Select(m => m.Groups[1].Value).Distinct().Count() >= 3) puntos += 1;
        return puntos;
    }

    /// <summary>L37: la leyenda del pie del reverso («1. Apellidos. 2. Nombre. 3. …») se parece a los campos
    /// numerados del anverso y daria apellidos falsos: se descarta (rotulo de leyenda y varios numeros en la linea).</summary>
    static bool L37EsLeyenda(string linea)
    {
        var plano = L37Plano(linea);
        bool rotulo = plano.Contains("apellidos") || plano.Contains("nombre") || L37Leyenda.Any(p => plano.Contains(p)) || plano.Contains("codigos");
        return rotulo && L37Inline.Matches(linea + " ").Count >= 2;
    }

    static Dictionary<string, List<string>> CamposNumerados(IEnumerable<string> lines)
    {
        var campos = new Dictionary<string, List<string>>(); string? actual = null;
        foreach (var l in lines)
        {
            var m = MarcaCampo.Match(l);
            if (m.Success)
            {
                actual = Lower(m.Groups[1].Value);
                if (!campos.ContainsKey(actual)) campos[actual] = new();
                var resto = m.Groups[2].Value.Trim();
                if (resto.Length > 0) campos[actual].Add(resto);
            }
            else if (actual != null) campos[actual].Add(l.Trim());
        }
        return campos;
    }

    static string? LimpiaNombre(string texto)
    {
        var s = Regex.Replace(texto, @"[^A-Za-zÁÉÍÓÚÜÑÀÈÌÒÙÇáéíóúüñàèìòùç' -]", " ");
        s = Texto.Mayus(Texto.Colapsa(s));
        if (s is "ESPANA" or "ESPAÑA" or "E" or "") return null;
        return s.Length >= 2 ? s : null;
    }

    public static Dictionary<string, string> ParsePermisoConduccion(List<string> lines)
    {
        var salida = new Dictionary<string, string>();
        if (!EsPermisoConduccion(lines)) return salida;
        var campos = CamposNumerados(Mejoras.L37_PermisoConduccionAmplio ? lines.Where(l => !L37EsLeyenda(l)).ToList() : lines);
        List<string> Get(string k) => campos.TryGetValue(k, out var v) ? v : new();

        var apellidos = Get("1").Select(LimpiaNombre).Where(n => n != null).Select(n => n!).ToList();
        if (apellidos.Count > 0)
        {
            var partes = string.Join(" ", apellidos).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries);
            salida["primer_apellido"] = partes[0];
            if (partes.Length > 1) salida["segundo_apellido"] = string.Join(" ", partes.Skip(1));
        }
        var nombres = Get("2").Select(LimpiaNombre).Where(n => n != null).Select(n => n!).ToList();
        if (nombres.Count > 0) salida["nombre"] = string.Join(" ", nombres);
        foreach (var t in Get("3"))
        {
            var m = Fecha.Match(t);
            if (m.Success) { salida["fecha_nacimiento"] = $"{m.Groups[1].Value}/{m.Groups[2].Value}/{m.Groups[3].Value}"; break; }
        }
        foreach (var t in Get("5"))
        {
            var cand = Regex.Replace(Texto.Mayus(t), @"[^A-Z0-9]", "");
            if (Mrz.ValidDniNie(cand)) { salida["dni_nie"] = cand; break; }
        }
        return salida;
    }

    static readonly string[] NominaPistas = { "periodo de liquidacion", "período de liquidación", "recibo de salarios", "devengos", "deducciones", "c.c.c.", "c.c.c.s.s", "cotizacion", "cotización", "liquido a percibir", "líquido a percibir", "antiguedad" };

    public static bool EsNomina(IEnumerable<string> lines)
    {
        var texto = Lower(string.Join(" ", lines));
        return NominaPistas.Count(p => texto.Contains(p)) >= 2;
    }

    static readonly string[] ExtranjeriaPistas = { "unidad de tramitacion", "unidaddetramitacion", "expedientes de extranjeria", "expedientesdeextranjeria", "oficina de extranjeria", "extranjeria", "secretaria de estado de migraciones", "gestion migratoria" };
    static readonly Regex ReSolicitante = new(@"solicitante\s*:?\s*(.*)", I);
    static readonly Regex ReNieEtiqueta = new(@"\bN\.?I\.?E\.?\s*:?\s*([XYZ]\d{7}[A-Z])", I);
    static readonly HashSet<string> Particulas = new() { "el", "al", "de", "del", "la", "las", "los", "da", "das", "do", "dos", "van", "von", "der", "den", "ter", "ben", "bin", "abu", "san", "santa", "y", "i", "mac", "mc" };

    public static bool EsResolucionExtranjeria(IEnumerable<string> lines)
    {
        var texto = Lower(string.Join(" ", lines)); var plano = texto.Replace(" ", "");
        if (!ExtranjeriaPistas.Any(p => plano.Contains(p.Replace(" ", "")))) return false;
        return ReSolicitante.IsMatch(texto) || ReNieEtiqueta.IsMatch(texto);
    }

    public static Dictionary<string, string> ParteNombreSolicitante(string completo)
    {
        var piezas = Regex.Split(completo.Trim(), @"\s+").Where(p => p.Length > 0).ToList();
        var salida = new Dictionary<string, string>();
        if (piezas.Count < 2) return salida;
        salida["nombre"] = piezas[0];
        var grupos = new List<string>(); var pendiente = new List<string>();
        foreach (var pieza in piezas.Skip(1))
        {
            pendiente.Add(pieza);
            if (!Particulas.Contains(Lower(pieza))) { grupos.Add(string.Join(" ", pendiente)); pendiente = new(); }
        }
        if (pendiente.Count > 0)
        {
            if (grupos.Count > 0) grupos[^1] = $"{grupos[^1]} {string.Join(" ", pendiente)}";
            else grupos.Add(string.Join(" ", pendiente));
        }
        if (grupos.Count > 0) salida["primer_apellido"] = grupos[0];
        if (grupos.Count > 1) salida["segundo_apellido"] = string.Join(" ", grupos.Skip(1));
        return salida;
    }

    public static Dictionary<string, string> ParseResolucionExtranjeria(List<string> lines)
    {
        var salida = new Dictionary<string, string>();
        for (int i = 0; i < lines.Count; i++)
        {
            var m = ReSolicitante.Match(lines[i]);
            if (!m.Success) continue;
            var cand = m.Groups[1].Value.Trim();
            if (cand.Length == 0 && i + 1 < lines.Count) cand = lines[i + 1].Trim();
            if (cand.Length > 0 && !cand.Any(char.IsDigit))
            {
                foreach (var kv in ParteNombreSolicitante(cand)) salida[kv.Key] = kv.Value;
                break;
            }
        }
        var texto = string.Join(" ", lines);
        var mn = ReNieEtiqueta.Match(texto);
        if (mn.Success && Mrz.ValidDniNie(Texto.Mayus(mn.Groups[1].Value))) salida["dni_nie"] = Texto.Mayus(mn.Groups[1].Value);
        return salida;
    }
}
