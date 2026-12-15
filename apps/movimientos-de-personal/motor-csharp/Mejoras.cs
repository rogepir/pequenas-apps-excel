namespace Lector.Core;

/// <summary>
/// Interruptores de las mejoras del lector (fase 5, bucle nocturno 02-03/12/2026). Cada una se puede apagar con la variable de entorno
/// LECTOR_OFF="L1,L3" para medir con/sin ella; por defecto, las que se han quedado tras medirlas están activas.
/// </summary>
public static class Mejoras
{
    static readonly HashSet<string> Apagadas = (Environment.GetEnvironmentVariable("LECTOR_OFF") ?? "")
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToHashSet(StringComparer.OrdinalIgnoreCase);
    static readonly HashSet<string> Encendidas = (Environment.GetEnvironmentVariable("LECTOR_ON") ?? "")
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToHashSet(StringComparer.OrdinalIgnoreCase);

    /// <summary>Activa si está en LECTOR_ON (candidata en prueba) o si es de las aprobadas y no está en LECTOR_OFF.</summary>
    static bool Activa(string id, bool aprobada) => Encendidas.Contains(id) || (aprobada && !Apagadas.Contains(id));

    /// <summary>L1: aplicar la orientación EXIF de las fotos (el Python la ignoraba).</summary>
    public static bool L1_Exif => Activa("L1", true);

    /// <summary>L2: el rescate de la banda MRZ y la relectura por franjas usan la imagen orientada y a escala completa.</summary>
    public static bool L2_Mrz => Activa("L2", true);

    /// <summary>L2b: reparar la banda MRZ (carácter perdido, letras/dígitos confundidos) aceptando solo lo que cuadre con los dígitos de control.</summary>
    public static bool L2b_MrzRepara => Activa("L2b", true);

    /// <summary>L5: pasar los canales a los modelos en el orden con que se entrenaron (el Python los entregaba al revés).</summary>
    public static bool L5_Canales => Activa("L5", false);

    /// <summary>L6: completar la identidad con el anverso del DNI y el titular del certificado bancario cuando no hay MRZ legible.</summary>
    public static bool L6_Fusion => Activa("L6", true);

    /// <summary>L9: deducir el código postal de la calle validada cuando esta solo existe en uno de los códigos del municipio.</summary>
    public static bool L9_CpPorCalle => Activa("L9", false);

    /// <summary>L10: reparar (y marcar) el código de país de la MRZ cuando el OCR lo estropea.</summary>
    public static bool L10_Pais => Activa("L10", true);

    /// <summary>L11: leer la MRZ de pasaporte (TD3, 2 líneas de 44) cuando no hay MRZ de DNI/NIE.</summary>
    public static bool L11_Td3 => Activa("L11", true);

    /// <summary>L12: apellidos compuestos con partícula («DEL VALLE EJEMPLO»): usar el reparto del anverso o unir la partícula.</summary>
    public static bool L12_Apellidos => Activa("L12", true);

    /// <summary>L13: reconocer la etiqueta DOMICILIO aunque el OCR la pegue con otra palabra o lea M como W.</summary>
    public static bool L13_Etiquetas => Activa("L13", true);

    /// <summary>L14: cautela con nombres: MRZ sin «&lt;&lt;» → a revisar; el cotejo no confirma una pieza truncada.</summary>
    public static bool L14_Cautela => Activa("L14", true);

    /// <summary>L15: sin basura en la dirección: no se lee domicilio en pasaportes y se descartan población/provincia que son etiquetas o fechas.</summary>
    public static bool L15_SinBasura => Activa("L15", true);

    /// <summary>L16: en la MRZ del pasaporte, «EL&lt;EJEMPLO» (partícula + apellido) es un solo apellido: unir la partícula con la palabra siguiente.</summary>
    public static bool L16_ParticulaTd3 => Activa("L16", true);

    /// <summary>L17: calle con la «I» leída como «1» y el nombre pegado («CPEREZ1SOLER»): arreglar el dígito y casar con el callejero sin espacios, solo con parecido alto.</summary>
    public static bool L17_CalleGarabateada => Activa("L17", true);

