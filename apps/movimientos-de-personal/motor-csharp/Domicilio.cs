using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Bloque de DOMICILIO del reverso del DNI/NIE por geometría (port de domicilio.py).</summary>
public static partial class Domicilio
{
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
    static readonly string[] FinBloque = { "lugar de nacimiento", "lugardenacimiento", "lloc de naixement", "llocdenaixement", "place of birth", "placeofbirth", "nacimiento", "naixement", "hijo", "fill", "padres", "pares", "equipo", "equip", "observaciones", "remarks", "issuing authority", "autoridad expedidora", "fecha de emision", "date of issue", "idesp", "num soporte", "numsoporte" };
    static readonly HashSet<string> Paises = new() { "ESP", "ESPAÑA", "ESPANA", "SPAIN", "ESPANYA" };
    static readonly Regex ReEquipo = new(@"^\d{4,5}[A-Z][A-Z0-9]{2,}\z");
    static readonly Regex ReCpPoblacion = new(@"^(\d{5})\s*[,\-]?\s*(.+)$");
    static readonly Regex ReSoloCp = new(@"^\d{5}\z");
    static readonly Regex ReHora = new(@"^\d{1,2}:\d{2}\z");
    static readonly string[] EtiquetasCanon = { "domicilio", "domicili", "address", "adress", "adreca" };
    static readonly Regex RePalabra = new(@"[A-Za-zÀ-ÿ]{4,}");

    static string Normaliza(string t) => Texto.Colapsa(t);

    static string TextoPlano(Pagina pag) => Regex.Replace(Texto.Mayus(Texto.SinAcentos(string.Join(" ", pag.Lineas))), @"\s+", "");

    static readonly string[] DeEmpresa = { "DOMICILIOSOCIAL", "DOMICILISOCIAL", "DOMICILIOFISCAL", "DOMICILIFISCAL", "DOMICILIODELAENTIDAD", "DOMICILIDELAENTITAT", "SEDESOCIAL" };

    /// <summary>
    /// El papel habla del domicilio de una empresa o entidad (certificado bancario, carta de la empresa): su dirección nunca es la de la persona.
    /// L77b: sin esto, la población y el código postal de la sede salían en verde como los del trabajador.
    /// </summary>
    public static bool EsDeEmpresa(Pagina pag)
    {
        var plano = TextoPlano(pag);
        return DeEmpresa.Any(plano.Contains);
    }

    static readonly string[] SenalesDeReverso = { "NACIMIENTO", "NACIWIENTO", "NAIXEMENT", "PLACEOFBIRTH", "HIJOA", "FILLA", "IDESP" };

    /// <summary>
    /// El reverso de un DNI/NIE lleva siempre una banda de lectura mecánica y el lugar de nacimiento; un papel cualquiera que diga «domicilio» o «address»
    /// no. Con una sola de estas señales basta: no se pide que todo se haya leído.
    /// </summary>
    public static bool PareceReversoDeDni(Pagina pag)
    {
        if (pag.Lineas.Any(Mrz.ParecidaAMrz)) return true;
        var plano = TextoPlano(pag);
        return SenalesDeReverso.Any(plano.Contains);
    }

    static bool EsRuido(string texto)
    {
        var t = Normaliza(texto);
        if (t.Length < 2) return true;
        if (Mrz.ParecidaAMrz(t)) return true;
        if (!t.Contains(' ') && ReEquipo.IsMatch(Texto.Mayus(t))) return true;
        if (ReHora.IsMatch(t)) return true;
        if (Paises.Contains(Texto.Mayus(t).TrimEnd('.'))) return true;
        return false;
    }

