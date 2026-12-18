// Segunda parte de Extractor: los buscadores de cada dato dentro del texto leído (IBAN, BIC,
// número de la Seguridad Social, DNI o NIE) y la limpieza de lo que no es un dato. Está aparte
// para que las reglas de extracción no compartan archivo con ellos; es el mismo código, movido.
using System.Numerics;
using System.Text.RegularExpressions;

namespace Lector.Core;

public static partial class Extractor
{
    // ----------------------------------------------------------- IBAN / BIC
    static readonly Dictionary<string, int> LongitudIban = new()
    {
        ["ES"] = 24, ["PT"] = 25, ["FR"] = 27, ["IT"] = 27, ["DE"] = 22, ["GB"] = 22, ["NL"] = 18, ["BE"] = 16, ["AD"] = 24, ["AT"] = 20,
        ["CH"] = 21, ["IE"] = 22, ["LU"] = 20, ["MC"] = 27, ["PL"] = 28, ["RO"] = 24, ["BG"] = 22, ["GR"] = 27, ["MA"] = 28, ["SA"] = 24,
        ["DK"] = 18, ["SE"] = 24, ["NO"] = 15, ["FI"] = 18, ["CZ"] = 24, ["SK"] = 24, ["HU"] = 28, ["HR"] = 21, ["SI"] = 19, ["LT"] = 20,
        ["LV"] = 21, ["EE"] = 20, ["MT"] = 31, ["CY"] = 28, ["UA"] = 29, ["BR"] = 29, ["DO"] = 28, ["EC"] = 0, ["CO"] = 0,
    };

    public static bool IbanValido(string iban)
    {
        var s = iban[4..] + iban[..4];
        var sb = new System.Text.StringBuilder();
        foreach (var c in s)
        {
            if (c >= '0' && c <= '9') sb.Append(c);
            else if (c >= 'A' && c <= 'Z') sb.Append(c - 'A' + 10);
            else if (c >= 'a' && c <= 'z') sb.Append(c - 'a' + 10);
            else return false;
        }
        return BigInteger.Parse(sb.ToString()) % 97 == 1;
    }

    /// <summary>Cuántas letras y cifras lleva el IBAN de ese país; 0 si no se conoce.</summary>
    internal static int LongitudDeIban(string pais) => LongitudIban.GetValueOrDefault(pais);

    public static string? FindIban(string text)
    {
        if (Mejoras.L79_IbanFiable) return Iban.Busca(text)?.Numero;
        var compact = Regex.Replace(Texto.Mayus(text), @"[\s\-]", "");
        var cands = Regex.Matches(compact, @"[A-Z]{2}\d{2}[A-Z0-9]{11,30}").Select(m => m.Value)
            .OrderBy(x => x.StartsWith("ES") ? 0 : 1).ThenBy(x => -x.Length).ToList();   // OrderBy es estable
        foreach (var c in cands)
        {
            LongitudIban.TryGetValue(c[..2], out var largo);
            if (largo == 0 || c.Length < largo) continue;
            var cand = c[..largo];
            if (IbanValido(cand)) return cand;
        }
        return null;
    }

    public static string? FindBic(string text)
    {
        var m = Regex.Match(Texto.Mayus(text), @"\b[A-Z]{4}ES[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b");
        return m.Success ? m.Value : null;
    }

    // ----------------------------------------------------------------- NUSS
    static readonly string[] SsContext = { "seguridad social", "afiliaci", "n.a.f", "naf", "n.u.s.s", "nuss", "tesoreria", "tesorería", "tgss", "vida laboral", "número de afiliación" };
    static readonly Regex NussAnchor = new(@"(?:AFILIACI\w*|SEGURIDAD\s*SOCIAL|SIGUIENTE|N\.?U\.?S\.?S|N\.?A\.?F)[^0-9]{0,15}(\d[\d\s./\-]{10,16}\d)");

    public static string? FindNuss(IEnumerable<string> lines) => BuscaNuss(lines)?.Numero;

    /// <param name="Segura">Una racha de exactamente 12 cifras, sin otro número válido en el papel y con una provincia que existe (L98).</param>
    public sealed record HallazgoNuss(string Numero, bool Segura);

