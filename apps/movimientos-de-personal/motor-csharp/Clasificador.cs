using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Qué documento es cada página y qué campos puede aportar (port de clasificador.py).</summary>
public static class Clasificador
{
    public const string DniReverso = "dni_reverso", DniAnverso = "dni_anverso", PermisoConduccion = "permiso_conduccion",
        CertificadoBancario = "certificado_bancario", SeguridadSocial = "seguridad_social", Nomina = "nomina",
        ResolucionExtranjeria = "resolucion_extranjeria", Desconocido = "desconocido", Empadronamiento = "empadronamiento";

    static readonly Dictionary<string, HashSet<string>> CamposPorTipo = new()
    {
        [DniReverso] = new() { "primer_apellido", "segundo_apellido", "nombre", "sexo", "fecha_nacimiento", "nacionalidad", "dni_nie", "numero_soporte", "validez_documento", "domicilio", "poblacion", "codigo_postal", "provincia" },
        [DniAnverso] = new() { "primer_apellido", "segundo_apellido", "nombre", "sexo", "fecha_nacimiento", "nacionalidad", "dni_nie", "numero_soporte", "validez_documento" },
        [PermisoConduccion] = new() { "primer_apellido", "segundo_apellido", "nombre", "fecha_nacimiento", "dni_nie" },
        [CertificadoBancario] = new() { "iban", "swift_bic", "titular_cuenta" },
        [SeguridadSocial] = new() { "numero_ss", "dni_nie" },
        [Nomina] = new(),
        [Empadronamiento] = new(),
        [ResolucionExtranjeria] = new() { "primer_apellido", "segundo_apellido", "nombre", "dni_nie" },
        [Desconocido] = new() { "iban", "swift_bic", "numero_ss", "dni_nie" },
    };

    static readonly string[] PistasDni = { "documento nacional", "identidad", "identitat", "reino de espana", "identity card", "permiso de residencia", "tarjeta de identidad", "tarjeta de residencia", "residence card", "numero de identidad de extranjero", "personal number", "surnames", "forenames", "tipo de permiso", "type of permit", "validez tarjeta", "card expiry" };
    static readonly string[] PistasDomicilio = { "domicilio", "domicili", "address" };
    static readonly string[] PistasBanco = { "iban", "swift", "bic", "titularidad", "certificado", "certificat", "certifica", "banco", "bank", "caixa", "santander", "bbva", "ing", "cuenta" };
    static readonly string[] PistasSs = { "seguridad social", "afiliaci", "tesoreria", "tesorería", "tgss", "vida laboral", "n.a.f", "numero de afiliacion", "número de afiliación" };
    static readonly Regex ReIban = new(@"ES\s?\d{2}[\s-]?(?:\d{4}[\s-]?){5}");

    static bool TieneIban(string texto) => ReIban.IsMatch(Texto.Mayus(texto).Replace("-", ""));

    static int CuentaPistas(string texto, string[] pistas)
    {
        var plano = texto.Replace(" ", "");
        return pistas.Count(p => plano.Contains(p.Replace(" ", "")));
    }

    /// <summary>Diagnóstico para el taller: solo recuentos de pistas (nunca texto). Se imprime con LECTOR_CLS=1.</summary>
    public static string Diagnostico(List<string> lineas)
    {
        var texto = string.Join(" ", lineas).ToLowerInvariant();
        var palabras = new[] { "sms", "mensaje", "codigo", "código", "clave", "pin", "verific", "acceso", "sip", "cip", "salud", "salut", "sanit", "tarjeta", "targeta", "sns", "sistema", "nacional", "servicio", "catsalut", "seguridad", "social", "afili", "numero", "número", "recib", "hoy", "ayer", "movil", "móvil", "app", "mi seg", "imss", "caducidad", "titular", "asegurad", "cobertura", "ministerio", "sanidad", "generalitat", "junta" };
        var hits = string.Join(",", palabras.Where(w => texto.Contains(w)));
        return $"hits=[{hits}] lin={lineas.Count} mrz={(Mrz.ParseaDesdeTexto(lineas) != null ? 1 : 0)} mrzlike={lineas.Count(Mrz.ParecidaAMrz)} iban={(TieneIban(texto) ? 1 : 0)} banco={CuentaPistas(texto, PistasBanco)} ss={CuentaPistas(texto, PistasSs)} dni={CuentaPistas(texto, PistasDni)} dom={CuentaPistas(texto, PistasDomicilio)} nomina={(Documentos.EsNomina(lineas) ? 1 : 0)} resol={(Documentos.EsResolucionExtranjeria(lineas) ? 1 : 0)} perm={(Documentos.EsPermisoConduccion(lineas) ? 1 : 0)}";
    }

