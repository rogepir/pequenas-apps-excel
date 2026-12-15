/**
 * Kit.dinero — importes. Las apps cuentan en céntimos enteros (así las sumas no dejan decimales
 * sueltos) y solo pasan a euros al escribir o al enseñar.
 */
(function (raiz) {
  'use strict';

  const CENTIMOS_POR_EURO = 100;

  /** 1,25 € → 125 céntimos (redondeado al céntimo). */
  function aCentimos(euros) {
    return Math.round(euros * CENTIMOS_POR_EURO);
  }

  /** 125 céntimos → 1,25 €. */
  function aEuros(centimos) {
    return centimos / CENTIMOS_POR_EURO;
  }

  /** Un importe en euros redondeado al céntimo. */
  function redondear(euros) {
    return aEuros(aCentimos(euros));
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.dinero = { CENTIMOS_POR_EURO, aCentimos, aEuros, redondear };
})(typeof window !== 'undefined' ? window : globalThis);
