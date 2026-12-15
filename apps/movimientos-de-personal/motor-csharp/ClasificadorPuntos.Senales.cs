using System.Text.RegularExpressions;

namespace Lector.Core;

// L50 · clasificador por puntos, EN SOMBRA. Parte 3 de 3: las senales y su peso (identificadores E01..E82 del diseno).
// Escala de pesos: 10 = estructural con digitos de control · 5-8 = dato con control propio · 3-4 = frase distintiva o pareja de pistas ·
// 1-2 = palabra suelta o geometria. Una frase en la cabecera pesa x1,5 frente al cuerpo. Una MRZ o un IBAN que cuadran por sus
// digitos son casi imposibles de acertar por azar (1/97 un IBAN, 1/23 la letra del DNI), por eso pesan mucho; una palabra la
// puede llevar cualquier papel, por eso casi nada.

public static partial class ClasificadorPuntos
{
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
    const int LineasPaginaCorta = 35, LineasSms = 25, LongMaxLineaTitulo = 60, MarcadoresPermiso = 4;
    const double CuerpoSobreCabecera = 1.5;

    // ---- familias de palabras. Las de DNI, banco, SS, nomina y no-util salen de Clasificador/Documentos (que las tienen privadas), con las
    //      correcciones del diseno: fuera «ing», «cuenta» y «certifica» del banco (suben solas en un texto largo).
    static readonly Familia RotulosAnverso = new("apellidos", "surnames", "cognoms", "nombre", "given name", "forenames", "sexo", "nacionalidad", "nationality",
        "fecha de nacimiento", "date of birth", "validez", "validity", "numero de soporte", "num soporte", "support number");
    static readonly Familia RotulosReverso = new("domicilio", "domicili", "lugar de nacimiento", "lloc de naixement", "hijo a de", "fill a de", "equipo", "equip");
    static readonly Familia TituloDni = new("documento nacional", "identidad", "identitat", "reino de espana", "identity card", "permiso de residencia", "tarjeta de identidad",
        "tarjeta de residencia", "residence card", "numero de identidad de extranjero", "personal number", "surnames", "forenames", "tipo de permiso", "type of permit", "validez tarjeta", "card expiry");
    static readonly Familia TituloPermiso = new("permiso de conduccion", "permis de conduire", "permis de conduccio", "driving licence", "driving license");
    static readonly Familia BancoDuro = new("banco", "bank", "titularidad", "swift", "bic", "iban", "caixa", "santander", "bbva", "sabadell", "bankinter", "caixabank", "unicaja", "abanca", "ibercaja", "kutxabank", "cajamar", "openbank");
    static readonly Familia TituloBanco = new("certificado de titularidad", "certificat de titularitat", "certificado bancario", "certificat bancari", "titularidad de la cuenta");
    static readonly Familia AppBanco = new("saldo", "movimientos", "copiar");
    static readonly Familia PistasSs = new("seguridad social", "afiliaci*", "tesoreria", "tgss", "vida laboral", "n a f");
    static readonly Familia Sanitaria = new("tarjeta sanitaria", "targeta sanitaria", "sistema nacional de salud", "sanitaria", "sanitari", "salut");
    static readonly Familia PistasNomina = new("periodo de liquidacion", "recibo de salarios", "devengos", "deducciones", "c c c", "cotizacion", "liquido a percibir", "antiguedad");
    static readonly Familia Empadronamiento = new("empadron*", "padron municipal");
    static readonly Familia Extranjeria = new("unidad de tramitacion", "expedientes de extranjeria", "oficina de extranjeria", "extranjeria", "secretaria de estado de migraciones", "gestion migratoria");
    static readonly Familia NoUtil = new("solvencia", "antecedentes penales", "delitos de naturaleza sexual", "delitos sexuales", "justificante de registro", "solicitud de tramite", "expone", "solicita!");

    static readonly Regex ReIban = new(@"ES\s?\d{2}[\s-]?(?:\d{4}[\s-]?){5}");
    static readonly Regex ReNussSuelto = new(@"(?<!\d)\d{2}[\s/\-.]?\d{8}[\s/\-.]?\d{2}(?!\d)");
    static readonly Regex ReDniEnTexto = new(@"[XYZ]\d{7}[A-Z]|\d{8}[A-Z]");
    static readonly Regex ReNieEtiqueta = new(@"\bN\.?I\.?E\.?\s*:?\s*([XYZ]\d{7}[A-Z])", I);
    static readonly Regex ReSolicitante = new(@"\bsolicitante\b", I);
    static readonly Regex ReCodigo = new(@"\bcodigo\b(?! postal)", I);
    static readonly Regex MarcaInicio = new(@"^\s*(\d{1,2}[a-e]?)\s*[.\-:]\s*(.*)$");
    static readonly Regex Campo4 = new(@"(?<![0-9A-Za-z])4\s?(?:([ab])\s*[.:]\s*\d{2}\s*[-/. ]\s*\d{2}|(c)\s*[.:]\s*\S{2})", I);
    static readonly HashSet<string> MarcadoresDelPermiso = new() { "1", "2", "3", "4a", "4b", "4c", "5", "9" };