    /// <summary>L18: reconocedor de texto de alfabeto latino (PP-OCRv5 latin) en lugar del chino-inglés: no pega palabras ni confunde M/W en las etiquetas.</summary>
    public static bool L18_ReconLatino => Activa("L18", false);

    /// <summary>
    /// V1 (velocidad, fase 2 del bucle): el segundo reconocedor se salta los lotes en los que
    /// TODOS los renglones se quedan con el primero. Los lotes van de seis en seis y el relleno
    /// de cada lote depende del renglón más ancho que lleva dentro: por eso solo se salta el lote
    /// entero, nunca un renglón suelto. Así el resultado es el mismo carácter por carácter.
    /// </summary>
    public static bool V1_SegundoSoloSiHaceFalta => Activa("V1", true);

    /// <summary>
    /// V4 (velocidad, fase 2 del bucle): el motor usa la mitad de los núcleos del equipo, en vez de
    /// los que ONNX Runtime coge por su cuenta. Medido en un equipo de 6 núcleos: con 3 hilos lee un
    /// 7 % más rápido que con los de serie y con 12 tarda tres veces más (los hilos se estorban).
    /// Además deja media máquina libre: el PC sigue yendo mientras lee. El texto leído es el mismo,
    /// comprobado carácter por carácter con 1, 2, 3 y los hilos de serie.
    /// </summary>
    public static bool V4_MitadDeNucleos => Activa("V4", true);

    /// <summary>L18b: híbrido de reconocedores: el de siempre para la MRZ y las líneas con muchas cifras, el latino para el resto.</summary>
    public static bool L18b_Hibrido => Activa("L18b", true);

    /// <summary>L19: nombre o apellido de la MRZ con una palabra de 12 letras o más (dos pegadas por un «&lt;» mal leído): marcar a revisar.</summary>
    public static bool L19_NombrePegado => Activa("L19", true);

    /// <summary>L20: MRZ de extranjero con «DNI» de 8 cifras que empieza por 0, 1 o 2: es un NIE con la X, Y o Z leída como cifra (la letra de control es la misma).</summary>
    public static bool L20_NieDigito => Activa("L20", false);
    /// <summary>L24 (fase 5B): clasificación más estricta con documentos que no sirven (solvencia, penales, solicitudes, SMS), certificado bancario sin IBAN legible y tarjeta sanitaria.</summary>
    /// <summary>L25 (fase 5B): avisos de lo que falta en el expediente (reverso del DNI, nº SS, certificado bancario, documento de identidad).</summary>
    public static bool L25_Faltantes => Activa("L25", true);
    /// <summary>L26 (fase 5B, velocidad): no leer las páginas 2 y siguientes de un archivo cuya primera página no es útil, ni más de 3 páginas por archivo.</summary>
    public static bool L26_PdfLargos => Activa("L26", true);
    /// <summary>L27 (fase 5B): visado con MRZ de 2 líneas de 36.</summary>
    public static bool L27_Visado => Activa("L27", true);
    /// <summary>L28 (fase 5B): relectura por franjas del nº de la Seguridad Social, aceptada solo si cuadra el dígito de control.</summary>
    public static bool L28_NussRelee => Activa("L28", true);
    /// <summary>L29 (fase 5B): nombres y apellidos de la MRZ cotejados con el texto visible; sin confirmar → a revisar.</summary>
    public static bool L29_ConfirmaNombres => Activa("L29", true);
    /// <summary>L30 (fase 5B): NIE/DNI escrito con guiones o puntos en el texto («X-0000000-T»); la letra de control sigue validándolo.</summary>
    public static bool L30_NieGuiones => Activa("L30", true);
    /// <summary>L31 (fase 5C): si ninguna página dio domicilio, releer el reverso por franjas ampliadas (acepta solo si valida 2 de provincia/población/CP).</summary>
    public static bool L31_DomicilioFranjas => Activa("L31", false);   // 5C: medida sin ganancia (duro2 idéntico con y sin ella) → apagada
    /// <summary>L32 (fase 5C): domicilio de otros documentos del expediente cotejado con el del DNI (confirma o marca a revisar; nunca rellena).</summary>
    public static bool L32_DomicilioOtrosDocs => Activa("L32", true);
    /// <summary>L33 (fase 5C): clase «empadronamiento» (volante del padrón): no aporta identidad; su domicilio solo se coteja con el del DNI (L32).</summary>
    public static bool L33_Empadronamiento => Activa("L33", true);
    public static bool L24_Clasificacion => Activa("L24", true);