    static bool CierraBloque(string texto)
    {
        var plano = Normaliza(texto).ToLowerInvariant().Replace("/", " ").Replace(".", "");
        var sin = plano.Replace(" ", "");
        if (Mejoras.L13_Etiquetas) sin = sin.Replace('w', 'm'); // L13: «NACIWIENTO» = «NACIMIENTO»
        if (FinBloque.Any(k => sin.Contains(k.Replace(" ", "")) && (Mejoras.L89_OficinaNoEsDomicilio || !EsRotuloDeLaOficina(k)))) return true;
        return Mejoras.L76b_RestoDeLaEtiqueta && EsEtiquetaDeOtroBloqueMalLeida(Normaliza(texto).ToLowerInvariant());
    }

    /// <summary>L89: los rótulos de la oficina que expide el documento («ISSUING AUTHORITY»): lo que va debajo es una oficina, no la calle de la persona.</summary>
    static bool EsRotuloDeLaOficina(string rotulo) => rotulo is "issuing authority" or "autoridad expedidora";

    static readonly string[] EtiquetasDeOtroBloque = { "lugardenacimiento", "llocdenaixement", "placeofbirth", "hijoade", "filliade", "fillade", "observaciones", "remarks" };

    /// <summary>
    /// L76b: «LUDAR DE MACIMIENTO / LLOC DE NAKEME» (etiqueta de otro bloque con letras mal leídas) no se reconoce por contener la palabra exacta. Cada mitad de una etiqueta
    /// bilingüe se compara con las conocidas; sin esto, quitar el resto de la etiqueta de domicilio dejaba sitio en el bloque (tope de 4 líneas) para la etiqueta siguiente.
    /// </summary>
    static bool EsEtiquetaDeOtroBloqueMalLeida(string texto)
    {
        foreach (var mitad in texto.Split('/'))
        {
            var parte = Regex.Replace(mitad, @"[^a-z0-9]", "");
            if (parte.Length >= 8 && EtiquetasDeOtroBloque.Any(e => Math.Abs(parte.Length - e.Length) <= 4 && Difflib.Ratio(parte, e) >= EtiquetaMalLeidaMinimo)) return true;
        }
        return false;
    }

    const double EtiquetaMalLeidaMinimo = 0.72;

    static string LimpiaProvincia(string texto)
    {
        var limpio = Regex.Replace(Normaliza(texto), @"\s*ESP\s*$", "", I);
        var trozos = limpio.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(t => !t.Any(char.IsDigit)).ToList();
        return trozos.Count > 0 ? string.Join(" ", trozos) : limpio;
    }

    /// <summary>L13: «DOWICILOIDOWIOL» = «DOMICILIO/DOMICILI» pegado y con M leída como W. Se acepta si, cambiando W→M y 0→O, contiene «domicil» con a lo sumo un carácter mal.</summary>
    static bool EsEtiquetaPegada(string palabra)
    {
        var p = palabra.ToLowerInvariant().Replace('w', 'm').Replace('0', 'o').Replace('1', 'i');
        if (p.Contains("domicil")) return true;
        for (int i = 0; i + 7 <= p.Length && i <= 3; i++)
            if (Difflib.Ratio(p.Substring(i, 7), "domicil") >= 0.85) return true;
        return false;
    }

    static bool EsPalabraEtiqueta(string palabra)
    {
        var p = palabra.ToLowerInvariant();
        if (Mejoras.L13_Etiquetas && p.Length >= 7 && EsEtiquetaPegada(p)) return true;
        if (p.StartsWith("domic") && p.Length >= 6) return true;
        foreach (var canon in EtiquetasCanon)
        {
            if (Math.Abs(p.Length - canon.Length) > 3) continue;
            if (p == canon || Difflib.Ratio(p, canon) >= 0.82) return true;
        }
        return false;
    }

    /// <summary>
    /// L76b: la etiqueta bilingüe «DOMICILIO / DOMICILI» sale a veces con una mitad bien leída y la otra rota («DOAUCILID DOMICIL»): la mitad rota no se
    /// reconoce como etiqueta y se quedaba pegada a la calle. Solo se llama cuando la misma línea ya tiene la etiqueta bien leída; se descarta la palabra
    /// larga que se parece a «domicilio» sin llegar a serlo (una calle no se parece a «domicilio» tanto como para pasar de 0,6).
    /// </summary>
    static bool EsRestoDeEtiqueta(string palabra)
    {
        var p = palabra.ToLowerInvariant();
        if (p.Length < 7 || p.Length > 11) return false;
        return Difflib.Ratio(p, "domicilio") >= RestoParecidoMinimo || Difflib.Ratio(p, "domicili") >= RestoParecidoMinimo;
    }