    public static HallazgoNuss? BuscaNuss(IEnumerable<string> lines)
    {
        var texto = string.Join(" ", lines);
        var bajo = texto.ToLowerInvariant();
        if (!SsContext.Any(bajo.Contains)) return null;
        // L85: «01/01/1970 281234567890»: la fecha de nacimiento, pegada al número, aportaba ventanas de 12 cifras que cuadraban por azar y ganaban a la buena.
        // Se quita antes de buscar el ancla: si no, la fecha se come el sitio del número (el grupo del ancla tiene un largo máximo).
        var mayus = Texto.Mayus(texto);
        if (Mejoras.L85_NussSinFechas) mayus = ReFechaSuelta.Replace(mayus, " ");
        var m = NussAnchor.Match(mayus);
        if (!m.Success) return null;
        var numero = Nuss.MejorLectura(m.Groups[1].Value);
        if (numero == null) return null;
        if (!Mejoras.L98_NussExacto) return new HallazgoNuss(numero, true);
        // L98: con más de 12 cifras en la racha, una ventana que cuadra el mod 97 por azar (una de cada 97, y hay varias) puede ganar a la verdadera mal leída; con dos
        // números válidos en el mismo papel (el del titular y el de un familiar o el de la empresa) tampoco se sabe cuál es.
        bool exacta = Regex.Replace(m.Groups[1].Value, @"\D", "").Length == 12;
        var otros = NussAnchor.Matches(mayus).Select(x => Nuss.MejorLectura(x.Groups[1].Value)).Where(x => x != null && Nuss.EsValido(x) && x != numero).Any();
        return new HallazgoNuss(numero, exacta && !otros && Nuss.ProvinciaPlausible(numero));
    }

    static readonly Regex ReFechaSuelta = new(@"(?<!\d)\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}(?!\d)");

    /// <summary>Forma del NUSS sin ancla: 12 cifras (2+8+2), con o sin separadores. Es el mismo criterio que usa la segunda pasada de L28 (Extractor.cs).</summary>
    static readonly Regex NussSuelto = new(@"(?<!\d)\d{2}[\s/\-.]?\d{8}[\s/\-.]?\d{2}(?!\d)");

    /// <summary>
    /// L36: número de afiliación sin etiqueta pegada. En un recorte de nómina la etiqueta y el número van en líneas
    /// distintas y <see cref="NussAnchor"/> (máx. 15 caracteres entre etiqueta y número) no llega. Aquí se busca el
    /// número solo, y se devuelve únicamente si es de fiar; en cualquier otro caso, null.
    ///   1. Contexto: el texto habla de Seguridad Social (SsContext). Sin esto, un papel con cifras cualquiera colaría un número.
    ///   2. Forma: 12 cifras con separadores tolerados (mismo regex que L28).
    ///   3. Control: mod 97 y provincia 01-53. Una nómina trae otras rachas largas de cifras; sin el dígito de control se colarían.
    ///      No se usa Nuss.MejorLectura: si ninguna ventana valida, devuelve la última igualmente.
    ///   4. Un solo candidato distinto: si hay dos válidos, es ambiguo y mejor no dar nada que elegir mal sin avisar.
    /// No relee ni pide franjas: solo mira las líneas recibidas. El interruptor de Mejoras lo consulta quien llama.
    /// </summary>
    public static string? FindNussSuelto(IEnumerable<string> lines)
    {
        var texto = string.Join(" ", lines);
        var bajo = texto.ToLowerInvariant();
        if (!SsContext.Any(bajo.Contains)) return null;
        var validos = new HashSet<string>();
        foreach (Match m in NussSuelto.Matches(texto))
        {
            var digs = Regex.Replace(m.Value, @"\D", "");
            if (Nuss.EsValido(digs) && Nuss.ProvinciaPlausible(digs)) validos.Add(digs);
        }
        return validos.Count == 1 ? validos.First() : null;
    }

    // ------------------------------------------------------------ DNI en texto
    static readonly Regex ReDni = new(@"\d{8}[A-Z]"), ReNie = new(@"[XYZ]\d{7}[A-Z]");

    public static string? FindDniNieInText(IEnumerable<string> lines) => EncuentraDniNie(lines).FirstOrDefault();

