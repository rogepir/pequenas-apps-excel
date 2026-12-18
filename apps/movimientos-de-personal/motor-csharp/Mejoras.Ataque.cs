namespace Lector.Core;

/// <summary>Interruptores del ataque del 17/12/2026 (revisión de un banco de pruebas): papeles de otra persona, cuentas de quien cobra, documentos renovados. Cada uno se apaga con LECTOR_OFF.</summary>
public static partial class Mejoras
{
    /// <summary>L121: un certificado o un papel de la Seguridad Social con el DNI/NIE de OTRA persona (y no el del candidato) no aporta cuenta ni número; si es el único, el dato va a revisar.</summary>
    public static bool L121_PapelDeOtraPersona => Activa("L121", true);
    /// <summary>L122: un IBAN escrito donde se dice a quién se paga (transferencia, renta, comercializadora, arrendador) es la cuenta de quien cobra, no la del trabajador: a revisar.</summary>
    public static bool L122_IbanDeQuienCobra => Activa("L122", true);
    /// <summary>L123: un número de 12 cifras sacado de una tarjeta sanitaria que no habla de afiliación no es el de la Seguridad Social: a revisar.</summary>
    public static bool L123_NussDeLaTarjetaSanitaria => Activa("L123", true);
    /// <summary>L124: con dos reversos del mismo DNI/NIE y distinta validez (el caducado y el renovado) manda el más nuevo, y el domicilio va a revisar.</summary>
    public static bool L124_DocumentoRenovado => Activa("L124", true);
    /// <summary>L125: el anverso trae un DNI/NIE y la banda otro, y ningún anverso es de la banda: son dos personas, nada de lo que sale de ellas va en verde.</summary>
    public static bool L125_AnversoDeOtro => Activa("L125", true);
    /// <summary>L126: el cotejo del domicilio con otros papeles (padrón) también se hace cuando el código postal es deducido, y si no coinciden la población y la provincia van a revisar con él.</summary>
    public static bool L126_PadronContraElDni => Activa("L126", true);
    /// <summary>L127: el volante de empadronamiento trae otra población, o otra calle sin ninguna palabra en común, que el domicilio del DNI: domicilio, población, provincia y código postal van a revisar.</summary>
    public static bool L127_PadronOtraCalle => Activa("L127", true);
    /// <summary>L128: dos reversos con la banda de DOS personas distintas (el DNI del candidato y el de un familiar, en la misma hoja o PDF): no se sabe de quién es la identidad, y va a revisar.</summary>
    public static bool L128_DosPersonasEnLasBandas => Activa("L128", true);
    /// <summary>L129: la calle que leyó el primer reconocedor no existe en el callejero y la que leyó el segundo sí: se toma la segunda, siempre a revisar.</summary>
    public static bool L129_CalleDeLaOtraLectura => Activa("L129", true);
    /// <summary>L130: una hoja que solo dice «domicilio», sin nada propio de un DNI, no es su reverso: si la otra lectura la reconoce como del banco, es del banco; si habla del domicilio de una empresa, no se sabe.</summary>
    public static bool L130_DomicilioNoBastaParaDni => Activa("L130", true);
    /// <summary>L131: una página escaneada de PDF con la banda del documento a medias se vuelve a leer dibujada a 300 ppp. Solo se toma si la banda sale entera y es del mismo documento.</summary>
    public static bool L131_BandaAMediasEnPdf => Activa("L131", true);
}