    /// <summary>L4: releer el domicilio por franjas ampliadas cuando la primera lectura no valida con los listados oficiales.</summary>
    public static bool L4_Franjas => Activa("L4", false);

    // ---- Fase 6 (banco de 17 expedientes de prueba, 08/12/2026). Cada una se mide sola antes de aprobarse. ----

    /// <summary>L34: el codigo postal DEDUCIDO del municipio (no leido en ningun documento) se marca a revisar.
    /// Medido: la app lo daba por cierto en 3 de 17 expedientes de prueba que no traen ningun codigo postal.</summary>
    public static bool L34_CpDeducidoARevisar => Activa("L34", true);

    /// <summary>L35: si ninguna pagina da domicilio (no hay reverso del DNI), tomarlo del volante de empadronamiento,
    /// marcado a revisar. Medido: 1 de 17 expedientes de prueba se queda sin domicilio, poblacion ni provincia por esto.</summary>
    // L35 NO puede ir sin L34, y la dependencia es estructural, no un aviso en un comentario: el volante
    // aporta poblacion, la poblacion deja a Geo.CpUnico deducir un codigo postal que el expediente no trae,
    // y sin L34 ese CP sale sellado como cierto. Medido: la contaminacion del banco de pruebas subia de 3 a 4.
    public static bool L35_DomicilioEmpadronamiento => Activa("L35", true) && L34_CpDeducidoARevisar;

    /// <summary>L36: la nomina y los recortes de nomina o de contrato llevan el numero de la Seguridad Social.
    /// Hoy la clase «nomina» no aporta nada: 2 de 17 expedientes de prueba pierden el numero y la app avisa en falso
    /// de que falta. El numero lleva digito de control, asi que solo entra si cuadra.</summary>
    public static bool L36_NominaAportaSs => Activa("L36", true);

    /// <summary>L38 (P-080): un permiso de conduccion o un resguardo de extranjeria NO son el documento de
    /// identidad de un alta: la app lee lo que llevan, pero sigue avisando de que falta el DNI, NIE o pasaporte.
    /// Sin esto, L37 tapa el aviso: al clasificar bien el permiso, el expediente parece completo y no lo esta.</summary>
    public static bool L38_PermisoNoEsDocumentoIdentidad => Activa("L38", true);

    /// <summary>L37: reconocer el permiso de conduccion espanol actual (tarjeta con campos numerados y rotulos
    /// bilingues). Medido: 1 de 17 expedientes de prueba lo trae como UNICO documento de identidad y la app lo tira
    /// a «desconocido», con lo que pierde nombre, apellidos y fecha de nacimiento.</summary>
    // L37 NO puede ir sin L38, y tambien es estructural: reconocer el permiso hacia que Faltantes lo contara
    // como documento de identidad y dejara de avisar de que falta el DNI. El expediente parecia completo sin
    // estarlo, que es peor que no leer el permiso. Medido: los avisos de faltantes caian de 8/10 a 7/10.
    public static bool L37_PermisoConduccionAmplio => Activa("L37", true) && L38_PermisoNoEsDocumentoIdentidad;

    /// <summary>
    /// L39: una línea de 1 o 2 letras NO es una provincia. Geo.NormalizaProvincia valida por fragmento en los dos
    /// sentidos: exige que el nombre del listado tenga 4 letras, pero no exige nada al texto leído, así que una «a»
    /// suelta está contenida en «barcelona» y sale validada. Eso convierte cualquier raya del OCR en una provincia
    /// con sello oficial: error silencioso, el peor de todos. Con esto, el texto leído también necesita 4 letras.
    /// </summary>
    public static bool L39_ProvinciaNoPorFragmento => Activa("L39", true);