    /// <summary>Una frase distintiva: sola o en cabecera. Devuelve si estaba.</summary>
    static bool Frase(ContextoPagina c, Acumulador a, string id, string tipo, Familia f, double cuerpo, double cabecera, bool dura = false)
    {
        if (f.Hay(c.Cabecera)) { a.Suma(id, tipo, cabecera, dura, true); return true; }
        if (f.Hay(c.Todo)) { a.Suma(id, tipo, cuerpo, dura); return true; }
        return false;
    }

    // ------------------------------------------------------------------ MRZ (E01-E04)
    static void SenalesMrz(ContextoPagina c, Acumulador a)
    {
        var lineas = c.Lineas;
        var largos = lineas.Where(Mrz.ParecidaAMrz).Select(l => Regex.Replace(Texto.Mayus(l), @"\s+", "").Length).ToList();
        if (largos.Count == 0) return;   // sin lineas con forma de MRZ no hay nada que parsear (ahorra el tiempo de las reparaciones)
        bool validada = false;
        if (largos.Count >= 2)   // la TD1 y el visado necesitan al menos dos lineas
        {
            var td1 = Td1(lineas);
            if (td1 != null) { a.Suma("E01", Clasificador.DniReverso, td1.Reparada ? 8 : 10, true); validada = true; }
            if (Mrz.ParseaVisado(lineas) != null) { a.Suma("E03", Visado, 10, true); validada = true; }
        }
        if (MrzTd3.Parsea(lineas) != null) { a.Suma("E02", Pasaporte, 10, true); validada = true; }
        if (!validada) SumaMrzSinValidar(largos, a);
    }

    /// <summary>La TD1 como la lee Mrz.ParseaDesdeTexto, pero sin el visado (que se mira aparte para poder distinguirlos).</summary>
    static MrzResult? Td1(List<string> lineas)
    {
        var l = Mrz.ExtraeLineas(lineas);
        if (l is { Count: > 0 }) { var r = Mrz.ParseaTd1(l); if (Mrz.EsCreible(r)) return r; }
        return Mejoras.L2b_MrzRepara ? MrzRepara.Repara(lineas) : null;
    }

    /// <summary>E04: dos o mas lineas «parecidas a MRZ» sin dato que las valide. Hoy bastan para decidir; aqui pesan 4 y no deciden solas.
    /// Va al tipo que sugiere el largo de las lineas (44 = pasaporte, 36 = visado, 30 = DNI): un pasaporte roto ya no se hace pasar por DNI.</summary>
    static void SumaMrzSinValidar(List<int> largos, Acumulador a)
    {
        if (largos.Count < 2) return;
        int td1 = largos.Count(n => n is >= 28 and <= 33), visado = largos.Count(n => n is >= 34 and <= 38), td3 = largos.Count(n => n is >= 40 and <= 48);
        string tipo = td3 >= 2 ? Pasaporte : visado >= 2 ? Visado : Clasificador.DniReverso;   // lo demas (largos dudosos) se queda como siempre
        a.Suma("E04", tipo, 4);
    }

    // ------------------------------------------------------------------ DNI / NIE (E05-E08)
    static void SenalesDni(ContextoPagina c, Acumulador a)
    {
        a.Suma("E05", Clasificador.DniAnverso, RotulosAnverso.Grado(c.Todo, 4));
        a.Suma("E06", Clasificador.DniReverso, RotulosReverso.Grado(c.Todo, 3));
        Frase(c, a, "E07", Clasificador.DniAnverso, TituloDni, 3, 3 * CuerpoSobreCabecera);
        Frase(c, a, "E07", Clasificador.DniReverso, TituloDni, 3, 3 * CuerpoSobreCabecera);
        // Sin las lineas de la MRZ: el DNI que lleva dentro ya puntua como MRZ (E01) y no es un rotulo del anverso.
        if (c.Lineas.Count <= LineasPaginaCorta && TieneDniConLetraValida(c.Lineas.Where(l => !Mrz.ParecidaAMrz(l)))) a.Suma("E08", Clasificador.DniAnverso, 2);   // 1/23 por azar
    }

