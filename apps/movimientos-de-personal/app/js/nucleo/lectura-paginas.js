/**
 * App.lecturaPaginas — qué datos salen de cada tipo de página (O-01, O-05, L-07 a L-11): anverso y reverso del
 * documento de identidad, pasaporte, permiso de conducción, resguardo de extranjería, certificado de la UE,
 * certificado o captura del banco, papel de la Seguridad Social y nómina. Cada dato se lee de su etiqueta y solo
 * cuenta si pasa su comprobación. Funciones puras: de un texto de OCR a la página leída:
 *  - `tipo`: qué página es (App.clasificador.TIPO); `clasificacion`: cuánta confianza hay en ello ({ confianza, nivel,
 *    motivo, doble }) y si la página es el anverso y el reverso a la vez.
 *  - `visual`: lo leído y comprobado, por clave del formulario (y `referencia`, `bic`, `titular`).
 *  - `descartados`: lo que se leyó pero no pasa su comprobación, para avisar.
 *  - `notas`: por qué un dato de esta página debe revisarse siempre; `avisos`: frases de aviso de la página entera.
 *  - `codigosPostales`: los códigos postales escritos en la página, cada uno con su línea y la de encima (para dar el
 *    código postal de la persona cuando su documento no lo imprime: App.codigoPostalLeido).
 *  - `padron`: en un volante de empadronamiento, las poblaciones y la calle que trae escritas, para contrastarlas con
 *    el documento de identidad (App.padronContraste).
 *  - `comprobado`: lo que se ha comprobado de un dato con una tabla (código postal, población, calle), para su origen.
 *  - `mrz`: la zona de lectura mecánica leída (solo en páginas de identidad).
 *  - `cotejo`: lo que sirve para confirmar a la persona con este papel (App.cotejo).
 *  - `ubicacion`: { archivo, pagina } de donde salió, si quien llama lo dice; `cajas`: dónde está cada dato en la
 *    foto, si quien llama da las palabras del motor con sus cajas (App.cajas).
 */