    /// <summary>
    /// Todos los DNI/NIE con letra de control correcta que hay en el texto, sin repetir y en orden de aparición. L94: ni dentro de una racha de cifras más larga
    /// («123456789A» no tiene un DNI dentro: la letra cuadra una vez de cada 23) ni en las líneas de la banda MRZ, donde el número de soporte, su control y el principio del
    /// DNI forman cifras que parecen otro (un DNI al que el OCR le comió una cifra «aparecía» así con la letra bien).
    /// </summary>
    public static List<string> EncuentraDniNie(IEnumerable<string> lines)
    {
        var vistos = new List<string>();
        foreach (var ln in lines)
        {
            if (Mejoras.L94_DniEnSuSitio && ln.Contains('<') && Mrz.ParecidaAMrz(ln)) continue;
            var s = Texto.Mayus(ln).Replace(" ", "");
            if (Mejoras.L30_NieGuiones) s = s.Replace("-", "").Replace(".", "");   // «X-1234567-L» (certificado de asignación de NIE)
            foreach (Match m in ReNie.Matches(s).Concat(ReDni.Matches(s)))
            {
                int fin = m.Index + m.Length;
                if (fin < s.Length && char.IsLetter(s[fin])) continue;
                if (Mejoras.L94_DniEnSuSitio && m.Index > 0 && char.IsDigit(s[m.Index - 1])) continue;
                if (!Mrz.ValidDniNie(m.Value)) continue;
                if (!vistos.Contains(m.Value)) vistos.Add(m.Value);
            }
        }
        return vistos;
    }

    // ------------------------------------------------- sexo y validez del anverso (L43)
    // El anverso del DNI y de la TIE lleva impresos el sexo y la validez con su rótulo. Se leen SOLO si el rótulo
    // está pegado al valor (misma línea) o el valor abre la línea siguiente: sin rótulo no hay dato, porque una «F»
    // o una fecha sueltas pueden ser cualquier cosa y un dato falso en el Excel es peor que un hueco.
    // Los dos buscadores devuelven null ante cualquier duda; no consultan Mejoras (lo decide quien los llama).

    /// <summary>Texto en ASCII (sin tildes) y en mayúsculas, de la misma longitud: la mayúscula sirve para los rótulos y el ASCII conserva
    /// el original para arreglar las confusiones del OCR en las fechas (una «l» minúscula es un 1; en mayúsculas ya no se distinguiría).</summary>
    static (string ascii, string mayus) NormalizaLinea(string ln)
    {
        var ascii = Texto.SinAcentos(ln ?? "");
        return (ascii, Texto.Mayus(ascii));
    }

    // Palabras que pueden preceder al rótulo sin ser otro campo («FECHA DE CADUCIDAD», «DATE OF EXPIRY»).
    static readonly Regex RellenoRotulo = new(@"\b(?:FECHA|DE|DEL|DATE|OF|DATA)\b");

    /// <summary>¿Lo que hay antes del rótulo es nada, o solo relleno? Solo así el rótulo "abre" la línea y el valor puede estar debajo.</summary>
    static bool RotuloAbreLinea(string mayus, int inicio) =>
        !RellenoRotulo.Replace(mayus[..inicio], "").Any(char.IsLetterOrDigit);

    static readonly Regex RotuloSexo = new(@"(?<![A-Z])SEX[OE]?(?![A-Z])(?:[\s/:.\-]*SEX[OE]?(?![A-Z]))*");
    static readonly Regex ValorSexo = new(@"\G[\s:/.\-]*([MF])(?![A-Z0-9])");

    /// <summary>
    /// L43: sexo («M» o «F») impreso en el anverso, tras el rótulo SEXO / SEX / SEXE.
    ///   - Valor en la misma línea tras el rótulo, o en el arranque de la línea siguiente si el rótulo abre su línea y no lleva
    ///     cifras detrás (fila de rótulos «SEXO NACIONALIDAD» sobre la fila de valores «M ESP»).
    ///   - Sin rótulo, o con un valor que no es una M/F sola (p. ej. «FECHA»), no hay dato.
    ///   - Si salen dos valores distintos (M y F), es ambiguo: null.
    /// </summary>
    public static string? FindSexoAnverso(IEnumerable<string> lineas)
    {
        var ls = lineas.Select(NormalizaLinea).ToList();
        var vistos = new HashSet<string>();
        for (int i = 0; i < ls.Count; i++)
        {
            var (ascii, mayus) = ls[i];
            foreach (Match r in RotuloSexo.Matches(mayus))
            {
                int fin = r.Index + r.Length;
                var v = ValorSexo.Match(mayus[fin..]);
                if (v.Success) { vistos.Add(v.Groups[1].Value); continue; }
                // Valor no pegado: solo se mira abajo si el rótulo abre la línea y a su derecha no hay cifras ni valor.
                var resto = mayus[fin..];
                if (i + 1 >= ls.Count || !RotuloAbreLinea(mayus, r.Index) || resto.Any(char.IsDigit) || resto.Length > 60) continue;
                var abajo = ValorSexo.Match(ls[i + 1].mayus);
                if (abajo.Success) vistos.Add(abajo.Groups[1].Value);
            }
        }
        return vistos.Count == 1 ? vistos.First() : null;
    }

