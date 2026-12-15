using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Bloque de DOMICILIO del reverso del DNI/NIE por geometría (port de domicilio.py).</summary>
public static class Domicilio
{
    const RegexOptions I = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
    static readonly string[] FinBloque = { "lugar de nacimiento", "lugardenacimiento", "lloc de naixement", "llocdenaixement", "place of birth", "placeofbirth", "nacimiento", "naixement", "hijo", "fill", "padres", "pares", "equipo", "equip", "observaciones", "remarks", "fecha de emision", "date of issue", "idesp", "num soporte", "numsoporte" };
    static readonly HashSet<string> Paises = new() { "ESP", "ESPAÑA", "ESPANA", "SPAIN", "ESPANYA" };
    static readonly Regex ReEquipo = new(@"^\d{4,5}[A-Z][A-Z0-9]{2,}\z");
    static readonly Regex ReCpPoblacion = new(@"^(\d{5})\s*[,\-]?\s*(.+)$");
    static readonly Regex ReSoloCp = new(@"^\d{5}\z");
    static readonly Regex ReHora = new(@"^\d{1,2}:\d{2}\z");
    static readonly string[] EtiquetasCanon = { "domicilio", "domicili", "address", "adress", "adreca" };
    static readonly Regex RePalabra = new(@"[A-Za-zÀ-ÿ]{4,}");

