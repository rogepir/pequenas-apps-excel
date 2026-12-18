using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L74: la página de datos de un pasaporte leída por sus rótulos bilingües («Apellidos/Surname», «Fecha de vencimiento/Date of expiry»…).
/// La banda MRZ del pasaporte se lee a menudo mal (relleno «&lt;&lt;&lt;» comido, una letra por otra), pero los datos van también impresos con su rótulo,
/// y el OCR los lee bien. Cada rótulo se empareja con el valor de debajo POR POSICIÓN (lo común está en <see cref="RotuloYValor"/>).
/// La página se reconoce como pasaporte por su contenido, no por el tipo que le haya dado el clasificador (llega como «dni_reverso» o «desconocido»).
/// El pasaporte nunca da DNI/NIE ni domicilio.
/// </summary>
public static partial class DatosDelPasaporte
{
    internal enum K { Ninguno, Apellidos, Nombres, Nacionalidad, Nacimiento, Sexo, Vencimiento, Expedicion, Codigo, Numero, Lugar, Otro }

    /// <summary>Lo que se ha leído en la página; todo opcional. Las fechas van como dd/MM/aaaa.</summary>
    internal sealed record Lectura(string? Apellidos, string? Nombres, string? Nacimiento, string? Sexo, string? Nacionalidad, string? Vencimiento, string? Numero, string? Codigo);

    // ---------------------------------------------------------------- los rótulos
    // «largos»: se admite una letra mal leída; «cortos»: solo iguales (una media palabra de tres letras casaría con cualquier cosa).
    static readonly (K tipo, string[] largos, string[] cortos)[] Rotulos =
    {
        (K.Apellidos, new[] { "APELLIDOS", "SURNAME", "SURNAMES" }, new[] { "NOM", "APELLIDO" }),
        (K.Lugar, new[] { "LUGARDENACIMIENTO", "PLACEOFBIRTH", "LIEUDENAISSANCE", "LUGARNACIMIENTO" }, Array.Empty<string>()),
        (K.Nacimiento, new[] { "FECHADENACIMIENTO", "DATEOFBIRTH", "DATEDENAISSANCE", "FECHANACIMIENTO", "NACIMIENTO", "NAISSANCE", "NAIXEMENT", "DATADENASCIMENTO" }, Array.Empty<string>()),
        (K.Nombres, new[] { "NOMBRES", "NOMBRE", "GIVENNAMES", "GIVENNAME", "FORENAMES", "PRENOMS", "PRENOM" }, Array.Empty<string>()),
        (K.Nacionalidad, new[] { "NACIONALIDAD", "NATIONALITY", "NATIONALITE", "NACIONALIDADE" }, Array.Empty<string>()),
        (K.Sexo, Array.Empty<string>(), new[] { "SEXO", "SEX", "SEXE" }),
        (K.Vencimiento, new[] { "FECHADEVENCIMIENTO", "DATEOFEXPIRY", "FECHADECADUCIDAD", "DATEOFEXPIRATION", "DATEDEXPIRATION", "VENCIMIENTO", "CADUCIDAD", "EXPIRY", "EXPIRATION", "EXPIRACION", "VALIDUNTIL", "VALIDTHROUGH", "SCADENZA" }, Array.Empty<string>()),
        (K.Expedicion, new[] { "FECHADEEXPEDICION", "DATEOFISSUE", "DATEDELIVRANCE", "FECHADEEMISION", "EXPEDICION", "EMISION", "DELIVRANCE" }, new[] { "ISSUE" }),
        (K.Codigo, new[] { "CODIGO" }, new[] { "CODE", "COD" }),
        (K.Numero, new[] { "PASAPORTENO", "PASSPORTNO", "PASAPORTEN", "PASSPORTNUMBER", "NUMERODEPASAPORTE", "PASSEPORTNO", "PASSEPORTN", "NUMERODEPASSEPORT" }, Array.Empty<string>()),
        (K.Otro, new[] { "AUTORIDAD", "AUTHORITY", "AUTORITE", "SIGNATURE", "OBSERVACIONES", "TITULAR", "PASAPORTE", "PASSPORT", "PASSEPORT" }, new[] { "TIPO", "TYPE", "FIRMA", "HOLDER" }),
    };