    // Rótulos de validez en castellano, catalán e inglés (con las tildes ya quitadas). «VALIDEZ TARJETA» y «CARD EXPIRY» son de la TIE.
    const string RotValidez = @"(?:VALIDEZ(?:[\s/]*TARJETA)?|VALIDESA|VALIDITY|VALID[OA]?[\s/]*(?:HASTA|UNTIL|TILL|THRU|TO)|VALID(?=[\s:/.\-]*\d)|CADUCIDAD|CADUCITAT|(?:CARD[\s/]*)?EXPIRY|EXPIRA[CT]ION|EXPIRES?)";
    static readonly Regex RotuloValidez = new(@"(?<![A-Z])" + RotValidez + @"(?![A-Z])(?:[\s/:.\-]*" + RotValidez + @"(?![A-Z]))*");

    // Dígito tal como lo lee el OCR: O→0, l/I/L→1, S→5, B→8. Solo se acepta dentro de un grupo que ya tiene forma de fecha.
    const string DigOcr = "[0-9OoIlLSsBb]";
    const string NucleoFecha = "(" + DigOcr + "{1,2})[\\s./\\-]{1,3}(" + DigOcr + "{1,2})[\\s./\\-]{1,3}([12IlLOo]" + DigOcr + "{3})(?![0-9A-Za-z])";
    static readonly Regex FechaTrasRotulo = new(@"\G[\s:/.\-]*" + NucleoFecha);
    static readonly Regex FechaCualquiera = new(@"(?<![0-9A-Za-z])" + NucleoFecha);

    static int? DigitoOcr(char c) => c switch
    {
        >= '0' and <= '9' => c - '0',
        'O' or 'o' => 0,
        'I' or 'l' or 'L' => 1,
        'S' or 's' => 5,
        'B' or 'b' => 8,
        _ => null,
    };

    static int? NumeroOcr(string g, ref int reales)
    {
        int n = 0;
        foreach (var c in g)
        {
            var d = DigitoOcr(c);
            if (d == null) return null;
            if (char.IsDigit(c)) reales++;
            n = n * 10 + d.Value;
        }
        return n;
    }

    /// <summary>Fecha válida del calendario a partir de un match de <see cref="NucleoFecha"/>; null si no existe o si el OCR "inventó" demasiadas cifras
    /// (con menos de 4 de las 8 cifras realmente numéricas, el parecido con una fecha es casualidad).</summary>
    static DateTime? FechaDeMatch(Match m)
    {
        int reales = 0;
        var dd = NumeroOcr(m.Groups[1].Value, ref reales);
        var mm = NumeroOcr(m.Groups[2].Value, ref reales);
        var aa = NumeroOcr(m.Groups[3].Value, ref reales);
        if (dd == null || mm == null || aa == null || reales < 4) return null;
        if (aa < 1900 || aa > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > DateTime.DaysInMonth(aa.Value, mm.Value)) return null;
        return new DateTime(aa.Value, mm.Value, dd.Value);
    }

    static readonly string[] FormatosNacimiento = { "dd/MM/yyyy", "dd-MM-yyyy", "dd.MM.yyyy", "dd MM yyyy", "yyyy-MM-dd" };

    static DateTime? FechaNacimientoComoFecha(string? t)
    {
        if (string.IsNullOrWhiteSpace(t)) return null;
        foreach (var f in FormatosNacimiento)
            if (DateTime.TryParseExact(t.Trim(), f, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var d)) return d.Date;
        var m = FechaCualquiera.Match(t);
        return m.Success ? FechaDeMatch(m) : null;
    }

    /// <summary>Una validez de documento de identidad está a unos 15 años de hoy como mucho, y cae como mínimo 1 año después del nacimiento
    /// (el DNI de un recién nacido ya dura 2 años; una validez que roza el nacimiento es esa misma fecha mal asignada).</summary>
    const int AniosVentanaValidez = 15;

    static bool ValidezPlausible(DateTime f, DateTime? nacimiento)
    {
        var hoy = Reloj.Hoy;
        if (f < hoy.AddYears(-AniosVentanaValidez) || f > hoy.AddYears(AniosVentanaValidez)) return false;
        if (nacimiento != null && f < nacimiento.Value.AddYears(1)) return false;   // incluye f == nacimiento
        return true;
    }