(function (raiz) {
  'use strict';

  const { clasificador, textoOcr, lecturaCampos, lecturaPermiso, lecturaExtranjeria, lecturaPapeles } =
    raiz.App;
  const { cotejo, cajas, mrz, domicilio, buscadores, buscadoresAnverso, fechas } = raiz.App;
  const { codigoPostalLeido, padronContraste, renglones } = raiz.App;
  const { lecturaPasaporte, lecturaAnverso, lecturaCertificadoNie } = raiz.App;
  const { TIPO } = clasificador;

  const TIPOS_CON_MRZ = [TIPO.ANVERSO, TIPO.REVERSO, TIPO.PASAPORTE, TIPO.VISADO];

  const LECTORES = {
    [TIPO.ANVERSO]: (resultado, lineas) => lecturaCampos.leerIdentidad(resultado, lineas, 'numero'),
    [TIPO.REVERSO]: domicilio.leer,
    [TIPO.PASAPORTE]: (resultado, lineas) => lecturaCampos.leerIdentidad(resultado, lineas, 'personal'),
    [TIPO.PERMISO]: lecturaPermiso.leer,
    [TIPO.EXTRANJERIA]: lecturaExtranjeria.leerResguardo,
    [TIPO.CERTIFICADO_UE]: lecturaExtranjeria.leerCertificadoUe,
    [TIPO.BANCO]: (resultado, lineas) => lecturaPapeles.leerBanco(resultado, lineas, TIPO.BANCO),
    [TIPO.BANCO_APP]: (resultado, lineas) => lecturaPapeles.leerBanco(resultado, lineas, TIPO.BANCO_APP),
    [TIPO.SEGURIDAD_SOCIAL]: lecturaPapeles.leerSeguridadSocial,
    [TIPO.NOMINA]: lecturaPapeles.leerNomina,
  };

  /**
   * La validez del anverso de un documento de identidad es plausible (a menos de 15 años de hoy y al menos un
   * año después del nacimiento). Si no, es otra fecha mal asignada: no se rellena y se deja para avisar.
   */
  function depurarValidez(resultado, hoy) {
    const validez = fechas.leer(resultado.visual.caducidad ?? '').valor;
    if (!validez) return;
    const nacimiento = fechas.leer(resultado.visual.nacimiento ?? '').valor;
    if (buscadores.validezPlausible(validez, nacimiento, hoy)) return;
    resultado.descartados.caducidad = resultado.crudos.caducidad ?? resultado.visual.caducidad;
    delete resultado.visual.caducidad;
    delete resultado.crudos.caducidad;
  }

  /** Pone un dato hallado por un buscador de rótulos (con su crudo) y quita el descartado de ese dato. */
  function ponerHallado(resultado, dato, valor) {
    resultado.visual[dato] = valor;
    resultado.crudos[dato] = valor;
    delete resultado.descartados[dato];
  }

  /** Si la lectura por etiquetas no dio la validez o el sexo, se buscan por sus rótulos (varios idiomas, cifras mal leídas). */
  function completarAnverso(resultado, lineas, hoy) {
    depurarValidez(resultado, hoy);
    if (!resultado.visual.caducidad) {
      const validez = buscadoresAnverso.validez(lineas, resultado.visual.nacimiento, hoy);
      if (validez) ponerHallado(resultado, 'caducidad', validez);
    }
    if (!resultado.visual.sexo) {
      const sexo = buscadoresAnverso.sexo(lineas);
      if (sexo) ponerHallado(resultado, 'sexo', sexo);
    }
  }

  /** Las líneas de la página como texto: rehechas con las cajas de las palabras si se tienen. */
  function lineasDe(lineas, palabras) {
    const visuales = renglones.lineasVisuales(palabras);
    return visuales.length > 0 ? visuales : lineas.map((linea) => linea.texto);
  }

  const paginaVacia = (tipo, ubicacion) => ({
    tipo,
    visual: {},
    descartados: {},
    notas: {},
    avisos: [],
    crudos: {},
    comprobado: {},
    mrz: null,
    cotejo: null,
    cajas: {},
    codigosPostales: [],
    ubicacion,
  });

  /** Lo que se lee además del lector de su tipo: códigos postales, padrón y los rótulos de cada documento. */
  function completarConOtrosLectores(resultado, { texto, lineas, origen, hoy }) {
    const { tipo } = resultado;
    const lineasPlanas = lineasDe(lineas, origen.palabras);
    resultado.codigosPostales = codigoPostalLeido.recoger(lineasPlanas);
    if (tipo === TIPO.EMPADRONAMIENTO) resultado.padron = padronContraste.leer(lineasPlanas);
    if ([TIPO.ANVERSO, TIPO.REVERSO].includes(tipo)) lecturaAnverso.completar(resultado, texto, origen, hoy);
    lecturaPasaporte.completar(resultado, texto, origen, hoy);
    lecturaCertificadoNie.completar(resultado, texto, origen);
  }

  /**
   * Lee una página de OCR. La MRZ solo se busca en las páginas de un documento de identidad (la de una tarjeta
   * suele ir en el reverso, la de un pasaporte en su única página).
   * @param {string} texto  lo que leyó el motor
   * @param {Date} hoy
   * @param {{archivo?: number, pagina?: number, palabras?: object[], ancho?: number, alto?: number}} [origen]  de qué
   *   archivo y página viene, las palabras del motor con sus cajas (ver App.cajas) si se quiere saber dónde está cada
   *   dato en la foto, y el tamaño de la imagen que midió esas cajas (distingue una tarjeta de un folio)
   */
  function leer(texto, hoy, origen = {}) {
    const { ancho, alto, palabras } = origen;
    const { tipo, confianza, nivel, motivo, doble } = clasificador.clasificar(texto, {
      hoy,
      ancho,
      alto,
      palabras,
    });
    const ubicacion = origen.archivo ? { archivo: origen.archivo, pagina: origen.pagina ?? 1 } : null;
    const resultado = { ...paginaVacia(tipo, ubicacion), clasificacion: { confianza, nivel, motivo, doble } };
    if (TIPOS_CON_MRZ.includes(tipo)) resultado.mrz = mrz.leer(texto, hoy);
    // Una página con el anverso y el reverso a la vez se lee con los dos lectores.
    const lectores = doble ? [LECTORES[TIPO.ANVERSO], LECTORES[TIPO.REVERSO]] : [LECTORES[tipo]];
    const lineas = textoOcr.preparar(texto);
    for (const lector of lectores) lector?.(resultado, lineas, origen.palabras);
    if (tipo === TIPO.OTRO) lecturaPapeles.leerNussDePaginaCorta(resultado, lineas);
    if (tipo === TIPO.ANVERSO) completarAnverso(resultado, lineas, hoy);
    completarConOtrosLectores(resultado, { texto, lineas, origen, hoy });
    resultado.cotejo = cotejo.huella(texto, resultado);
    if (origen.palabras) resultado.cajas = cajas.deLaPagina(origen.palabras, resultado);
    return resultado;
  }

  raiz.App.lecturaPaginas = { leer };
})(typeof window !== 'undefined' ? window : globalThis);