    static string Normaliza(string t) => Texto.Colapsa(t);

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
        return FinBloque.Any(k => sin.Contains(k.Replace(" ", "")));
    }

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

    static (bool tiene, string resto) QuitaEtiqueta(string linea)
    {
        bool encontrada = false;
        var resto = RePalabra.Replace(linea, m =>
        {
            if (EsPalabraEtiqueta(m.Value)) { encontrada = true; return " "; }
            return m.Value;
        });
        if (encontrada) resto = Regex.Replace(Normaliza(resto), @"^[\s/:.,\-]+", "");
        return (encontrada, Normaliza(resto));
    }

    public static Dictionary<string, string> ExtraeDeLineas(List<string> lineas, Func<string, bool>? esProvincia = null)
    {
        int? inicio = null; string restoEtiqueta = "";
        for (int i = 0; i < lineas.Count; i++)
        {
            var (tiene, resto) = QuitaEtiqueta(Normaliza(lineas[i]));
            if (tiene) { inicio = i; restoEtiqueta = resto; break; }
        }
        if (inicio == null) return SinEtiqueta(lineas, esProvincia);

        var bloque = new List<string>();
        if (restoEtiqueta.Length > 0 && !EsRuido(restoEtiqueta)) bloque.Add(restoEtiqueta);
        foreach (var linea in lineas.Skip(inicio.Value + 1))
        {
            if (CierraBloque(linea) || Mrz.ParecidaAMrz(Normaliza(linea))) break;
            if (EsRuido(linea)) continue;
            bloque.Add(Normaliza(linea));
            if (bloque.Count >= 4) break;
        }
        return bloque.Count == 0 ? new() : Reparte(bloque);
    }

    static Dictionary<string, string> SinEtiqueta(List<string> lineas, Func<string, bool>? esProvincia)
    {
        int? ancla = null;
        for (int i = 0; i < lineas.Count; i++)
        {
            var plano = Normaliza(lineas[i]).ToLowerInvariant().Replace(" ", "");
            if (Mejoras.L13_Etiquetas) plano = plano.Replace('w', 'm');
            if (new[] { "lugardenacimiento", "llocdenaixement", "placeofbirth", "nacimiento", "naixement" }.Any(k => plano.Contains(k.Replace(" ", "")))) { ancla = i; break; }
        }
        if (ancla == null) return new();

        var bloque = new List<string>(); bool filiacion = false;
        for (int j = ancla.Value - 1; j > Math.Max(-1, ancla.Value - 5); j--)
        {
            var linea = Normaliza(lineas[j]); var plano = linea.ToLowerInvariant();
            if (new[] { "hijo", "fill", "padres", "pares" }.Any(plano.Contains)) { bloque = new(); filiacion = true; break; }
            if (Mrz.ParecidaAMrz(linea)) break;
            if (CierraBloque(linea)) break;
            if (EsRuido(linea)) continue;
            bloque.Insert(0, linea);
        }
        if (bloque.Count >= 2) return Reparte(bloque);
        if (filiacion) return new();
        return HaciaAbajo(lineas, ancla.Value, esProvincia);
    }

    static Dictionary<string, string> HaciaAbajo(List<string> lineas, int ancla, Func<string, bool>? esProvincia)
    {
        if (esProvincia == null) return new();
        var bloque = new List<string>();
        foreach (var linea in lineas.Skip(ancla + 2))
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

    // ====================================================================================================
    // L35 · Volante de empadronamiento del Padró Municipal (catalán o castellano).
    // No es el reverso de un DNI: es una REJILLA de etiqueta y valor (el rótulo va encima del dato) y el OCR
    // devuelve rótulos y valores en líneas separadas, así que por orden de líneas no se emparejan. Aquí se
    // empareja POR GEOMETRÍA con las cajas de la página. Nunca se inventa un código postal: el volante no lo trae.
    // ====================================================================================================

    enum Rotulo { Ninguno, Otro, Tipo, Nombre, Numero, Letra, Bloc, Portal, Escala, Planta, Puerta, Km, CodigoPostal, Municipi }

    // Formas de 4 letras o más: parecido difuso (el OCR ensucia los rótulos). Formas cortas: solo exactas.
    static readonly (Rotulo r, string[] formas)[] Rotulos =
    {
        (Rotulo.Tipo, new[] { "tipus", "tipusdevia", "tipo", "tipodevia" }),
        (Rotulo.Nombre, new[] { "nomdelavia", "nomvia", "nombredelavia", "nombrevia", "nom" }),
        (Rotulo.Numero, new[] { "numero", "numer", "num" }),
        (Rotulo.Letra, new[] { "lletra", "letra" }),
        (Rotulo.Bloc, new[] { "bloc", "bloque" }),
        (Rotulo.Portal, new[] { "portal" }),
        (Rotulo.Escala, new[] { "escala", "escalera", "esc" }),
        (Rotulo.Planta, new[] { "planta", "piso", "pis" }),
        (Rotulo.Puerta, new[] { "porta", "puerta", "pta" }),
        (Rotulo.Km, new[] { "quilometre", "kilometro", "km" }),
        (Rotulo.CodigoPostal, new[] { "codipostal", "codigopostal", "cp" }),
        (Rotulo.Municipi, new[] { "municipi", "municipio" }),
    };

    // Rótulos de la hoja que no son del domicilio: hay que reconocerlos para no tomarlos por un valor.
    static readonly string[] OtrosContiene = { "cadastral", "catastral", "habitatge", "vivienda", "disemin", "padronal", "entitat", "entidad" };
    static readonly string[] OtrosEmpieza = { "rusti", "provinci", "seccio", "referenc", "nucl", "full", "hoja" };

    static readonly HashSet<string> TiposDeVia = new()
    {
        "c", "cl", "calle", "carrer", "av", "avda", "avd", "avgda", "avenida", "avinguda", "pg", "paseo", "passeig", "pl", "pza", "plaza", "placa",
        "ptge", "pasaje", "passatge", "ctra", "carretera", "cami", "camino", "rda", "ronda", "rbla", "rambla", "trav", "travessera", "travesia",
        "urb", "pol", "gv", "lloc", "lugar", "bda", "barri", "barrio", "mas", "masia", "paratge", "paraje",
    };

    static readonly Regex ReCabeceraPadron = new(@"municipal[^-–—]{0,30}[-–—]\s*(?<r>.+)$", I);
    static readonly Regex ReUltimoParentesis = new(@"\(\s*(?<p>[^()]+?)\s*\)?\s*$");
    static readonly Regex ReArticuloSolo = new(@"^(?:l['’]?|la|les|el|els|los|las)$", I);
    static readonly Regex ReNumeroCalle = new(@"^(?:S\s*/?\s*N|\d{1,4}\s?[A-Za-z]{0,2})\z", I);
    static readonly Regex ReSoloNumero = new(@"^\d{1,4}\z");
    static readonly Regex ReLetras3 = new(@"[A-Za-zÀ-ÿ]{3,}");
    static readonly Regex ReComplemento = new(@"^[A-Za-z0-9ºª\-]{1,6}\z");
    const int MinLetrasTopo = 4;   // sobre texto ya delimitado: Geo.Normaliza* acepta cadenas de 1 letra

    static string Clave(string t) =>
        new(Texto.SinAcentos(t).ToLowerInvariant().Where(char.IsAsciiLetter).ToArray());

    static int Letras(string t) => t.Count(char.IsLetter);

    static bool Parece(string clave, string forma)
    {
        if (forma.Length < 4) return clave == forma;
        return Math.Abs(clave.Length - forma.Length) <= 2 && Difflib.Ratio(clave, forma) >= 0.8;
    }

    /// <summary>Qué rótulo es esta caja (o Ninguno si parece un valor). Se elige la forma que más se parece: «Porta» es más parecida a «porta» que a «portal».</summary>
    static Rotulo ClasificaRotulo(string texto)
    {
        var k = Clave(texto);
        if (k.Length < 2 || k.Length > 24) return Rotulo.Ninguno;
        if (OtrosContiene.Any(k.Contains) || OtrosEmpieza.Any(k.StartsWith)) return Rotulo.Otro;
        Rotulo mejor = Rotulo.Ninguno; double mejorR = 0;
        foreach (var (r, formas) in Rotulos)
            foreach (var f in formas)
            {
                if (!Parece(k, f)) continue;
                double s = k == f ? 1.0 : Difflib.Ratio(k, f);
                if (s > mejorR) { mejor = r; mejorR = s; }
            }
        if (mejor != Rotulo.Ninguno) return mejor;
        // «Nom de la via» muy ensuciado por el OCR: empieza por «no/ni/nm» y acaba en «via».
        bool nomVia = k.Length >= 8 && k.EndsWith("via") && (k.StartsWith("no") || k.StartsWith("ni") || k.StartsWith("nm"));
        return nomVia ? Rotulo.Nombre : Rotulo.Ninguno;
    }

    /// <summary>Busca una ventana de <paramref name="canon"/>.Length letras que se parezca a <paramref name="canon"/> (tolera una letra mal leída).</summary>
    static bool ContieneParecido(string clave, string canon, double minimo)
    {
        for (int i = 0; i + canon.Length <= clave.Length; i++)
            if (Difflib.Ratio(clave.Substring(i, canon.Length), canon) >= minimo) return true;
        return false;
    }

    /// <summary>«Dades de l'habitatge» / «Datos de la vivienda». Se excluye «Tipus d'habitatge» (rótulo de otra celda) y las frases largas.</summary>
    static bool EsAnclaVivienda(string texto)
    {
        var k = Clave(texto);
        if (k.Length < 9 || k.Length > 24 || k.StartsWith("tip")) return false;
        return ContieneParecido(k, "habitatge", 0.88) || ContieneParecido(k, "vivienda", 0.88);
    }

    /// <summary>Cabecera de la sección siguiente («Dades de l'habitant», «Observacions»…): cierra la zona de la vivienda.</summary>
    static bool EsCabeceraSeccion(string texto)
    {
        var k = Clave(texto);
        if (k.Length < 8 || k.Length > 30 || EsAnclaVivienda(texto)) return false;
        return k.StartsWith("dades") || k.StartsWith("datos") || k.StartsWith("observaci") || k.StartsWith("efectes") || k.StartsWith("efectos");
    }

    static bool EsTipoVia(string texto)
    {
        var k = Clave(texto);
        if (k.Length == 0 || k.Length > 10) return false;
        if (TiposDeVia.Contains(k)) return true;
        return k.Length >= 5 && TiposDeVia.Any(t => t.Length >= 5 && Difflib.Ratio(k, t) >= 0.85);
    }

    static double SolapeX(Caja a, Caja b)
    {
        double comun = Math.Min(a.X1, b.X1) - Math.Max(a.X0, b.X0);
        double menor = Math.Min(a.X1 - a.X0, b.X1 - b.X0);
        return menor <= 0 ? 0 : Math.Max(0, comun) / menor;
    }

    /// <summary>
    /// El valor de un rótulo: la caja a su DERECHA en la misma banda (cerca) o, si no hay, la de justo DEBAJO (la rejilla
    /// del Padró pone el rótulo encima del dato). «Misma banda» exige que las alturas se solapen la mitad: con solo el
    /// centro, el valor de la celda vecina (más bajo por la inclinación de la foto) se colaba como valor de otro rótulo.
    /// Los vecinos que son rótulos no están en <paramref name="libres"/>, así que nunca se toman por valor.
    /// </summary>
    static Caja? ValorDe(Caja rotulo, IEnumerable<Caja> libres)
    {
        var derecha = libres
            .Where(c => c.X0 >= rotulo.X1 - 0.2 * rotulo.Alto && c.X0 - rotulo.X1 <= 3 * rotulo.Alto && SolapeY(rotulo, c) >= 0.5)
            .OrderBy(c => c.X0).FirstOrDefault();
        if (derecha != null) return derecha;
        return libres
            .Where(c => c.CentroY > rotulo.Y1 && c.Y0 - rotulo.Y1 <= 1.5 * Math.Max(rotulo.Alto, c.Alto) && SolapeX(rotulo, c) >= 0.4)
            .OrderBy(c => c.Y0).FirstOrDefault();
    }

    static double SolapeY(Caja a, Caja b)
    {
        double comun = Math.Min(a.Y1, b.Y1) - Math.Max(a.Y0, b.Y0);
        double menor = Math.Min(a.Alto, b.Alto);
        return menor <= 0 ? 0 : Math.Max(0, comun) / menor;
    }

    /// <summary>Un nombre de vía largo puede salir en varias cajas de la misma banda: se unen las que siguen pegadas a su derecha.</summary>
    static string NombreCompleto(Caja nombre, IEnumerable<Caja> libres)
    {
        var texto = Limpia(nombre.Texto); var ultima = nombre;
        foreach (var c in libres.Where(c => c.X0 >= nombre.X1 - 0.2 * nombre.Alto).OrderBy(c => c.X0))
        {
            if (c.X0 - ultima.X1 > 2 * nombre.Alto || SolapeY(nombre, c) < 0.5) continue;
            texto += " " + Limpia(c.Texto); ultima = c;
        }
        return Normaliza(texto);
    }

    static string Limpia(string texto) => Normaliza(texto).Trim(' ', '.', ',', ';', ':', '-', '_');

    // ---------------------------------------------------------------- cabecera: municipio y provincia
    /// <summary>
    /// «Padró Municipal - MUNICIPIO (ART) (PROVINCIA)»: el municipio y la provincia vienen delimitados en la cabecera.
    /// Solo se validan textos ya delimitados y de 4 letras o más (ver aviso de Geo.Normaliza* con cadenas cortas).
    /// </summary>
    static Dictionary<string, string> LeeCabeceraPadron(List<Caja> cajas, Func<string, bool>? esProvincia)
    {
        var salida = new Dictionary<string, string>();
        foreach (var caja in cajas.OrderBy(c => c.CentroY).Take(8))
        {
            var m = ReCabeceraPadron.Match(Normaliza(caja.Texto));
            if (!m.Success) continue;
            var resto = m.Groups["r"].Value; string? prov = null;
            var pm = ReUltimoParentesis.Match(resto);
            if (pm.Success && !ReArticuloSolo.IsMatch(pm.Groups["p"].Value.Trim()))
            {
                prov = Limpia(pm.Groups["p"].Value);
                resto = resto.Substring(0, pm.Index);
            }
            if (prov != null && Letras(prov) >= MinLetrasTopo && (esProvincia == null || esProvincia(prov))) salida["provincia"] = prov;
            var pob = ElijePoblacion(Limpia(resto));
            if (pob != null) salida["poblacion"] = pob;
            break;
        }
        return salida;
    }

    /// <summary>«NOMBRE (ART)» → se prueba «NOMBRE, ART» (forma del INE y del listado de códigos postales), «ART NOMBRE», sin artículo y tal cual; gana la primera que valida con el listado de municipios.</summary>
    static string? ElijePoblacion(string texto)
    {
        if (Letras(texto) < MinLetrasTopo) return null;
        var candidatas = new List<string>();
        var am = Regex.Match(texto, @"^(?<n>.*?)\s*\(\s*(?<a>l['’]?|la|les|el|els|los|las)\s*\)$", I);
        if (am.Success)
        {
            var art = am.Groups["a"].Value; var nombre = Limpia(am.Groups["n"].Value);
            candidatas.Add($"{nombre}, {art}");
            candidatas.Add(art.EndsWith('\'') || art.EndsWith('’') ? art + nombre : art + " " + nombre);
            candidatas.Add(nombre);
        }
        candidatas.Add(texto);
        candidatas = candidatas.Where(c => Letras(c) >= MinLetrasTopo).Distinct().ToList();
        return candidatas.FirstOrDefault(c => Geo.NormalizaPoblacion(c).validada) ?? candidatas.FirstOrDefault();
    }

    /// <summary>Plan B si la cabecera no se leyó: la celda «Municipi» de la rejilla. Solo se acepta si valida con el listado oficial.</summary>
    static string? PoblacionDeLaRejilla(List<(Caja caja, Rotulo rotulo)> todas)
    {
        var etiqueta = todas.Where(t => t.rotulo == Rotulo.Municipi).Select(t => t.caja).OrderBy(c => c.CentroY).FirstOrDefault();
        if (etiqueta == null) return null;
        var valor = ValorDe(etiqueta, todas.Where(t => t.rotulo == Rotulo.Ninguno).Select(t => t.caja));
        var texto = valor == null ? "" : Limpia(valor.Texto);
        return Letras(texto) >= MinLetrasTopo && Geo.NormalizaPoblacion(texto).validada ? texto : null;
    }

    // ---------------------------------------------------------------- zona de la vivienda
    /// <summary>Cajas entre «Dades de l'habitatge» y la sección siguiente (o, sin cabecera siguiente, una franja acotada).</summary>
    static List<Caja>? ZonaVivienda(List<Caja> cajas)
    {
        var ancla = cajas.Where(c => EsAnclaVivienda(c.Texto)).OrderBy(c => c.CentroY).ThenBy(c => c.X0).FirstOrDefault();
        if (ancla == null) return null;
        var siguiente = cajas.Where(c => c.CentroY > ancla.CentroY + ancla.Alto && EsCabeceraSeccion(c.Texto)).OrderBy(c => c.CentroY).FirstOrDefault();
        double fin = siguiente != null ? siguiente.CentroY : ancla.Y1 + 14 * ancla.Alto;
        return cajas.Where(c => !ReferenceEquals(c, ancla) && c.CentroY >= ancla.Y1 && c.CentroY < fin).ToList();
    }

    static string? ValorLimpio(Caja? caja, Regex formaValida)
    {
        if (caja == null) return null;
        var t = Limpia(caja.Texto);
        return t.Length > 0 && formaValida.IsMatch(t) ? t : null;
    }

    /// <summary>Planta «P01» → «1»; puerta «0001» → «1»; «PB», «BX»… se dejan como están.</summary>
    static string QuitaCeros(string valor)
    {
        var m = Regex.Match(valor, @"^[Pp]?0*(\d+)\z");
        return m.Success ? m.Groups[1].Value : valor.ToUpperInvariant();
    }

    /// <summary>Valores de cada rótulo de la vivienda, emparejados por geometría. Los rótulos que el OCR no leyó se suplen por la forma del valor.</summary>
    static Dictionary<Rotulo, string> ValoresVivienda(List<Caja> zona)
    {
        var clasificadas = zona.Select(c => (caja: c, rotulo: ClasificaRotulo(c.Texto))).ToList();
        var libres = clasificadas.Where(t => t.rotulo == Rotulo.Ninguno).Select(t => t.caja).ToList();
        var valores = new Dictionary<Rotulo, string>(); var cajasValor = new Dictionary<Rotulo, Caja>();
        foreach (var (caja, rotulo) in clasificadas.Where(t => t.rotulo > Rotulo.Otro).OrderBy(t => t.caja.X0))
        {
            if (valores.ContainsKey(rotulo)) continue;                       // el primero por la izquierda (p. ej. el «Lletra» del número)
            var valor = ValorDe(caja, libres);
            if (valor == null) continue;
            var texto = rotulo == Rotulo.Nombre ? NombreCompleto(valor, libres.Where(c => !ReferenceEquals(c, valor))) : Limpia(valor.Texto);
            if (texto.Length == 0) continue;
            valores[rotulo] = texto; cajasValor[rotulo] = valor;
        }
        SuplePorForma(libres, valores, cajasValor);
        return valores;
    }

    /// <summary>El OCR a veces no lee «Tipus» ni «Núm»: el tipo de vía es la caja corta a la izquierda del nombre y el número, el numérico de debajo.</summary>
    static void SuplePorForma(List<Caja> libres, Dictionary<Rotulo, string> valores, Dictionary<Rotulo, Caja> cajasValor)
    {
        if (!cajasValor.TryGetValue(Rotulo.Nombre, out var nom)) return;
        var usadas = new HashSet<Caja>(cajasValor.Values, ReferenceEqualityComparer.Instance);
        if (!valores.ContainsKey(Rotulo.Tipo))
        {
            var tipo = libres.Where(c => !usadas.Contains(c) && c.X1 <= nom.X0 + 0.3 * nom.Alto && nom.X0 - c.X1 <= 6 * nom.Alto
                                         && Math.Abs(c.CentroY - nom.CentroY) <= 0.6 * Math.Max(nom.Alto, c.Alto) && EsTipoVia(c.Texto))
                .OrderByDescending(c => c.X1).FirstOrDefault();
            if (tipo != null) { valores[Rotulo.Tipo] = Limpia(tipo.Texto); cajasValor[Rotulo.Tipo] = tipo; usadas.Add(tipo); }
        }
        if (valores.ContainsKey(Rotulo.Numero)) return;
        var num = libres.Where(c => !usadas.Contains(c) && ReSoloNumero.IsMatch(Limpia(c.Texto)) && c.CentroY > nom.CentroY && c.X0 <= nom.X1)
            .OrderBy(c => c.Y0).ThenBy(c => c.X0).FirstOrDefault();
        if (num != null) valores[Rotulo.Numero] = Limpia(num.Texto);
    }

    /// <summary>Tipo de vía + nombre + número(+letra) + bloque + portal + escalera + planta + puerta. Sin nombre de vía no hay domicilio.</summary>
    static string? ComponDomicilio(Dictionary<Rotulo, string> v)
    {
        if (!v.TryGetValue(Rotulo.Nombre, out var nombre) || !ReLetras3.IsMatch(nombre)) return null;
        var partes = new List<string>();
        if (v.TryGetValue(Rotulo.Tipo, out var tipo) && EsTipoVia(tipo)) partes.Add(tipo.ToUpperInvariant());
        partes.Add(nombre);
        string? numero = v.TryGetValue(Rotulo.Numero, out var n) && ReNumeroCalle.IsMatch(n) ? n.Replace(" ", "") : null;
        if (numero != null)
        {
            bool letra = v.TryGetValue(Rotulo.Letra, out var l) && Regex.IsMatch(l, @"^[A-Za-z]{1,2}\z");
            partes.Add(letra ? numero + v[Rotulo.Letra].ToUpperInvariant() : numero);
        }
        else if (v.TryGetValue(Rotulo.Km, out var km) && ReSoloNumero.IsMatch(km)) partes.Add("KM " + km);
        void Anade(Rotulo r, string prefijo, bool sinCeros)
        {
            if (!v.TryGetValue(r, out var x) || !ReComplemento.IsMatch(x)) return;
            partes.Add((prefijo.Length > 0 ? prefijo + " " : "") + (sinCeros ? QuitaCeros(x) : x.ToUpperInvariant()));
        }
        Anade(Rotulo.Bloc, "BL", false); Anade(Rotulo.Portal, "PTL", false); Anade(Rotulo.Escala, "ESC", false);
        Anade(Rotulo.Planta, "", true); Anade(Rotulo.Puerta, "", true);
        return Normaliza(string.Join(" ", partes));
    }

    /// <summary>
    /// L35: domicilio, población y provincia de un volante de empadronamiento, emparejando rótulo y valor por geometría.
    /// Devuelve las claves de <see cref="Extrae"/> que de verdad encuentre (nunca <c>codigo_postal</c> si la hoja no lo trae).
    /// </summary>
    public static Dictionary<string, string> ExtraeEmpadronamiento(Pagina pagina, Func<string, bool>? esProvincia = null)
    {
        var cajas = pagina.Cajas.Where(c => !string.IsNullOrWhiteSpace(c.Texto)).ToList();
        var salida = LeeCabeceraPadron(cajas, esProvincia);
        var zona = ZonaVivienda(cajas);
        if (zona != null)
        {
            var valores = ValoresVivienda(zona);
            var domicilio = ComponDomicilio(valores);
            if (domicilio != null) salida["domicilio"] = domicilio;
            if (valores.TryGetValue(Rotulo.CodigoPostal, out var cp) && ReSoloCp.IsMatch(cp) && int.Parse(cp[..2]) is >= 1 and <= 52) salida["codigo_postal"] = cp;
        }
        if (!salida.ContainsKey("poblacion"))
        {
            var pob = PoblacionDeLaRejilla(cajas.Select(c => (c, ClasificaRotulo(c.Texto))).ToList());
            if (pob != null) salida["poblacion"] = pob;
        }
        return salida;
    }
}