    /// <summary>
    /// L43: fecha de validez impresa en el anverso, en el mismo formato que el resto del extractor («dd/MM/yyyy»).
    ///   - Rótulos: VALIDEZ, VALIDEZ TARJETA, VALIDESA, VALIDITY, VÁLIDO/A HASTA, VALID UNTIL/TILL/THRU/TO, CADUCIDAD, CADUCITAT,
    ///     CARD EXPIRY, EXPIRY, EXPIRATION, EXPIRES. La fecha va pegada al rótulo o abre la línea siguiente.
    ///   - Una candidata igual a <paramref name="fechaNacimiento"/>, anterior a ella o a menos de 1 año, o fuera de ±15 años de hoy, se descarta.
    ///   - Dos candidatas válidas y distintas: null.
    /// </summary>
    public static string? FindValidezAnverso(IEnumerable<string> lineas, string? fechaNacimiento)
    {
        var ls = lineas.Select(NormalizaLinea).ToList();
        var nac = FechaNacimientoComoFecha(fechaNacimiento);
        var vistos = new HashSet<DateTime>();
        void Considera(DateTime? f) { if (f != null && ValidezPlausible(f.Value, nac)) vistos.Add(f.Value); }
        for (int i = 0; i < ls.Count; i++)
        {
            var (ascii, mayus) = ls[i];
            foreach (Match r in RotuloValidez.Matches(mayus))
            {
                int fin = r.Index + r.Length;
                var m = FechaTrasRotulo.Match(ascii, fin);
                if (m.Success) { Considera(FechaDeMatch(m)); continue; }
                // Fecha no pegada: se mira abajo solo si el rótulo abre la línea y a su derecha no hay cifras.
                var resto = mayus[fin..];
                if (i + 1 >= ls.Count || !RotuloAbreLinea(mayus, r.Index) || resto.Any(char.IsDigit)) continue;
                var abajo = ls[i + 1].ascii;
                var d = FechaTrasRotulo.Match(abajo, 0);
                if (!d.Success) continue;
                // Con otros rótulos a la derecha («VALIDEZ NACIMIENTO»), la fila de abajo trae varias fechas y no se sabe cuál es: solo vale si hay una.
                if (resto.Any(char.IsLetter) && FechaCualquiera.Matches(abajo).Count != 1) continue;
                Considera(FechaDeMatch(d));
            }
        }
        return vistos.Count == 1 ? vistos.First().ToString("dd/MM/yyyy", System.Globalization.CultureInfo.InvariantCulture) : null;
    }

    // ------------------------------------------------------------ orquestación
    static string? Clean(string? v)
    {
        if (v == null) return null;
        var c = Texto.Colapsa(v);
        return c.Length == 0 ? null : c;
    }

    /// <summary>Normalizadores de EmployeeData (models.py).</summary>
    static readonly string[] PalabrasEtiqueta = { "FECHA", "NOMBRES", "GIVEN", "SURNAME", "REGISTRO", "INSCRIT", "SEXO", "NACIONALIDAD", "NATIONALITY", "PASAPORTE", "PASSPORT", "APELLIDOS", "DATEOF", "LUGARDE", "EXTRANJERO" };

    /// <summary>L15: población/provincia que no validan con los listados oficiales y son claramente una etiqueta, una fecha o un trozo de otro campo: se descartan (mejor vacío que basura).</summary>
    static void QuitaBasura(Dictionary<string, string> direccion)
    {
        bool Basura(string v)
        {
            var plano = Regex.Replace(Texto.Mayus(Texto.SinAcentos(v)), @"[^A-Z0-9]", "");
            return v.Any(char.IsDigit) || v.Contains(':') || v.Contains('/') || PalabrasEtiqueta.Any(plano.Contains);
        }
        if (direccion.TryGetValue("poblacion", out var po) && !Geo.NormalizaPoblacion(po).validada && Basura(po)) direccion.Remove("poblacion");
        if (direccion.TryGetValue("provincia", out var pr) && !Geo.NormalizaProvincia(pr).validada && Basura(pr)) direccion.Remove("provincia");
    }

    static string Normaliza(string campo, string valor)
    {
        valor = Clean(valor) ?? "";
        switch (campo)
        {
            case "dni_nie": case "swift_bic": case "numero_soporte": return Texto.Mayus(valor);
            case "iban": return Texto.Mayus(valor.Replace(" ", ""));
            case "numero_ss": return valor.Replace(" ", "").Replace("-", "");
            default: return valor;
        }
    }

}