    // ---- Fase 7. El clasificador con cabeza se reserva el bloque L50-L57, para que no vuelva a chocar. ----

    /// <summary>
    /// L40: el domicilio se leia de UNA pagina y nunca se cuadraba con otra, aunque el expediente trajera dos.
    /// Y el callejero valida solo el nombre de la calle: el numero, el piso y la puerta pasaban sin contrastar
    /// y la app sellaba toda la direccion. Los dos errores silenciosos de domicilio del banco de pruebas salen de ahi.
    /// Con esto se lee en todas las paginas que puedan aportarlo y, si difieren, se marca diciendo en que.
    /// </summary>
    public static bool L40_DomicilioCotejado => Activa("L40", false);

    /// <summary>
    /// L41 (MP-5, respondida: el municipio): el listado de codigos postales no trae todos los
    /// municipios como fila propia, solo sus localidades, y la validacion difusa devolvia el nombre de la
    /// localidad. En un contrato va el municipio.
    /// </summary>
    public static bool L41_PoblacionEsMunicipio => Activa("L41", true);
    // Encendida porque se pidio (P-110: «el municipio»). Medida del 08/12, mismo binario, control con
    // LECTOR_OFF=L41: en el banco de pruebas quita dos codigos postales inventados (contaminado_dud 4 -> 2). Peaje:
    // en los bancos inventados tres codigos postales pasan de ok_dudoso a vacio (P07_DNI en variantes y en
    // poca_luz), porque al devolver el municipio CpUnico ya no ve un codigo unico: el que veia era el de la
    // localidad, es decir el mismo mecanismo que en el banco de pruebas se inventaba dos. Pendiente de afinar:
    // informar el municipio PERO deducir el codigo postal con la localidad que valido (Geo tendria que
    // devolver las dos cosas, no solo una).

    /// <summary>
    /// L42 (MP-6: «el maximo verde posible»): hoy el codigo postal se deduce del municipio solo cuando
    /// este tiene uno unico, y en 14 de los 17 expedientes de prueba queda vacio porque el DNI espanol no lo
    /// imprime. Se amplia lo que se puede saber con los listados que ya estan en datos/, sin red y sin
    /// inventar: calle + municipio, o calle + provincia, cuando la combinacion solo existe en un CP.
    /// </summary>
    // Encendida porque se pidio (P-111: «el maximo verde posible», deducido y en amarillo). Primero estaba
    // enganchada dentro del «if» de L9, que esta apagada, asi que nunca se ejecutaba. Medida del 08/12 en el banco
    // real: rellena seis codigos postales que ningun documento trae (ausente_ok 10 -> 4, contaminado_dud 4 -> 10,
    // siempre en ambar) y no arregla ninguno de los tres que si hacen falta. El banco de medida no puede juzgar
    // esos seis, porque su verdad de referencia dice «no esta en el expediente», no «vale esto»: son deducciones
    // del listado oficial (calle + municipio, o municipio con un unico codigo), no conjeturas.
    public static bool L42_CpPorCombinacion => Activa("L42", true);

    /// <summary>
    /// L50: el clasificador por puntos, EN SOMBRA. Puntua cada pagina y guarda el resultado, pero no lo usa:
    /// la salida del lector queda identica byte a byte. Sirve para comparar el clasificador nuevo contra el
    /// viejo en los 69 documentos del banco de pruebas sin arriesgar nada. Hoy la cascada de «if» acierta por los
    /// pelos: saca el IBAN y el numero de la Seguridad Social de paginas que clasifica como «desconocido»,
    /// es decir, acierta sin saber que esta mirando. Esto es el primer paso para arreglarlo con red debajo.
    /// </summary>
    // L43: «sexo» y «validez_documento» salían SOLO de la MRZ. Un expediente que no trae el reverso del DNI
    // los perdía para siempre, y sin validez tampoco hay estado de caducidad: tres campos vacíos de golpe.
    // El anverso los lleva impresos. Medido en el banco de pruebas: le pasa a dos expedientes, y otro pierde los dos de caducidad.
    public static bool L43_SexoYValidezDelAnverso => Activa("L43", false);
    public static bool L50_ClasificadorSombra => Activa("L50", false);
}