    const double Minimo = 0.8;      // parecido mínimo con un rótulo
    const double Margen = 0.06;     // entre «vencimiento» y «expedición» (se parecen) tiene que haber esta diferencia, o la caja no es ninguno de los dos

    internal static (K tipo, double puntos) Rotulo(string? texto)
    {
        var plano = Texto.Plano(texto);
        if (plano.Length == 0) return (K.Ninguno, 0);
        var mitades = Regex.Split(Texto.Mayus(Texto.SinAcentos(texto ?? "")), @"[/|]").Select(Texto.Plano).Where(m => m.Length > 0).ToList();
        var puntos = new Dictionary<K, double>();
        foreach (var (tipo, largos, cortos) in Rotulos)
        {
            double mejor = 0;
            if (cortos.Any(c => plano == c || mitades.Contains(c))) mejor = 1;
            foreach (var largo in largos)
            {
                if (plano.Contains(largo, StringComparison.Ordinal)) { mejor = 1; break; }
                foreach (var m in mitades)
                    if (Math.Abs(m.Length - largo.Length) <= 3 && m.Length >= 4) mejor = Math.Max(mejor, Difflib.Ratio(m, largo));
            }
            puntos[tipo] = mejor;
        }
        var ordenados = puntos.Where(p => p.Value >= Minimo).OrderByDescending(p => p.Value).ToList();
        if (ordenados.Count == 0) return (K.Ninguno, 0);
        var (primero, segundo) = (ordenados[0], ordenados.Count > 1 ? ordenados[1] : default);
        // «expiry» y «expedición»: si no se distinguen, no es ninguno de los dos (un vencimiento nunca se toma por una expedición ni al revés)
        bool fechasDeEmision = primero.Key is K.Vencimiento or K.Expedicion;
        if (fechasDeEmision && ordenados.Any(o => o.Key != primero.Key && o.Key is K.Vencimiento or K.Expedicion && primero.Value - o.Value < Margen)) return (K.Otro, 0);
        // una media palabra muy corta no gana a un rótulo largo con el que se parece menos
        return (primero.Key, primero.Value);
    }

    /// <summary>Cualquiera de las dos lecturas de la caja es este rótulo.</summary>
    static bool Es(Caja c, K tipo) => Rotulo(c.Texto).tipo == tipo || (c.TextoOtro != null && Rotulo(c.TextoOtro).tipo == tipo);

    /// <summary>La caja es algún rótulo (de los que se usan o no), o tiene la forma de uno bilingüe: no puede ser un valor.</summary>
    static bool EsAlgunRotulo(Caja c) => EsRotulo(c.Texto) || (c.TextoOtro != null && EsRotulo(c.TextoOtro));

    static readonly Regex ReBilingue = new(@"^[^/\d]*[A-Za-z]{4}[^/\d]*/[^/\d]*[A-Za-z]{3}", RegexOptions.CultureInvariant);

    static bool EsRotulo(string texto) => Rotulo(texto).tipo != K.Ninguno || ReBilingue.IsMatch(Texto.SinAcentos(texto));

    // ---------------------------------------------------------------- reconocer la página
    static readonly ConditionalWeakTable<Pagina, StrongBox<bool>> EsPasaporteMemo = new();

    /// <summary>
    /// ¿Es la página de datos de un pasaporte? Por su contenido: al menos tres rótulos de datos, al menos uno de ellos en inglés (el DNI y el
    /// certificado de NIE los llevan solo en castellano), y la palabra «passport» (la tarjeta de identidad de la UE lleva los mismos rótulos
    /// en inglés pero dice «identity card»).
    /// </summary>
    public static bool EsPasaporte(Pagina pag)
    {
        if (EsPasaporteMemo.TryGetValue(pag, out var memo)) return memo.Value;
        bool r = CalculaEsPasaporte(pag);
        EsPasaporteMemo.Add(pag, new StrongBox<bool>(r));
        return r;
    }