    const double RestoParecidoMinimo = 0.6;

    static (bool tiene, string resto) QuitaEtiqueta(string linea)
    {
        bool encontrada = false;
        var resto = RePalabra.Replace(linea, m =>
        {
            if (EsPalabraEtiqueta(m.Value)) { encontrada = true; return " "; }
            return m.Value;
        });
        if (encontrada && Mejoras.L76b_RestoDeLaEtiqueta) resto = RePalabra.Replace(resto, m => EsRestoDeEtiqueta(m.Value) ? " " : m.Value);
        if (encontrada) resto = Regex.Replace(Normaliza(resto), @"^[\s/:.,\-]+", "");
        return (encontrada, Normaliza(resto));
    }

    public static Dictionary<string, string> ExtraeDeLineas(List<string> lineas, Func<string, bool>? esProvincia = null)
    {
        int? inicio = null; string restoEtiqueta = "";
        for (int i = 0; i < lineas.Count; i++)
        {
            // L83: «ANDRES<PABLO» en la banda MRZ se parece a «ADRESS»: la etiqueta no puede estar en la banda.
            if (Mejoras.L83_EtiquetaNoEnLaBanda && EsDeLaBanda(lineas[i])) continue;
            var (tiene, resto) = QuitaEtiqueta(Normaliza(lineas[i]));
            if (tiene) { inicio = i; restoEtiqueta = resto; break; }
        }
        if (inicio == null) return SinEtiqueta(lineas, esProvincia);

        var bloque = new List<string>();
        if (Mejoras.L88_DniNieNoEsDireccion) restoEtiqueta = QuitaDniNie(restoEtiqueta);
        if (restoEtiqueta.Length > 0 && !EsRuido(restoEtiqueta)) bloque.Add(restoEtiqueta);
        foreach (var linea in lineas.Skip(inicio.Value + 1))
        {
            if (CierraBloque(linea) || Mrz.ParecidaAMrz(Normaliza(linea))) break;
            if (Mejoras.L88_DniNieNoEsDireccion && LlevaDniNie(linea)) break;   // L88: la fila siguiente del certificado («N.I.E.: X-1234567-L») no es de la dirección
            if (EsRuido(linea)) continue;
            bloque.Add(Normaliza(linea));
            if (bloque.Count >= 4) break;
        }
        if (bloque.Count == 0) return Mejoras.L83_EtiquetaNoEnLaBanda ? SinEtiqueta(lineas, esProvincia) : new();   // L83: etiqueta sin nada debajo = no era la etiqueta
        return Reparte(bloque);
    }

    /// <summary>L83: una línea con «&lt;» es de la banda de lectura mecánica (o un trozo de ella): ninguna etiqueta se imprime con ese carácter.</summary>
    static bool EsDeLaBanda(string linea) => linea.Contains('<');

    static readonly Regex ReDniNie = new(@"(?:(?<![A-Z])(?:N\.?\s?I\.?\s?E\.?|ETN)\s*:?\s*)?(?<![A-Z0-9])(?:[XYZ][\s\-]?\d{7}|\d{8})[\s\-]?[A-Z](?![A-Z0-9])", RegexOptions.CultureInvariant);

    /// <summary>L88: la línea trae un DNI/NIE completo y con su letra de control buena: es el dato de otro rótulo, no una calle.</summary>
    static bool LlevaDniNie(string texto) => ReDniNie.Matches(Texto.Mayus(texto)).Any(EsDniNieValido);

