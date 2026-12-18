/**
 * App.buscadores — buscar un dato dentro de todo el texto de una página, sin depender de su etiqueta, y solo
 * darlo si pasa su comprobación: el IBAN y el NUSS (de App.buscadoresBanco), un DNI/NIE con letra válida (con
 * guiones o puntos) y la validez de un anverso si es plausible. Funciones puras; las líneas son las de App.textoOcr.preparar.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const { identificadores, mrzLineas, buscadoresBanco } = raiz.App;

  // ---- DNI / NIE en el texto ------------------------------------------------------------------------
  const NIE_EN_TEXTO = /[XYZ]\d{7}[A-Z]/g;
  const DNI_EN_TEXTO = /\d{8}[A-Z]/g;
  const LETRA = /[A-Z]/;
  const SOBRAN_EN_DOCUMENTO = /[\s\-.]/g;

  /** Los DNI/NIE con letra válida de una línea (con espacios, guiones o puntos de por medio), en orden NIE y DNI. */
  function documentosDeLinea(texto) {
    const compacta = texto.toUpperCase().replace(SOBRAN_EN_DOCUMENTO, '');
    const hallados = [...compacta.matchAll(NIE_EN_TEXTO), ...compacta.matchAll(DNI_EN_TEXTO)];
    return hallados
      .filter((hallado) => !LETRA.test(compacta[hallado.index + hallado[0].length] ?? ''))
      .map((hallado) => identificadores.documento(hallado[0]))
      .filter((comprobado) => comprobado.estado === ESTADO.VALIDO)
      .map((comprobado) => comprobado.valor);
  }

  /** ¿Es un DNI/NIE con su letra bien? */
  const documentoValido = (valor) => identificadores.documento(valor).estado === ESTADO.VALIDO;

  /**
   * El primer DNI/NIE con su letra bien que aparece en cualquier línea (sin etiqueta), salvo en las líneas de la
   * MRZ: de ahí sale con su propia comprobación. Sirve de respaldo cuando el número no está donde se espera.
   */
  function dniEnTexto(lineas) {
    for (const linea of lineas) {
      if (mrzLineas.parecida(linea.texto)) continue;
      const [primero] = documentosDeLinea(linea.texto);
      if (primero) return primero;
    }
    return '';
  }

  // ---- validez del anverso --------------------------------------------------------------------
  const ANIOS_DE_VENTANA = 15; // una validez cae a ±15 años de hoy como mucho
  const ANIOS_TRAS_NACIMIENTO = 1; // y como pronto un año después del nacimiento

  const sumarAnios = (fecha, anios) =>
    new Date(Date.UTC(fecha.getUTCFullYear() + anios, fecha.getUTCMonth(), fecha.getUTCDate()));

  /**
   * ¿Puede ser esta la validez de un documento de identidad? Cae a menos de 15 años de hoy y al menos un año
   * después del nacimiento (una «validez» que roza el nacimiento es esa misma fecha mal asignada).
   */
  function validezPlausible(validez, nacimiento, hoy) {
    if (validez < sumarAnios(hoy, -ANIOS_DE_VENTANA) || validez > sumarAnios(hoy, ANIOS_DE_VENTANA))
      return false;
    return !nacimiento || validez >= sumarAnios(nacimiento, ANIOS_TRAS_NACIMIENTO);
  }

  raiz.App.buscadores = {
    ...buscadoresBanco,
    dniEnTexto,
    documentoValido,
    validezPlausible,
  };
})(typeof window !== 'undefined' ? window : globalThis);