    static readonly K[] DeDatos = { K.Apellidos, K.Nombres, K.Nacionalidad, K.Nacimiento, K.Sexo, K.Vencimiento, K.Expedicion, K.Numero, K.Lugar };
    static readonly string[] Ingles = { "SURNAME", "GIVENNAME", "NATIONALITY", "DATEOFBIRTH", "DATEOFEXPIRY", "DATEOFISSUE", "PLACEOFBIRTH", "PASSPORTNO" };

    static bool CalculaEsPasaporte(Pagina pag)
    {
        var tipos = new HashSet<K>();
        bool ingles = false, passport = false;
        foreach (var c in pag.Cajas)
            foreach (var t in new[] { c.Texto, c.TextoOtro ?? "" })
            {
                var plano = Texto.Plano(t);
                if (plano.Length == 0) continue;
                if (Rotulo(t).tipo is var k && DeDatos.Contains(k)) tipos.Add(k);
                if (Ingles.Any(plano.Contains)) ingles = true;
                if (plano.Contains("PASSPORT") || plano.Contains("PASSEPORT")) passport = true;
            }
        return tipos.Count >= 3 && ingles && passport;
    }

    /// <summary>La página no debe dar DNI/NIE ni domicilio: es un pasaporte, porque su banda se lee o porque lo dicen sus rótulos (L74).</summary>
    public static bool EsPasaporteLeido(Pagina pag) =>
        MrzTd3.Parsea(pag.Lineas) != null
        || Mejoras.L87_Td3ConElPrincipioPerdido && MrzTd3.Parsea(pag.Lineas, true) != null
        || Mejoras.L74_PasaportePorRotulos && EsPasaporte(pag);

    /// <summary>
    /// Las líneas de la página donde se puede buscar un DNI/NIE. En un pasaporte no valen la banda ni el número de pasaporte (a veces con la forma de un NIE):
    /// el pasaporte nunca da el DNI/NIE. Una página que no es un pasaporte, o un DNI/NIE escrito en otro sitio de la hoja, se leen como siempre.
    /// </summary>
    public static IEnumerable<string> LineasParaBuscarElDni(Pagina pag)
    {
        if (!Mejoras.L74_PasaportePorRotulos || !EsPasaporte(pag)) return pag.Lineas;
        var numero = Lee(pag)?.Numero;
        return pag.Lineas.Where(l => !Mrz.ParecidaAMrz(l) && (numero == null || Texto.Plano(l) != numero)).ToList();
    }

    // ---------------------------------------------------------------- los valores
    static readonly Regex ReNombre = new(@"^[A-Z][A-Z '\-]*$", RegexOptions.CultureInvariant);

    internal static string? LeeNombre(string t)
    {
        var m = Texto.Colapsa(Texto.Mayus(Texto.SinAcentos(t)));
        if (m.Length is < 2 or > 60 || !ReNombre.IsMatch(m) || m.Count(char.IsLetter) < 2 || EsRotulo(m)) return null;
        return m;
    }

    static string? LeeSexo(string t) => Texto.Plano(t) is "M" or "F" ? Texto.Plano(t) : null;   // «X» (no binario) no se toma: la banda MRZ tampoco lo da

    /// <summary>Un código de tres letras conocido y tal cual (sin repararlo), o el nombre del país.</summary>
    static string? LeePais(string t)
    {
        var p = Texto.Plano(t);
        if (p.Length == 3 && Paises.Repara(p) is { conocido: true, reparado: false } c) return c.codigo;
        return PaisesNombres.Codigo(t);
    }

    static string? LeeCodigo(string t)
    {
        var p = Texto.Plano(t);
        return p.Length == 3 && Paises.Repara(p) is { conocido: true, reparado: false } c ? c.codigo : null;
    }

    static readonly Regex ReNumero = new(@"^[A-Z0-9]{6,9}$", RegexOptions.CultureInvariant);

    static string? LeeNumero(string t)
    {
        var p = Texto.Plano(t);
        return ReNumero.IsMatch(p) && p.Any(char.IsDigit) && !EsRotulo(t) ? p : null;
    }