    /// <summary>L88: lo mismo para lo que quedó pegado a la etiqueta: se quita el DNI/NIE (y su rótulo, si lo lleva) y lo demás sigue.</summary>
    static string QuitaDniNie(string texto) => Normaliza(ReDniNie.Replace(Texto.Mayus(texto), m => EsDniNieValido(m) ? " " : m.Value));

    static bool EsDniNieValido(Match m) => Mrz.ValidDniNie(Regex.Replace(Regex.Replace(m.Value, @"^[^XYZ0-9]*(?:N\.?\s?I\.?\s?E\.?|ETN)?[\s:]*", ""), @"[\s\-]", ""));

    static Dictionary<string, string> SinEtiqueta(List<string> lineas, Func<string, bool>? esProvincia)
    {
        int? ancla = null;
        for (int i = 0; i < lineas.Count; i++)
        {
            var plano = Normaliza(lineas[i]).ToLowerInvariant().Replace(" ", "");
            if (Mejoras.L13_Etiquetas) plano = plano.Replace('w', 'm');
            if (new[] { "lugardenacimiento", "llocdenaixement", "placeofbirth", "nacimiento", "naixement" }.Any(k => plano.Contains(k.Replace(" ", "")))) { ancla = i; break; }
        }
        // L76: en el reverso de la TIE la dirección va DEBAJO del lugar de nacimiento, y justo encima de él va «fecha de emisión + lugar» pegados
        // («23072024BARCELONA»). Esa línea delata la TIE aunque el OCR haya roto las etiquetas (si no, «FECHE DE EMISION» se tomaba por calle).
        int? fechaLugar = Mejoras.L76_TieDomicilioDebajo ? lineas.Select((l, i) => (l, i)).Where(t => EsFechaYLugar(Normaliza(t.l))).Select(t => (int?)t.i).FirstOrDefault() : null;
        if (fechaLugar != null && (ancla == null || fechaLugar < ancla)) return HaciaAbajo(lineas, DespuesDelLugarDeNacimiento(lineas, fechaLugar.Value), esProvincia);
        if (ancla == null) return new();

        var bloque = new List<string>(); bool filiacion = false;
        for (int j = ancla.Value - 1; j > Math.Max(-1, ancla.Value - 5); j--)
        {
            var linea = Normaliza(lineas[j]); var plano = linea.ToLowerInvariant();
            if (new[] { "hijo", "fill", "padres", "pares" }.Any(plano.Contains)) { bloque = new(); filiacion = true; break; }
            if (Mrz.ParecidaAMrz(linea)) break;
            if (CierraBloque(linea)) break;
            if (Mejoras.L100_EtiquetaNoEsCalle && QuitaEtiqueta(linea).tiene) break;   // L100: la etiqueta del domicilio abre el bloque; si no tenía nada debajo, ni ella ni lo de encima son la dirección
            if (EsRuido(linea)) continue;
            bloque.Insert(0, linea);
        }
        if (bloque.Count >= 2) return Reparte(bloque);
        if (filiacion) return new();
        return HaciaAbajo(lineas, ancla.Value + 2, esProvincia);
    }

    static readonly Regex ReFechaYLugar = new(@"^(\d{2})(\d{2})(\d{4})\s*[A-ZÀ-Ÿ]{3,}", I);
    static readonly string[] PalabrasDelRotuloDeLugar = { "birth", "nacim", "naix", "lugar", "lloc", "place", "luoar", "luguar" };

    /// <summary>«23072024BARCELONA»: una fecha completa y válida (dd mm aaaa) con un lugar pegado.</summary>
    static bool EsFechaYLugar(string texto)
    {
        var m = ReFechaYLugar.Match(texto);
        if (!m.Success || Mrz.ParecidaAMrz(texto)) return false;
        int d = int.Parse(m.Groups[1].Value), mes = int.Parse(m.Groups[2].Value), a = int.Parse(m.Groups[3].Value);
        return a is >= 1990 and <= 2100 && mes is >= 1 and <= 12 && d >= 1 && d <= DateTime.DaysInMonth(a, mes);
    }

