/**
 * App.dniONie — ¿es un DNI o un NIE? La letra de control no distingue la inicial de un NIE (X, Y, Z) de la cifra que
 * vale lo mismo (0, 1, 2): «Z9362511K» leído «29362511K» pasa la comprobación. Lo distingue la nacionalidad. Quien
 * consta como español en firme se queda con su DNI; un extranjero en firme no tiene DNI, tiene un NIE; si no se sabe,
 * el número no se toca y va a revisar. Un español con inicial de NIE, o un extranjero con un «DNI» que empieza por
 * 0 o 1, tampoco cuadran: a revisar, sin tocar el número. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const DUDA = Object.freeze({
    NINGUNA: '',
    ERA_UN_NIE: 'eraUnNie',
    REVISAR: 'revisar',
    INICIAL_DUDOSA: 'inicialDudosa',
  });
  const NOTA = Object.freeze({
    eraUnNie:
      'El número se leyó como un DNI, pero la persona no es española: es un NIE con la inicial mal leída.',
    revisar:
      'El número empieza por 2 y podría ser un NIE que empieza por Z (la letra de control es la misma): compruébalo.',
    inicialDudosa:
      'La inicial del número (X, Y, Z o 0, 1, 2) no cuadra con la nacionalidad y la letra de control no la distingue: compruébalo.',
  });

  const DNI_QUE_EMPIEZA_POR_2 = /^2\d{7}[A-Z]$/;
  const NIE = /^[XYZ]\d{7}[A-Z]$/;
  const DNI_CON_CIFRA_DE_NIE = /^[01]\d{7}[A-Z]$/;
  const INICIAL_COMO_CIFRA = { X: '0', Y: '1', Z: '2' };

  const compacta = (texto) =>
    String(texto)
      .toUpperCase()
      .replace(/[\s.-]/g, '');

  /** La inicial de un NIE vale lo mismo que su cifra (X/0, Y/1, Z/2): el mismo número escrito con una u otra es el mismo. */
  const inicialComoCifra = (numero) => INICIAL_COMO_CIFRA[numero[0]] ?? numero[0];

  /** ¿Es el mismo número de documento, escrito con la inicial de NIE o con su cifra? */
  const mismoNumero = (a, b) =>
    Boolean(a) &&
    Boolean(b) &&
    a.length === b.length &&
    a.length > 1 &&
    a.slice(1) === b.slice(1) &&
    inicialComoCifra(a) === inicialComoCifra(b);

  /** Una inicial que contradice la nacionalidad en firme: un español con un NIE, o un extranjero con un 0 o un 1. */
  function inicialContradice(numero, nacionalidad) {
    if (nacionalidad.espanola === null) return false;
    return nacionalidad.espanola ? NIE.test(numero) : DNI_CON_CIFRA_DE_NIE.test(numero);
  }

  /**
   * Decide qué número va y cómo. `nacionalidad.espanola` es true o false si se sabe en firme y null si no;
   * `lecturas` son los textos (o números) de todos los papeles, para ver si otra lectura trae la «Z».
   * Devuelve { numero, verde, duda }: `verde` si puede quedar sin revisar.
   */
  function decidir(numero, nacionalidad, lecturas) {
    if (!DNI_QUE_EMPIEZA_POR_2.test(numero)) {
      const dudosa = inicialContradice(numero, nacionalidad);
      return { numero, verde: !dudosa, duda: dudosa ? DUDA.INICIAL_DUDOSA : DUDA.NINGUNA };
    }
    if (nacionalidad.espanola === null) return { numero, verde: false, duda: DUDA.REVISAR };
    if (nacionalidad.espanola) return { numero, verde: true, duda: DUDA.NINGUNA };
    const nie = `Z${numero.slice(1)}`;
    return {
      numero: nie,
      verde: lecturas.some((lectura) => compacta(lectura).includes(nie)),
      duda: DUDA.ERA_UN_NIE,
    };
  }

  raiz.App.dniONie = { DUDA, NOTA, mismoNumero, decidir };
})(typeof window !== 'undefined' ? window : globalThis);
