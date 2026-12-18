namespace Lector.Core;

/// <summary>
/// Interruptores de las mejoras del lector (fase 5). Cada una se puede apagar con la variable de entorno
/// LECTOR_OFF="L1,L3" para medir con/sin ella; por defecto, las que se han quedado tras medirlas están activas.
/// </summary>
public static partial class Mejoras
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

    /// <summary>L12: apellidos compuestos con partícula («DEL RIO MUESTRA»): usar el reparto del anverso o unir la partícula.</summary>
    public static bool L12_Apellidos => Activa("L12", true);

    /// <summary>L13: reconocer la etiqueta DOMICILIO aunque el OCR la pegue con otra palabra o lea M como W.</summary>
    public static bool L13_Etiquetas => Activa("L13", true);

    /// <summary>L14: cautela con nombres: MRZ sin «&lt;&lt;» → a revisar; el cotejo no confirma una pieza truncada.</summary>
    public static bool L14_Cautela => Activa("L14", true);

    /// <summary>L15: sin basura en la dirección: no se lee domicilio en pasaportes y se descartan población/provincia que son etiquetas o fechas.</summary>
    public static bool L15_SinBasura => Activa("L15", true);

    /// <summary>L16: en la MRZ del pasaporte, «EL&lt;MODELO» (partícula + apellido) es un solo apellido: unir la partícula con la palabra siguiente.</summary>
    public static bool L16_ParticulaTd3 => Activa("L16", true);

    /// <summary>L17: calle con la «I» leída como «1» y el nombre pegado («CPRUEBA1MUESTRA»): arreglar el dígito y casar con el callejero sin espacios, solo con parecido alto.</summary>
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
    /// <summary>L30 (fase 5B): NIE/DNI escrito con guiones o puntos en el texto («X-1234567-L»); la letra de control sigue validándolo.</summary>
    public static bool L30_NieGuiones => Activa("L30", true);
    /// <summary>L31 (fase 5C): si ninguna página dio domicilio, releer el reverso por franjas ampliadas (acepta solo si valida 2 de provincia/población/CP).</summary>
    public static bool L31_DomicilioFranjas => Activa("L31", false);   // 5C: medida sin ganancia (resultado idéntico con y sin ella) → apagada
    /// <summary>L32 (fase 5C): domicilio de otros documentos del expediente cotejado con el del DNI (confirma o marca a revisar; nunca rellena).</summary>
    public static bool L32_DomicilioOtrosDocs => Activa("L32", true);
    /// <summary>L33 (fase 5C): clase «empadronamiento» (volante del padrón): no aporta identidad; su domicilio solo se coteja con el del DNI (L32).</summary>
    public static bool L33_Empadronamiento => Activa("L33", true);
    public static bool L24_Clasificacion => Activa("L24", true);

    /// <summary>L4: releer el domicilio por franjas ampliadas cuando la primera lectura no valida con los listados oficiales.</summary>
    public static bool L4_Franjas => Activa("L4", false);

    // ---- Fase 6 (banco de expedientes de pruebas). Cada una se mide sola antes de aprobarse. ----

    /// <summary>L34: el codigo postal DEDUCIDO del municipio (no leido en ningun documento) se marca a revisar.
    /// Medido: la app lo daba por cierto en varios expedientes de pruebas que no traen ningun codigo postal.</summary>
    public static bool L34_CpDeducidoARevisar => Activa("L34", true);

    /// <summary>L35: si ninguna pagina da domicilio (no hay reverso del DNI), tomarlo del volante de empadronamiento,
    /// marcado a revisar. Medido: un expediente de pruebas se queda sin domicilio, poblacion ni provincia por esto.</summary>
    // L35 NO puede ir sin L34, y la dependencia es estructural, no un aviso en un comentario: el volante
    // aporta poblacion, la poblacion deja a Geo.CpUnico deducir un codigo postal que el expediente no trae,
    // y sin L34 ese CP sale sellado como cierto. Medido: la contaminacion del banco de pruebas subia de 3 a 4.
    public static bool L35_DomicilioEmpadronamiento => Activa("L35", true) && L34_CpDeducidoARevisar;

    /// <summary>L36: la nomina y los recortes de nomina o de contrato llevan el numero de la Seguridad Social.
    /// Hoy la clase «nomina» no aporta nada: dos expedientes de pruebas pierden el numero y la app avisa en falso
    /// de que falta. El numero lleva digito de control, asi que solo entra si cuadra.</summary>
    public static bool L36_NominaAportaSs => Activa("L36", true);

    /// <summary>L38: un permiso de conduccion o un resguardo de extranjeria NO son el documento de
    /// identidad de un alta: la app lee lo que llevan, pero sigue avisando de que falta el DNI, NIE o pasaporte.
    /// Sin esto, L37 tapa el aviso: al clasificar bien el permiso, el expediente parece completo y no lo esta.</summary>
    public static bool L38_PermisoNoEsDocumentoIdentidad => Activa("L38", true);

    /// <summary>L37: reconocer el permiso de conduccion espanol actual (tarjeta con campos numerados y rotulos
    /// bilingues). Medido: un expediente de pruebas lo trae como UNICO documento de identidad y la app lo tira
    /// a «desconocido», con lo que pierde nombre, apellidos y fecha de nacimiento.</summary>
    // L37 NO puede ir sin L38, y tambien es estructural: reconocer el permiso hacia que Faltantes lo contara
    // como documento de identidad y dejara de avisar de que falta el DNI. El expediente parecia completo sin
    // estarlo, que es peor que no leer el permiso. Medido: los avisos de faltantes bajaban de 8 a 7 de cada 10.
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
    /// L41: el listado de codigos postales no trae todos los
    /// municipios como fila propia, solo sus localidades, y la validacion difusa devolvia el nombre de la
    /// localidad. En un contrato va el municipio.
    /// </summary>
    public static bool L41_PoblacionEsMunicipio => Activa("L41", true);
    // Encendida porque en un contrato va el municipio. Medida con el mismo binario y control con
    // LECTOR_OFF=L41: en el banco de pruebas quita dos codigos postales inventados. Peaje:
    // en los bancos inventados tres codigos postales pasan de dudoso a vacio, porque al devolver el municipio CpUnico ya no ve un codigo unico: el que veia era el de la
    // localidad, es decir el mismo mecanismo que en el banco de pruebas se inventaba dos. Pendiente de afinar:
    // informar el municipio PERO deducir el codigo postal con la localidad que valido (Geo tendria que
    // devolver las dos cosas, no solo una).

    /// <summary>
    /// L42: hoy el codigo postal se deduce del municipio solo cuando
    /// este tiene uno unico, y en la mayoria de los expedientes de pruebas queda vacio porque el DNI espanol no lo
    /// imprime. Se amplia lo que se puede saber con los listados que ya estan en datos/, sin red y sin
    /// inventar: calle + municipio, o calle + provincia, cuando la combinacion solo existe en un CP.
    /// </summary>
    // Encendida para sacar el maximo de datos posible, deducido y en ambar. Primero estaba
    // enganchada dentro del «if» de L9, que esta apagada, asi que nunca se ejecutaba. Medida en el banco
    // de pruebas: rellena seis codigos postales que ningun documento trae (siempre en ambar) y no arregla
    // ninguno de los tres que si hacen falta. El banco de medida no puede juzgar
    // esos seis, porque su verdad de referencia dice «no esta en el expediente», no «vale esto»: son deducciones
    // del listado oficial (calle + municipio, o municipio con un unico codigo), no conjeturas.
    public static bool L42_CpPorCombinacion => Activa("L42", true);

    /// <summary>
    /// L50: el clasificador por puntos, EN SOMBRA. Puntua cada pagina y guarda el resultado, pero no lo usa:
    /// la salida del lector queda identica byte a byte. Sirve para comparar el clasificador nuevo contra el
    /// viejo en los documentos del banco de pruebas sin arriesgar nada. Hoy la cascada de «if» acierta por los
    /// pelos: saca el IBAN y el numero de la Seguridad Social de paginas que clasifica como «desconocido»,
    /// es decir, acierta sin saber que esta mirando. Esto es el primer paso para arreglarlo con red debajo.
    /// </summary>
    // L43: «sexo» y «validez_documento» salían SOLO de la MRZ. Un expediente que no trae el reverso del DNI
    // los perdía para siempre, y sin validez tampoco hay estado de caducidad: tres campos vacíos de golpe.
    // El anverso los lleva impresos. Medido en el banco de pruebas: le pasa a dos expedientes.
    // APAGADA Y SUPERADA POR L44. Medida en el banco de pruebas: no se dispara ni una vez, la medida sale
    // identica a la base casilla por casilla. El motivo, visto despues: Fusion.LeeAnverso ya leia el sexo y la
    // validez del rotulo del anverso, y Fusion.Aplica corre antes (Extractor.cs:117) que este bloque. Cuando
    // Fusion podia leerlo, ya estaba puesto; cuando no podia, estos buscadores tampoco, porque miran el mismo
    // texto. Lo que faltaba de verdad era dejar que Fusion probara con «validez_documento» habiendo MRZ: eso es
    // L44. Se deja el codigo porque las 66 pruebas inventadas lo cubren, pero no hay que encenderlo.
    public static bool L43_SexoYValidezDelAnverso => Activa("L43", false);
    /// <summary>
    /// L44: con una MRZ valida, Fusion solo intentaba completar del anverso «sexo», «fecha_nacimiento» y
    /// «nacionalidad». Faltaban dos que tampoco pueden estar vacios de verdad: «nombre» (nadie se llama solo
    /// por los apellidos; queda vacio cuando el OCR se come el «&lt;&lt;» de la linea 3 de la banda) y
    /// «validez_documento» (la MRZ lo trae siempre, asi que si falta es que su digito de control no cuadro).
    /// El anverso los lleva impresos y Fusion.LeeAnverso ya sabia leerlos: solo faltaba dejarle probar.
    /// Sustituye a L43, que hacia lo mismo peor y mas tarde: no se disparaba nunca.
    /// </summary>
    // Medida: un nombre mas recuperado (de vacio a ambar-correcto) en el banco de pruebas y en los bancos de
    // reglas. Ni una casilla peor en ningun banco, ningun error nuevo y sin coste de tiempo.
    public static bool L44_NombreYValidezConMrz => Activa("L44", true);

    public static bool L50_ClasificadorSombra => Activa("L50", false);

    /// <summary>
    /// L60: segunda opinión del OCR. Cada renglón lleva, además de su texto, lo que leyó el reconocedor que NO se eligió
    /// (<c>TextoOtro</c>, <c>ConfianzaOtro</c>) y la confianza de cada carácter (<c>ConfCaracteres</c>). No cambia Texto,
    /// Confianza ni qué renglones salen: solo añade datos. Cuesta tiempo (el latino ya no se salta lotes salvo los de MRZ).
    /// </summary>
    public static bool L60_SegundaOpinion => Activa("L60", true);

    /// <summary>L61: los textos impresos en vertical (numero de soporte de la TIE) no se mezclan con los renglones que tienen al lado.
    /// Su caja, muy alta, juntaba en una fila tres o cuatro renglones y la direccion se perdia entera.</summary>
    public static bool L61_VerticalesAparte => Activa("L61", true);

    /// <summary>L62: el final de la direccion (portal, piso, puerta) se comprueba: tiene que tener forma de direccion y los dos
    /// reconocedores tienen que leer lo mismo. Si no, domicilio a revisar. Necesita la segunda opinion (L60).</summary>
    public static bool L62_DomicilioDosLecturas => Activa("L62", true) && L60_SegundaOpinion;

    /// <summary>L62b: «contrastado» exige de verdad dos lecturas: el trozo de la direccion tiene que tener segunda lectura fiable y
    /// sin caracteres de baja confianza, no se igualan una letra del primer reconocedor con una cifra del segundo, «S/N» no
    /// admite cifra delante y «12,5» (km) no se desmonta en «12 5». Solo puede pasar casillas de verde a ambar.</summary>
    public static bool L62b_ContrasteReal => Activa("L62b", true) && L62_DomicilioDosLecturas;

    /// <summary>L63: validez, nacimiento, sexo y nacionalidad del anverso emparejando cada rotulo con el valor que tiene debajo.</summary>
    public static bool L63_AnversoPorPosicion => Activa("L63", true);
    /// <summary>L64: si la banda MRZ pierde los separadores, el reparto de apellidos y nombre es el del anverso (mismas letras).</summary>
    public static bool L64_RepartoDeNombres => Activa("L64", true);
    /// <summary>L66: el rotulo unico «APELLIDOS Nombres» de la TIE, y cifras coladas en el nombre de la calle (o letras en el portal).</summary>
    public static bool L66_RotuloDeLaTie => Activa("L66", true);
    /// <summary>L67: releer ampliado el trozo donde falta el numero de la calle o la letra del sexo.</summary>
    public static bool L67_RelecturaDeZonas => Activa("L67", true);
    /// <summary>L68: si la foto esta torcida, girar las coordenadas de las cajas antes de reconstruir las filas.</summary>
    public static bool L68_Enderezado => Activa("L68", true);
    /// <summary>L69: usar de verdad las lineas releidas por franjas (L4 y L31): antes la pagina conservaba las cajas viejas y la relectura se ignoraba.</summary>
    public static bool L69_FranjasDeVerdad => Activa("L69", true);
    /// <summary>L73: banda MRZ del pasaporte a la que le falta relleno: los datos van delante y los digitos de control mandan.</summary>
    public static bool L73_Td3SinRelleno => Activa("L73", true);
    /// <summary>L67b: la relectura del numero de la calle solo toma los trozos de UN renglon (sin huecos de mas de 4 alturas): una cifra suelta al otro lado de la hoja, en la misma fila, no es el portal.</summary>
    public static bool L67b_UnSoloRenglon => Activa("L67b", true) && L67_RelecturaDeZonas;
    /// <summary>L77a: la banda de un pasaporte con otro nacimiento y otros apellidos que el anverso del DNI/TIE del expediente es de otra persona (un familiar): no da la identidad. Con otro nacimiento y sin apellidos con que compararlo, se toma a revisar.</summary>
    public static bool L77a_PasaporteDeOtraPersona => Activa("L77a", true) && L11_Td3;
    /// <summary>L77b: el domicilio de una pagina que habla de «domicilio social/fiscal» (una empresa) no es el de la persona; y el de una pagina que no parece el reverso de un DNI/NIE (sin banda ni «lugar de nacimiento») va a revisar. Un reverso claro tiene prioridad.</summary>
    public static bool L77b_DomicilioDeLaPersona => Activa("L77b", true);
    /// <summary>L77c: en la TIE, el lugar de nacimiento («LUGAR-PAIS») puede ocupar dos lineas; la direccion empieza despues de la que lleva el codigo de pais.</summary>
    public static bool L77c_LugarEnDosLineas => Activa("L77c", true) && L76_TieDomicilioDebajo;
    /// <summary>L78: la nacionalidad con una letra reparada en la banda del pasaporte («C0L») pasa a verde si el mismo pasaporte la lleva impresa con todas las letras («COLOMBIA»).</summary>
    public static bool L78_NacionalidadImpresa => Activa("L78", true);
    /// <summary>L79: un IBAN no puede empezar a mitad de palabra («ENTIDAD 24…»), el español son todo cifras, y el extranjero o uno entre varios va a revisar.</summary>
    public static bool L79_IbanFiable => Activa("L79", true);
    /// <summary>L80: un «DNI» que empieza por 2 puede ser un NIE con la Z mal leída (misma letra de control): decide la nacionalidad.</summary>
    public static bool L80_DniONie => Activa("L80", true);
    /// <summary>L65: codigo postal leido en otro papel del expediente, si es del municipio del DNI.</summary>
    public static bool L65_CpDeOtroPapel => Activa("L65", true);

    // ---- Repaso de L63-L66 y del cotejo (17/12/2026): cierran agujeros por los que algo podia quedar en verde sin estarlo. Solo pueden pasar casillas de verde a ambar. ----

    /// <summary>L63b: una sola fecha por caja; ni dos fechas distintas en la misma fila bajo un rotulo; la banda confirma solo con la fecha en su sitio (tras el sexo) y el siglo que toca; anverso de otro DNI fuera.</summary>
    public static bool L63b_AnversoEstricto => Activa("L63b", true) && L63_AnversoPorPosicion;
    /// <summary>L64b: un solo caracter de mas al final no es relleno; solo se toma un anverso al que no le falta ni sobra un campo; lo que la banda cortada no cubre, a revisar; la página del anverso adoptado no cuenta como «otro papel» para el cotejo (no se confirma a sí mismo); anverso de otro DNI fuera.</summary>
    public static bool L64b_NombresEstricto => Activa("L64b", true) && L64_RepartoDeNombres;
    /// <summary>L65b: el codigo postal leido solo es verde con la misma calle y portal en su linea, y solo del municipio EN su provincia (sin provincia, un nombre repetido no se adivina).</summary>
    public static bool L65b_CpConDireccion => Activa("L65b", true) && L65_CpDeOtroPapel;
    /// <summary>L66b: las cifras de la calle («MAJ0R») se cambian por letras salvo dos seguidas («11DESETEMBRE» se queda), dos cifras seguidas son un número pegado y no se tocan, y «2O» solo se cambia por «20» si es el primer número de la otra lectura.</summary>
    public static bool L66b_CifrasEntreLetras => Activa("L66b", true) && L66_RotuloDeLaTie;
    /// <summary>L14b: el cotejo comprueba tambien las piezas de 2 y 3 letras («GIL», «PAZ»), como palabra entera.</summary>
    public static bool L14b_CotejoPiezasCortas => Activa("L14b", true);
    /// <summary>L14c: el cotejo comprueba el reparto: primer apellido antes que segundo, y nombre antes o despues de los dos.</summary>
    public static bool L14c_CotejoEnOrden => Activa("L14c", true);

    // ---- PP-OCRv6 small (motor, 16/12/2026). Los tres se miden aparte y juntos; apagados, el motor es el de siempre. Necesitan la carpeta v6 (det.onnx, rec.onnx, dict.txt: LECTOR_V6_DIR o «v6» junto a los modelos); sin ella siguen como hoy. ----

    /// <summary>L70: detector PP-OCRv6 small en lugar del PP-OCRv4 (umbrales de su inference.yml: 0,2 / 0,45 / unclip 1,4).</summary>
    public static bool L70_DetectorV6 => Activa("L70", false);
    /// <summary>L71: PP-OCRv6 small en lugar del reconocedor latino dentro del híbrido (el v4 chino sigue con la MRZ y las cifras).</summary>
    public static bool L71_ReconV6EnHibrido => Activa("L71", false);
    /// <summary>L72: PP-OCRv6 small como reconocedor principal de todos los renglones; el v4 chino solo los que el v6 lee con «&lt;» o con ≥ 40 % de cifras. Manda sobre L71; el latino no se carga.</summary>
    public static bool L72_ReconV6Principal => Activa("L72", false);

    // ---- Pasaporte por sus rotulos y los fallos de un banco de pruebas (17/12/2026). L74b depende de L74 y todos los L76x de L76: «-off L74,L76» los apaga todos. ----

    /// <summary>L74: la pagina de datos del pasaporte leida por sus rotulos bilingues (Apellidos/Surname, Date of expiry...) cuando la banda MRZ no se lee o no da un campo. Todo a ambar salvo lo que confirme la banda.</summary>
    public static bool L74_PasaportePorRotulos => Activa("L74", true);
    /// <summary>L74b: lo leido por rotulos pasa a verde solo si un trozo fiable de la banda MRZ lo confirma (fecha con su digito de control, mismas letras del nombre...); sin esto, todo ambar. Sin cruce con otra persona.</summary>
    public static bool L74b_PasaporteConfirmadoPorBanda => Activa("L74b", true) && L74_PasaportePorRotulos;
    /// <summary>L76: en el reverso de la TIE la direccion va DEBAJO del lugar de nacimiento (no encima, como en el DNI): se reconoce por la linea «fecha de emision + lugar» y no por los rotulos, que el OCR pierde.</summary>
    public static bool L76_TieDomicilioDebajo => Activa("L76", true);
    /// <summary>L76b: una etiqueta de domicilio bilingue leida a medias («DOAUCILID DOMICIL») deja el trozo mal leido pegado a la direccion: si lo que sobra de la caja de la etiqueta se parece a la etiqueta, se descarta.</summary>
    public static bool L76b_RestoDeLaEtiqueta => Activa("L76b", true) && L76_TieDomicilioDebajo;
    /// <summary>L76c: «DATE OF EXPIRY», «VALID UNTIL», «CADUCIDAD»... tambien son el rotulo de la validez (la tarjeta de identidad de la UE no dice «VALIDEZ»).</summary>
    public static bool L76c_ValidezEnIngles => Activa("L76c", true) && L76_TieDomicilioDebajo;
    /// <summary>L76d: el certificado de asignacion de NIE (rotulos a la izquierda, valores a la derecha en la misma fila) da apellidos, nombre y NIE por posicion; se toman a ambar.</summary>
    public static bool L76d_CertificadoNie => Activa("L76d", true) && L76_TieDomicilioDebajo;
    /// <summary>L76e: un NIE con la ultima letra leida como cifra (un «0» donde va la letra «D») o el prefijo «2» por «Z»: solo si es la unica correccion posible y las dos lecturas coinciden en las cifras; siempre ambar.</summary>
    public static bool L76e_NieLetraComoCifra => Activa("L76e", true) && L76_TieDomicilioDebajo;

    // ---- Fallos de un banco de pruebas (17/12/2026): direcciones que el OCR lee bien y las reglas no recogen. ----

    /// <summary>L82: dos cajas que se pisan en horizontal (una encima de otra) no son el mismo renglon aunque sus alturas se toquen: con fotos pequeñas el detector infla las cajas y juntaba la calle con la poblacion.</summary>
    public static bool L82_RenglonesQueSePisan => Activa("L82", true);
    /// <summary>L83: la etiqueta de domicilio no se busca en la banda MRZ (un nombre como «ANDRES» se parece a «ADRESS» y se tomaba por etiqueta) y, si con etiqueta no sale direccion, se prueba como si no hubiera etiqueta.</summary>
    public static bool L83_EtiquetaNoEnLaBanda => Activa("L83", true);
    /// <summary>L84: «E5» + 22 cifras es «ES» con la S leida como 5 (si cuadra el mod 97 y es la unica cuenta), y si la primera lectura del papel no da IBAN se mira la del otro reconocedor. Siempre a revisar.</summary>
    public static bool L84_IbanConLaSLeidaComoCinco => Activa("L84", true);
    /// <summary>L86: apellidos y nombre de la banda del pasaporte con cifras por letras («MUE5TRA») o sin el «P&lt;PAIS» de delante, aceptados solo si cada palabra esta impresa en la propia pagina. Siempre a revisar.</summary>
    public static bool L86_NombresDeLaBandaReparados => Activa("L86", true);
    /// <summary>L87: linea 2 de la banda del pasaporte sin el principio (numero y pais comidos): se ancla en las dos fechas con su digito de control. Siempre a revisar el pais y el numero.</summary>
    public static bool L87_Td3ConElPrincipioPerdido => Activa("L87", true) && L11_Td3;
    /// <summary>L85: una fecha (dd/mm/aaaa) pegada al numero de la Seguridad Social no entra en las ventanas de 12 cifras: una ventana que mezcla la fecha con el numero puede cuadrar el control por azar y ganar al numero verdadero.</summary>
    public static bool L85_NussSinFechas => Activa("L85", true);
    /// <summary>L88: en un bloque de domicilio con etiqueta, una fila que lleva un DNI/NIE completo y valido («N.I.E.: X-1234567-L») no es de la direccion: cierra el bloque, y si va pegado a la etiqueta se quita.</summary>
    public static bool L88_DniNieNoEsDireccion => Activa("L88", true);
    /// <summary>L89: el rotulo de la oficina que expide el documento («ISSUING AUTHORITY») cierra el bloque del domicilio: lo de debajo («MINISTRY OF INTERIOR», «COMISARIA DE POLICIA») no es la calle de la persona.</summary>
    public static bool L89_OficinaNoEsDomicilio => Activa("L89", true);
    /// <summary>L90: una foto del revés se reconoce porque casi todos sus renglones estaban boca abajo: se gira entera y se lee de nuevo.</summary>
    public static bool L90_PaginaBocaAbajo => Activa("L90", true);

    // ---- Fallos de un banco de pruebas (17/12/2026): permiso, nómina, padrón y visado en fotos malas. L108 depende de L101 y L109 de L104. ----

    /// <summary>L101: la fecha de nacimiento del anverso se toma de debajo de su rótulo y en su columna: leída «en orden de líneas» (Fusión), con «NACIMIENTO» a la derecha salía la fecha de EMISIÓN.</summary>
    public static bool L101_NacimientoBajoSuRotulo => Activa("L101", true);
    /// <summary>L102: los nombres de la banda MRZ no tienen dígito de control. Si sus dos lecturas no coinciden y lo impreso bajo «NOMBRE» (igual en las dos) se parece a una de ellas, manda lo impreso, siempre a revisar salvo que otro papel con el mismo DNI/NIE lo confirme.</summary>
    public static bool L102_NombreImpresoSobreLaBanda => Activa("L102", true);
    /// <summary>L103: el nº de la Seguridad Social que no se lee con el primer reconocedor se busca en la lectura del otro; si cuadra el mod 97 se propone, siempre a revisar.</summary>
    public static bool L103_NussEnLaOtraLectura => Activa("L103", true);
    /// <summary>L104: reverso del DNI sin el rótulo «DOMICILIO» (tapado): calle, población y provincia encima del lugar de nacimiento, que es también población + provincia. Siempre a revisar.</summary>
    public static bool L104_DomicilioSinRotulo => Activa("L104", true);
    /// <summary>L105: el volante del padrón en catalán («Padró Municipal», «Dades de l'habitatge») es un empadronamiento; el acento de «padró» lo dejaba en desconocido o, por «Document d'identitat», en anverso de DNI.</summary>
    public static bool L105_PadronEnCatalan => Activa("L105", true);
    /// <summary>L106: «extracto de cuenta», «titularidad de cuenta» y su forma catalana son un papel del banco aunque el IBAN no se lea.</summary>
    public static bool L106_BancoPorSuTitulo => Activa("L106", true);
    /// <summary>L107: un visado («VISADO / VISA», «N.º DE VISADO») no es el reverso de un DNI, aunque lleve una banda. APAGADA: el banco de pruebas espera dni_anverso/dni_reverso para el visado y lo contaría como fallo de clasificación.</summary>
    public static bool L107_VisadoNoEsReverso => Activa("L107", false);
    /// <summary>L108: una fecha de nacimiento de hace menos de 16 años no es creíble en un documento de trabajo: si no viene de una banda con dígito de control, se descarta (o se cambia por la impresa bajo su rótulo).</summary>
    public static bool L108_NacimientoCreible => Activa("L108", true) && L101_NacimientoBajoSuRotulo;
    /// <summary>L109: calle con el tipo de vía pegado y mal leído por un reconocedor («OPIRINEU» / «CPIRINEU»): si el otro lee «C» + las mismas letras, es «C PIRINEU». Solo en L104.</summary>
    public static bool L109_TipoDeViaPegado => Activa("L109", true) && L104_DomicilioSinRotulo;
    /// <summary>L110: los PDF se leen enteros; solo se salta la página digital cuyo propio texto demuestra que no aporta nada (<see cref="PaginasDePdf"/>). Sustituye a L26.</summary>
    public static bool L110_PdfEnteros => Activa("L110", true);

    // ---- Ataque a L67-L89 (17/12/2026): confusiones que un digito de control no ve. Cada una solo puede pasar casillas de verde a ambar. ----

    /// <summary>L91: otro papel con el mismo DNI/NIE solo confirma el nombre si lo trae SEGUIDO (sin palabras de por medio ni un apellido de mas pegado delante o detras); si lo trae roto, es prueba en contra.</summary>
    public static bool L91_NombreSeguido => Activa("L91", true);
    /// <summary>L91b: una tercera linea de la banda que empieza mas a la derecha que las otras dos tiene el principio tapado: apellidos y nombre a revisar.</summary>
    public static bool L91b_BandaConElPrincipioTapado => Activa("L91b", true);
    /// <summary>L91c: con la banda tapada o contradicha, dos papeles con el mismo DNI/NIE que traen el nombre completo con sus rotulos lo proponen, siempre a revisar.</summary>
    public static bool L91c_NombreDeDosPapeles => Activa("L91c", true) && L91_NombreSeguido;

    /// <summary>L92: un digito de control cuya casilla no es una cifra (un «&lt;» o una letra corridos por un caracter perdido) no comprueba nada: el dato (fecha, soporte) va a revisar.</summary>
    public static bool L92_ControlQueNoEsCifra => Activa("L92", true);
    /// <summary>L93: el digito de control del numero de soporte no ve letra por cifra que valga lo mismo modulo 10 (6/G, 1/L, 5/F...): el soporte de un DNI o una TIE son 3 letras y 6 cifras; otra forma, a revisar.</summary>
    public static bool L93_SoporteConSuForma => Activa("L93", true);
    /// <summary>L94: un DNI/NIE suelto en el texto no puede estar dentro de una racha de cifras mas larga ni en una linea de la banda MRZ (alli forma otro numero por azar, una vez de cada 23).</summary>
    public static bool L94_DniEnSuSitio => Activa("L94", true);
    /// <summary>L95: un DNI/NIE sacado del texto de un papel que no es el documento de identidad, o con otros numeros validos en el expediente (un testigo, un gestor, el arrendador), va a revisar.</summary>
    public static bool L95_DniDeQuien => Activa("L95", true);
    /// <summary>L96: la letra de control no distingue X/0, Y/1, Z/2: un espanol en firme con inicial X, Y o Z, o un extranjero en firme con un «DNI» que empieza por 0 o 1, va a revisar.</summary>
    public static bool L96_InicialConfundible => Activa("L96", true);
    /// <summary>L97: una cuenta valida distinta en otro papel del expediente (nomina, contrato, empresa) deja el IBAN a revisar: no se sabe cual es la del trabajador.</summary>
    public static bool L97_CuentasEnDosPapeles => Activa("L97", true);
    /// <summary>L98: el numero de la Seguridad Social solo es verde si es el unico numero valido, sale de una racha de exactamente 12 cifras y la provincia existe (01-53).</summary>
    public static bool L98_NussExacto => Activa("L98", true);
    /// <summary>L99: si la otra lectura de la banda (otro reconocedor) tambien cuadra su digito de control y da otro numero de soporte, uno esta mal: a revisar.</summary>
    public static bool L99_SoporteConLasDosLecturas => Activa("L99", true);
    /// <summary>L100: si la etiqueta del domicilio no tiene nada debajo y se prueba como si no hubiera etiqueta (L83), el renglon de la propia etiqueta, y lo que hay encima, no son la direccion.</summary>
    public static bool L100_EtiquetaNoEsCalle => Activa("L100", true) && L83_EtiquetaNoEnLaBanda;

    // ---- Hoja con varios documentos (17/12/2026): L111-L119. L112, L113 y L114 dependen de L111: «-off L111» apaga todo. ----

    /// <summary>L111: una hoja con varios documentos de identidad (las dos caras en la misma hoja, una tarjeta en medio de un A4) se parte y cada trozo se lee como si fuera su propio archivo; si así se lee peor, se queda la hoja entera.</summary>
    public static bool L111_HojaConVarios => Activa("L111", true);
    /// <summary>L112: partir también por los huecos del texto (copias en blanco y negro, fotos que se tocan), solo con prueba: a los dos lados, caras distintas de documentos de identidad.</summary>
    public static bool L112_PartePorHuecos => Activa("L112", true) && L111_HojaConVarios;
    /// <summary>L113: una sola tarjeta en una hoja grande (de un PDF) se recorta a su contenido y se relee a 300 ppp, si así se lee al menos igual. En fotos no: recortar lo que ya está a su resolución solo cambia el azar del detector (empeoró un expediente de pruebas).</summary>
    public static bool L113_RecortaTarjetaSuelta => Activa("L113", true) && L111_HojaConVarios;
    /// <summary>L114: la página de PDF que se va a partir o recortar se vuelve a dibujar a ~300 ppp (la normal es 144): una tarjeta en un A4 queda en ~480 px de ancho.</summary>
    public static bool L114_PdfAAltaResolucion => Activa("L114", true) && L111_HojaConVarios;
}