    static bool TieneDniConLetraValida(IEnumerable<string> lineas)
    {
        var compacto = Texto.Mayus(string.Join(" ", lineas)).Replace(" ", "");
        return ReDniEnTexto.Matches(compacto).Any(m => Mrz.ValidDniNie(m.Value));
    }

    // ------------------------------------------------------------------ permiso de conduccion (E20-E22)
    static void SenalesPermiso(ContextoPagina c, Acumulador a)
    {
        SenalTituloPermiso(c, a);
        var campos = CamposNumerados(c.Lineas);
        var marcas = campos.Keys.Where(MarcadoresDelPermiso.Contains).ToHashSet();
        foreach (Match m in Campo4.Matches(string.Join(" ", c.Lineas))) marcas.Add("4" + (m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value).ToLowerInvariant());
        // Los campos 1, 2, 3, 5 y 9 los lleva cualquier lista numerada: solo valen junto a un 4a/4b/4c (que es lo que tiene el permiso).
        if (marcas.Overlaps(new[] { "4a", "4b", "4c" }) && marcas.Count >= MarcadoresPermiso) a.Suma("E21", Clasificador.PermisoConduccion, 4, true);
        if (campos.TryGetValue("5", out var cinco) && cinco.Select(t => Regex.Replace(Texto.Mayus(t), @"[^A-Z0-9]", "")).Any(Mrz.ValidDniNie))
            a.Suma("E22", Clasificador.PermisoConduccion, 2, true);
    }

    /// <summary>El titulo cuenta en una linea corta (la cabecera de la tarjeta), no en una frase larga que lo menciona («aportara permiso de conduccion…»).</summary>
    static void SenalTituloPermiso(ContextoPagina c, Acumulador a)
    {
        bool enLineaCorta = c.Lineas.Any(l => { var n = TextoNormal.De(l); return n.Plano.Length <= LongMaxLineaTitulo && TituloPermiso.Hay(n); });
        if (enLineaCorta) { bool cab = TituloPermiso.Hay(c.Cabecera); a.Suma("E20", Clasificador.PermisoConduccion, cab ? 5 : 5 / CuerpoSobreCabecera, false, cab); }
        else if (c.Todo.Plano.Contains("conduccion")) a.Suma("E20", Clasificador.PermisoConduccion, 1);   // la palabra suelta ya no basta
    }

    static Dictionary<string, List<string>> CamposNumerados(IEnumerable<string> lineas)
    {
        var campos = new Dictionary<string, List<string>>(); string? actual = null;
        foreach (var l in lineas)
        {
            var m = MarcaInicio.Match(l);
            if (m.Success)
            {
                actual = m.Groups[1].Value.ToLowerInvariant();
                if (!campos.ContainsKey(actual)) campos[actual] = new();
                if (m.Groups[2].Value.Trim().Length > 0) campos[actual].Add(m.Groups[2].Value.Trim());
            }
            else if (actual != null) campos[actual].Add(l.Trim());
        }
        return campos;
    }

    // ------------------------------------------------------------------ banco (E30-E34)
    static void SenalesBanco(ContextoPagina c, Acumulador a)
    {
        var banco = Clasificador.CertificadoBancario;
        if (Extractor.FindIban(string.Join("\n", c.Lineas)) != null) a.Suma("E30", banco, 5, true);   // mod 97, con cualquier agrupacion
        else if (ReIban.IsMatch(Texto.Mayus(string.Join(" ", c.Lineas)).Replace("-", ""))) a.Suma("E31", banco, 2);   // forma sin validar
        a.Suma("E32", banco, BancoDuro.Grado(c.Todo, 3));
        Frase(c, a, "E33", banco, TituloBanco, 4 / CuerpoSobreCabecera, 4);
        if (c.EsVertical && AppBanco.Hay(c.Todo)) a.Suma("E34", banco, 1);   // captura de la app del banco
    }

    // ------------------------------------------------------------------ Seguridad Social (E40-E43)
    static void SenalesSeguridadSocial(ContextoPagina c, Acumulador a)
    {
        var ss = Clasificador.SeguridadSocial;
        a.Suma("E40", ss, PistasSs.Grado(c.Todo, 4));
        var etiquetado = Extractor.FindNuss(c.Lineas);
        if (Nuss.EsValido(etiquetado)) a.Suma("E41", ss, 8, true);
        else if (HayNussSuelto(c.Lineas)) a.Suma("E42", ss, 4, true);
        Frase(c, a, "E43", ss, Sanitaria, 3, 3);
    }