    // meses abreviados en español, inglés y francés; la posición en esta lista da el mes con NumeroDeMes
    static readonly string[] Meses =
    {
        "ENE", "JAN", "FEB", "FEV", "MAR", "ABR", "APR", "AVR", "MAY", "MAI", "JUN", "JUI",
        "JUL", "AGO", "AUG", "AOU", "SEP", "SET", "OCT", "NOV", "DIC", "DEC",
    };
    static readonly int[] NumeroDeMes = { 1, 1, 2, 2, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8, 8, 8, 9, 9, 10, 11, 12, 12 };
    static readonly Regex ReFechaConMes = new(@"^\s*(\d{1,2})\s*([A-Z]{3})[A-Z]?\.?\s*(?:/\s*[A-Z]{3,4}\.?)?\s*(\d{4})\s*$", RegexOptions.CultureInvariant);

    /// <summary>«01011990», «01 01 1990» o «01 ENE/JAN 1990». Con el año de dos cifras no se sabe el siglo: no se toma.</summary>
    static string? LeeFecha(string t)
    {
        if (RotuloYValor.Fecha(t) is { } numerica) return numerica;
        var m = ReFechaConMes.Match(Texto.Mayus(Texto.SinAcentos(t)));
        if (!m.Success) return null;
        int i = Array.IndexOf(Meses, m.Groups[2].Value);
        if (i < 0) return null;
        int d = int.Parse(m.Groups[1].Value), a = int.Parse(m.Groups[3].Value), mes = NumeroDeMes[i];
        return a is >= 1900 and <= 2100 && d >= 1 && d <= DateTime.DaysInMonth(a, mes) ? $"{d:00}/{mes:00}/{a:0000}" : null;
    }

    static DateTime? AFecha(string? f) =>
        f != null && DateTime.TryParseExact(f, "dd/MM/yyyy", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var d) ? d : null;

    /// <summary>Lo que lleva impresa la página, o null si no es un pasaporte o no se pudo leer nada.</summary>
    internal static Lectura? Lee(Pagina pag)
    {
        if (!EsPasaporte(pag)) return null;
        string? Valor(K tipo, Func<string, string?> lee, Func<string, string>? clave = null) => RotuloYValor.Valor(pag, c => Es(c, tipo), lee, EsAlgunRotulo, clave);

        var apellidos = Valor(K.Apellidos, LeeNombre, Texto.Plano);
        var nombres = Valor(K.Nombres, LeeNombre, Texto.Plano);
        var nacimiento = Valor(K.Nacimiento, LeeFecha);
        var sexo = Valor(K.Sexo, LeeSexo);
        var vencimiento = Valor(K.Vencimiento, LeeFecha);
        var expedicion = Valor(K.Expedicion, LeeFecha);
        var numero = Valor(K.Numero, LeeNumero);
        var codigo = Valor(K.Codigo, LeeCodigo);

        // la nacionalidad es lo que dice su rótulo; el «Código» es el del país que emite el pasaporte (casi siempre el mismo): solo si no hay rótulo de nacionalidad
        string? nacionalidad = null;
        if (pag.Cajas.Any(c => Es(c, K.Nacionalidad))) nacionalidad = Valor(K.Nacionalidad, LeePais);
        else nacionalidad = codigo;

        // coherencia de las fechas: nacer antes que expedirse, y expedirse antes que vencer; con la de expedición a la vista, un vencimiento que no la sigue no es de fiar
        var hoy = Reloj.Hoy;
        if (AFecha(nacimiento) is { } nac && (nac > hoy || nac.Year < 1900)) nacimiento = null;
        if (AFecha(vencimiento) is { } ven && (ven.Year < 1990 || AFecha(nacimiento) is { } n2 && ven <= n2)) vencimiento = null;
        if (vencimiento != null && AFecha(expedicion) is { } exp && (AFecha(vencimiento) <= exp || AFecha(vencimiento) > exp.AddYears(12))) vencimiento = null;
        if (vencimiento != null && vencimiento == expedicion) vencimiento = null;

        var lectura = new Lectura(apellidos, nombres, nacimiento, sexo, nacionalidad, vencimiento, numero, codigo);
        return lectura == new Lectura(null, null, null, null, null, null, null, null) ? null : lectura;
    }
}