    public static string Clasifica(List<string> lineas)
    {
        var texto = string.Join(" ", lineas).ToLowerInvariant();
        if (Mrz.ParseaDesdeTexto(lineas) != null) return DniReverso;
        // L107: un visado lleva una banda y no es el reverso de un DNI (apagada: el banco de pruebas lo espera como dni_*).
        if (Mejoras.L107_VisadoNoEsReverso && ClasificaPorRotulos.EsVisado(texto)) return Desconocido;
        if (lineas.Count(Mrz.ParecidaAMrz) >= 2) return DniReverso;
        if (Documentos.EsPermisoConduccion(lineas)) return PermisoConduccion;
        if (Documentos.EsNomina(lineas)) return Nomina;
        if (Documentos.EsResolucionExtranjeria(lineas)) return ResolucionExtranjeria;
        bool l24 = Mejoras.L24_Clasificacion;
        // L33 (5C): volante/certificado de empadronamiento → clase propia (sin identidad; solo sirve para cotejar el domicilio)
        if (Mejoras.L33_Empadronamiento && !TieneIban(texto) && CuentaPistas(texto, new[] { "empadron", "padron municipal", "padrón municipal" }) >= 1) return Empadronamiento;
        // L105: «Padró Municipal» (con la ó) no coincidía con «padron municipal»: el volante en catalán salía desconocido, o anverso de DNI por «Document d'identitat».
        if (Mejoras.L105_PadronEnCatalan && !TieneIban(texto) && ClasificaPorRotulos.EsPadron(texto)) return Empadronamiento;
        if (l24 && !TieneIban(texto) && CuentaPistas(texto, PistasNoUtil) >= 1) return Desconocido;   // solvencia, penales…: no aportan nada
        // L106: «extracto de cuenta» / «titularidad de cuenta» (y en catalán) son del banco aunque el IBAN salga roto.
        if (Mejoras.L106_BancoPorSuTitulo && ClasificaPorRotulos.EsDelBanco(texto)) return CertificadoBancario;
        if (TieneIban(texto) || CuentaPistas(texto, PistasBanco) >= 3) return CertificadoBancario;
        if (l24 && CuentaPistas(texto, PistasBanco) >= 2 && CuentaPistas(texto, PistasDomicilio) > 0 && CuentaPistas(texto, PistasDni) == 0 && texto.Contains("certific") && CuentaPistas(texto, PistasBancoDuras) >= 1 && CuentaPistas(texto, new[] { "ciudadano", "union europea", "unión europea" }) == 0) return CertificadoBancario;   // certificado sin IBAN legible
        // SMS con un código de verificación de la Seguridad Social: corto, dice «código» y no habla de afiliación → no es un documento
        if (l24 && lineas.Count <= 25 && (texto.Contains("código") || texto.Contains("codigo")) && !texto.Contains("afili") && CuentaPistas(texto, PistasSs) >= 1) return Desconocido;
        if (CuentaPistas(texto, PistasSs) >= 1) return SeguridadSocial;
        if (CuentaPistas(texto, PistasDni) >= 1) return CuentaPistas(texto, PistasDomicilio) > 0 ? DniReverso : DniAnverso;
        if (CuentaPistas(texto, PistasDomicilio) > 0) return DniReverso;
        if (CuentaPistas(texto, new[] { "apellidos", "surnames", "cognoms" }) >= 1 && (!l24 || lineas.Count <= 35))   // una tarjeta es corta; una solicitud con su DNI escrito no es un DNI
        {
            var compacto = Texto.Mayus(texto).Replace(" ", "");
            if (Regex.Matches(compacto, @"[XYZ]\d{7}[A-Z]|\d{8}[A-Z]").Any(m => Mrz.ValidDniNie(m.Value))) return DniAnverso;
        }
        if (l24 && CuentaPistas(texto, PistasSanitaria) >= 1) return SeguridadSocial;   // tarjeta sanitaria: lleva el nº de la Seguridad Social
        return Desconocido;
    }

    static readonly string[] PistasBancoDuras = { "banco", "bank", "caixa", "santander", "bbva", "cuenta", "titularidad", "swift" };
    static readonly string[] PistasNoUtil = { "solvencia", "antecedentes penales", "delitos de naturaleza sexual", "delitos sexuales", "justificante de registro", "solicitud de tramite", "solicitud de trámite", "expone", "solicita:" };
    static readonly string[] PistasSanitaria = { "tarjeta sanitaria", "targeta sanitaria", "sistema nacional de salud", "sanitaria", "sanitari", "salut" };

    public static bool Autoriza(string tipo, string campo)
    {
        // L36: la nomina (y el recorte de nomina o de contrato) solo aporta el numero de afiliacion a la SS.
        // Se consulta aqui, en cada llamada, y no en CamposPorTipo: el diccionario se crea una sola vez y las
        // mediciones encienden y apagan mejoras en el mismo proceso.
        // Solo numero_ss: lleva dos digitos de control (Nuss.EsValido) y un importe o un CIF no los pasan.
        // dni_nie queda fuera adrede: el CIF de la empresa tiene forma de DNI y tambien valida con su letra.
        if (tipo == Nomina && campo == "numero_ss" && Mejoras.L36_NominaAportaSs) return true;
        return (CamposPorTipo.TryGetValue(tipo, out var c) ? c : CamposPorTipo[Desconocido]).Contains(campo);
    }

    static readonly Dictionary<string, int> Orden = new() { [DniReverso] = 0, [DniAnverso] = 1, [PermisoConduccion] = 2, [ResolucionExtranjeria] = 3, [SeguridadSocial] = 4, [CertificadoBancario] = 5, [Desconocido] = 6, [Nomina] = 9 };

    public static List<Pagina> PaginasQueAportan(IEnumerable<Pagina> paginas, string campo) =>
        paginas.Where(p => Autoriza(p.Tipo, campo)).OrderBy(p => Orden.TryGetValue(p.Tipo, out var o) ? o : 9).ToList();

    public static string Describe(string tipo) => tipo switch
    {
        DniReverso => "DNI/NIE (reverso)", DniAnverso => "DNI/NIE (anverso)", PermisoConduccion => "permiso de conducción",
        CertificadoBancario => "certificado bancario", SeguridadSocial => "documento de la Seguridad Social", Nomina => "nómina",
        ResolucionExtranjeria => "resguardo de extranjería", Empadronamiento => "volante de empadronamiento", Desconocido => "documento no identificado", _ => tipo
    };
}