    /// <summary>12 cifras aisladas con mod 97 correcto y provincia 01-53, aunque no haya etiqueta ni palabra de la Seguridad Social en la pagina.</summary>
    static bool HayNussSuelto(IEnumerable<string> lineas) =>
        ReNussSuelto.Matches(string.Join(" ", lineas)).Select(m => Regex.Replace(m.Value, @"\D", "")).Any(d => Nuss.EsValido(d) && Nuss.ProvinciaPlausible(d));

    // ------------------------------------------------------------------ nomina (E50-E51)
    static void SenalesNomina(ContextoPagina c, Acumulador a)
    {
        int n = PistasNomina.Cuenta(c.Todo);
        if (n == 0) return;
        a.Suma("E50", Clasificador.Nomina, n >= 2 ? 5 + (n - 2) : 1);   // hoy «>= 2» decide solo; una sola pista no es nada
        var t = c.Todo.Plano;
        if (t.Contains("devengos") && t.Contains("deducciones") && t.Contains("liquidoapercibir")) a.Marca("E51", Clasificador.Nomina);   // nomina entera: no suma
    }

    // ------------------------------------------------------------------ el resto (E60, E70, E80-E82)
    static void SenalesOtros(ContextoPagina c, Acumulador a)
    {
        Frase(c, a, "E60", Clasificador.Empadronamiento, Empadronamiento, 3, 3 * CuerpoSobreCabecera);
        SenalExtranjeria(c, a);
        SenalNoUtil(c, a);
        SenalSms(c, a);
    }

    /// <summary>E80: pista de «no util» (solvencia, antecedentes, solicitud…). En cabecera 5; en el cuerpo 3 y +1 por cada otra pista distinta (tope 5):
    /// una solicitud suele traer «expone» y «solicita», y con una sola pista suelta (3) la confianza quedaria en Baja y no se sabria que es un papel que no hace falta.</summary>
    static void SenalNoUtil(ContextoPagina c, Acumulador a)
    {
        if (NoUtil.Hay(c.Cabecera)) { a.Suma("E80", Descartable, 5, false, true); return; }
        int n = NoUtil.Cuenta(c.Todo);
        if (n > 0) a.Suma("E80", Descartable, Math.Min(5, 3 + (n - 1)));
    }

    /// <summary>La misma conjuncion de hoy (pista de extranjeria Y solicitante o NIE etiquetado), ahora graduada.</summary>
    static void SenalExtranjeria(ContextoPagina c, Acumulador a)
    {
        if (!Extranjeria.Hay(c.Todo)) return;
        var tipo = Clasificador.ResolucionExtranjeria;
        a.Suma("E70", tipo, 3);
        var nie = ReNieEtiqueta.Match(string.Join(" ", c.Lineas));
        if (ReSolicitante.IsMatch(c.Todo.Espaciado) || nie.Success) a.Suma("E70b", tipo, 3);
        if (nie.Success && Mrz.ValidDniNie(Texto.Mayus(nie.Groups[1].Value))) a.Suma("E70c", tipo, 2);
    }

    /// <summary>SMS con un codigo de la Seguridad Social: corto, dice «codigo» (no «codigo postal») y no habla de afiliacion. No es un documento.</summary>
    static void SenalSms(ContextoPagina c, Acumulador a)
    {
        if (c.Lineas.Count > LineasSms || !ReCodigo.IsMatch(c.Todo.Espaciado) || c.Todo.Plano.Contains("afili") || !PistasSs.Hay(c.Todo)) return;
        a.Suma("E81", Descartable, 4);
        if (c.EsVertical) a.Suma("E82", Descartable, 1);   // captura de movil: solo suma a un SMS ya detectado
    }

    // ------------------------------------------------------------------ geometria (E09)
    /// <summary>Aspecto de tarjeta (1,45-1,75): 1 punto a los tipos que son tarjeta Y que ya tienen otra evidencia. Nunca decide solo (las fotos llevan margenes).</summary>
    static void SumaAspectoDeTarjeta(ContextoPagina c, Acumulador a)
    {
        if (!c.EsTarjeta) return;
        foreach (var t in new[] { Clasificador.DniAnverso, Clasificador.DniReverso, Clasificador.PermisoConduccion, Clasificador.SeguridadSocial })
            if (a.Total(t) > 0) a.Suma("E09", t, 1);
    }
}