    /// <summary>La primera línea de la dirección: tras la fecha+lugar vienen la etiqueta del lugar de nacimiento (si el OCR la leyó) y el lugar de nacimiento.</summary>
    static int DespuesDelLugarDeNacimiento(List<string> lineas, int fechaLugar)
    {
        int i = fechaLugar + 1;
        for (int n = 0; n < 2 && i < lineas.Count && PalabrasDelRotuloDeLugar.Any(Normaliza(lineas[i]).ToLowerInvariant().Contains); n++) i++;   // la etiqueta, a veces partida en dos líneas
        // L77c: el lugar de nacimiento se imprime «LUGAR-PAÍS». Si una línea no acaba así y la siguiente (sin cifras: no es la calle) sí, el lugar ocupa dos y la calle empieza después
        if (Mejoras.L77c_LugarEnDosLineas && i + 1 < lineas.Count && !ReLugarConPais.IsMatch(Normaliza(lineas[i])) && ReLugarConPais.IsMatch(Normaliza(lineas[i + 1]))
            && !lineas[i + 1].Any(char.IsDigit)) i++;
        return i + 1;
    }

    static readonly Regex ReLugarConPais = new(@"-\s?[A-Z]{3}\z");

    /// <summary>Lee un bloque de dirección (calle, población, provincia) que empieza en la línea <paramref name="desde"/>.</summary>
    static Dictionary<string, string> HaciaAbajo(List<string> lineas, int desde, Func<string, bool>? esProvincia)
    {
        if (esProvincia == null) return new();
        var bloque = new List<string>();
        foreach (var linea in lineas.Skip(desde))
        {
            var texto = Normaliza(linea);
            if (texto.Length == 0) continue;
            if (CierraBloque(texto) || Mrz.ParecidaAMrz(texto)) break;
            if (EsRuido(texto)) continue;
            bloque.Add(texto);
            if (bloque.Count >= 4) break;
        }
        if (bloque.Count < 3 || !esProvincia(bloque[^1])) return new();
        return Reparte(bloque);
    }

    static Dictionary<string, string> Reparte(List<string> bloque)
    {
        var salida = new Dictionary<string, string>(); var restantes = new List<string>(bloque);
        for (int i = 0; i < restantes.Count; i++)
        {
            var sinEsp = restantes[i].Replace(" ", "");
            if (ReSoloCp.IsMatch(sinEsp))
            {
                int dos = int.Parse(sinEsp[..2]);
                if (dos >= 1 && dos <= 52) { salida["codigo_postal"] = sinEsp; restantes.RemoveAt(i); break; }
            }
        }
        string? poblacion; List<string> calle;
        if (restantes.Count >= 2) { salida["provincia"] = LimpiaProvincia(restantes[^1]); poblacion = restantes[^2]; calle = restantes.Take(restantes.Count - 2).ToList(); }
        else if (restantes.Count == 1) { poblacion = null; calle = restantes; }
        else { poblacion = null; calle = new(); }

        if (!string.IsNullOrEmpty(poblacion))
        {
            var m = ReCpPoblacion.Match(poblacion);
            if (m.Success && int.Parse(m.Groups[1].Value[..2]) is >= 1 and <= 52)
            {
                if (!salida.ContainsKey("codigo_postal")) salida["codigo_postal"] = m.Groups[1].Value;
                poblacion = m.Groups[2].Value;
            }
            salida["poblacion"] = Normaliza(poblacion);
        }
        if (calle.Count > 0) salida["domicilio"] = Normaliza(string.Join(" ", calle));
        return salida.Where(kv => kv.Value.Length > 0).ToDictionary(kv => kv.Key, kv => kv.Value);
    }

    public static Dictionary<string, string> Extrae(Pagina pagina, Func<string, bool>? esProvincia = null) =>
        ExtraeDeLineas(pagina.LineasVisuales(), esProvincia);
}
