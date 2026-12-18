/**
 * App.paginasPdf — qué se lee de un PDF (L-01): hasta 20 páginas, cada una pasada a imagen al doble de
 * resolución (sin pasar de un lado máximo, para no gastar memoria) y leída como una foto más. Quien escanea todo
 * el expediente en un solo PDF no pierde el banco ni el DNI por estar en la página 4: solo se salta la página
 * digital (la que trae su propio texto) cuyo texto demuestra que no aporta nada. Funciones puras: el motor de
 * PDF y el canvas están en pantalla/pdf.js.
 */
(function (raiz) {
  'use strict';

  const { clasificador, buscadores, textoOcr } = raiz.App;

  const MAX_PAGINAS = 20;
  // Menos letras que estas no bastan para juzgar la página por su texto (un pie de página sobre una foto).
  const LETRAS_MINIMAS = 200;
  const TIPOS_DE_CONTINUACION = [clasificador.TIPO.SEGURIDAD_SOCIAL, clasificador.TIPO.NOMINA];
  const TIPOS_SIN_DATOS = [clasificador.TIPO.OTRO, clasificador.TIPO.DESCARTABLE];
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
   * Cuántas páginas de un PDF se leen: las 20 primeras, y menos si la tanda no admite más.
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

  const contarLetras = (texto) => (texto.match(/\p{L}/gu) ?? []).length;

  /**
   * ¿Se puede saltar una página digital sin perder nada? La primera nunca, ni la que trae pocas letras (la
   * escaneada no trae texto: se lee siempre), ni la que lleva un IBAN o un NUSS. Sí la que su propio texto
   * clasifica como un papel sin datos que interesen, o como la continuación de una vida laboral o de una nómina.
   * @param {number} numero  posición de la página en el PDF, desde 0
   * @param {string} texto  el texto propio de la página
   * @param {string} tipoAnterior  tipo de la última página leída de este mismo archivo
   */
  function sePuedeSaltar(numero, texto, tipoAnterior) {
    if (numero === 0 || contarLetras(texto) < LETRAS_MINIMAS) return false;
    const lineas = textoOcr.preparar(texto);
    if (buscadores.iban(lineas).valor || buscadores.nussValidosDeTexto(lineas).size > 0) return false;
    const { tipo } = clasificador.clasificar(texto);
    return TIPOS_SIN_DATOS.includes(tipo) || (tipo === tipoAnterior && TIPOS_DE_CONTINUACION.includes(tipo));
  }

  raiz.App.paginasPdf = { MAX_PAGINAS, esPdf, escalaDe, plan, avisoDeOmitidas, sePuedeSaltar };
})(typeof window !== 'undefined' ? window : globalThis);
