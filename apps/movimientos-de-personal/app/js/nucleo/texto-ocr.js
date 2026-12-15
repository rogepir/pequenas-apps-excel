/**
 * App.textoOcr — herramientas para el texto que devuelve el OCR, que siempre trae errores: letras por cifras
 * (O por 0, I por 1, S por 5…), espacios de más y palabras estropeadas. Funciones puras, sin DOM.
 * Una «línea preparada» es { texto, palabras, claves }: la línea tal cual, sus palabras y esas palabras sin
 * acentos, mayúsculas ni signos (con lo que se comparan las etiquetas, con algo de tolerancia a erratas).
 */
(function (raiz) {
  'use strict';

  const { limpiar, clave: sinAcentos } = raiz.Kit.texto;

  // Lo que el OCR suele leer en lugar de una cifra, y al revés.
  const LETRA_A_CIFRA = {
    O: '0',
    Q: '0',
    D: '0',
    I: '1',
    L: '1',
    '|': '1',
    '!': '1',
    Z: '2',
    S: '5',
    B: '8',
    G: '6',
  };
  const CIFRA_A_LETRA = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 8: 'B', 6: 'G' };
  // Erratas que se perdonan según lo larga que sea la palabra buscada.
  const LARGO_SIN_ERRATAS = 4;
  const LARGO_UNA_ERRATA = 7;
  const SOBRAN_AL_PRINCIPIO = /^[\s:.\-–—]+/;
  const SIGNOS_AL_BORDE = /^[\s,.;:()]+|[\s,.;:()]+$/g;

  /** Cambia por cifras las letras que el OCR suele confundir con ellas: «0OO1S» → «00015». */
  function comoCifras(texto) {
    return [...String(texto).toUpperCase()].map((caracter) => LETRA_A_CIFRA[caracter] ?? caracter).join('');
  }

  /** Cambia por letras las cifras que se confunden con ellas: «5» → «S». */
  function comoLetras(texto) {
    return [...String(texto).toUpperCase()].map((caracter) => CIFRA_A_LETRA[caracter] ?? caracter).join('');
  }

  /** Una palabra sin los espacios y signos de puntuación que el OCR pega a sus bordes: «(ELVIRANA,» → «ELVIRANA». */
  const sinSignosAlBorde = (palabra) => palabra.replace(SIGNOS_AL_BORDE, '');

  const claveDePalabra = (palabra) => sinAcentos(palabra).replace(/[^a-z0-9]/g, '');

  /** Las líneas no vacías de un texto, preparadas para buscar etiquetas. */
  function preparar(texto) {
    return String(texto ?? '')
      .split(/\r?\n/)
      .map((linea) => limpiar(linea))
      .filter(Boolean)
      .map((linea) => {
        const palabras = linea.split(' ');
        return { texto: linea, palabras, claves: palabras.map(claveDePalabra) };
      });
  }

  /** Distancia de edición entre dos textos cortos (letras cambiadas, quitadas o puestas de más). */
  function distancia(a, b) {
    let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const actual = [i];
      for (let j = 1; j <= b.length; j++) {
        const coste = a[i - 1] === b[j - 1] ? 0 : 1;
        actual[j] = Math.min(anterior[j] + 1, actual[j - 1] + 1, anterior[j - 1] + coste);
      }
      anterior = actual;
    }
    return anterior[b.length];
  }

  function erratasPermitidas(largo) {
    if (largo <= LARGO_SIN_ERRATAS) return 0;
    return largo <= LARGO_UNA_ERRATA ? 1 : 2;
  }

  const parecidas = (a, b) => distancia(a, b) <= erratasPermitidas(b.length);

  /** Posición de la palabra siguiente a la frase (ya en forma de claves) dentro de la línea, o -1 si no está. */
  function despuesDe(linea, frase) {
    const util = linea.claves.map((clave, indice) => ({ clave, indice })).filter((palabra) => palabra.clave);
    const objetivo = frase.join(' ');
    for (let desde = 0; desde + frase.length <= util.length; desde++) {
      const ventana = util.slice(desde, desde + frase.length);
      if (parecidas(ventana.map((palabra) => palabra.clave).join(' '), objetivo)) {
        return ventana[ventana.length - 1].indice + 1;
      }
    }
    return -1;
  }

  const comoFrase = (frase) => sinAcentos(frase).split(' ');

  /**
   * Primera línea (desde `desde`) que contiene alguna de las frases; devuelve { indice, resto } con lo que hay
   * escrito después de la frase en esa misma línea, o null.
   */
  function buscar(lineas, frases, desde = 0) {
    for (let indice = desde; indice < lineas.length; indice++) {
      for (const frase of frases) {
        const siguiente = despuesDe(lineas[indice], comoFrase(frase));
        if (siguiente >= 0) {
          const resto = lineas[indice].palabras.slice(siguiente).join(' ').replace(SOBRAN_AL_PRINCIPIO, '');
          return { indice, resto: limpiar(resto) };
        }
      }
    }
    return null;
  }

  const contiene = (lineas, frases) => buscar(lineas, frases) !== null;

  /**
   * El valor de un campo: lo que sigue a su etiqueta en la misma línea o, si no hay nada (o solo una mota del
   * OCR más corta que `minimo` letras), la línea siguiente.
   */
  function valorDe(lineas, etiquetas, minimo = 1) {
    const encontrada = buscar(lineas, etiquetas);
    if (!encontrada) return '';
    if (encontrada.resto.length >= minimo) return encontrada.resto;
    return lineas[encontrada.indice + 1]?.texto ?? '';
  }

  raiz.App.textoOcr = {
    comoCifras,
    comoLetras,
    sinSignosAlBorde,
    preparar,
    distancia,
    buscar,
    contiene,
    valorDe,
  };
})(typeof window !== 'undefined' ? window : globalThis);
