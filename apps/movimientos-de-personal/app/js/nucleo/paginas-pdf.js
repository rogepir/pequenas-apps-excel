/**
 * App.paginasPdf — qué se lee de un PDF (L-01): hasta 10 páginas, cada una pasada a imagen al doble de
 * resolución (sin pasar de un lado máximo, para no gastar memoria) y leída como una foto más. Funciones puras:
 * el motor de PDF y el canvas están en pantalla/pdf.js.
 */
(function (raiz) {
  'use strict';

  const MAX_PAGINAS = 10;
  const ESCALA = 2; // píxeles por punto del PDF (una página A4 de 595×842 puntos pasa a unos 1190×1684)
  const LADO_MAXIMO = 2000;
  const ES_PDF = /^application\/pdf$|\.pdf$/i;

  /** ¿El archivo es un PDF? (por su tipo o, si el navegador no lo da, por su extensión) */
  const esPdf = (archivo) => ES_PDF.test(archivo.type ?? '') || ES_PDF.test(archivo.name ?? '');

  /** Cuánto ampliar una página de `ancho`×`alto` puntos: el doble, o menos si así pasaría del lado máximo. */
  function escalaDe(ancho, alto) {
    return Math.min(ESCALA, LADO_MAXIMO / Math.max(ancho, alto));
  }

  /**
   * Cuántas páginas de un PDF se leen: las 10 primeras, y menos si la tanda no admite más.
   * @param {number} total  páginas del PDF
   * @param {number} disponibles  páginas que aún caben en la tanda
   * @returns {{leer: number, omitidas: number}}
   */
  function plan(total, disponibles = Infinity) {
    const leer = Math.max(0, Math.min(total, MAX_PAGINAS, disponibles));
    return { leer, omitidas: total - leer };
  }

  /** Frase para decir que no se leen todas las páginas ('' si se leen todas). */
  function avisoDeOmitidas(nombre, total, leer) {
    if (leer >= total) return '';
    const limite =
      leer < MAX_PAGINAS ? 'la tanda no admite más páginas' : `solo se leen ${MAX_PAGINAS} páginas`;
    return `«${nombre}» tiene ${total} páginas y ${limite}: se leen las ${leer} primeras.`;
  }

  raiz.App.paginasPdf = { esPdf, escalaDe, plan, avisoDeOmitidas };
})(typeof window !== 'undefined' ? window : globalThis);
