/**
 * App.letrasDeLaCalle — cifras coladas en el nombre de una calle («C. MAJ0R» → «C. MAJOR»). Es seguro porque ningún
 * nombre de vía mezcla cifras y letras dentro de una palabra, pero no si hay dos cifras seguidas: «11DESETEMBRE» es un
 * 11 pegado a «de setembre», no dos «I». Una palabra que acaba en cifra es el nombre con el portal pegado. Lo que se
 * toca va siempre a revisar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const MIN_LETRAS = 3; // una palabra con menos letras no es un nombre del que fiarse
  const A_LETRA = { 0: 'O', 1: 'I', 5: 'S', 8: 'B' };
  const RE_NUMERO_PEGADO = /\d{2,}/;
  const RE_CIFRA = /\d/g;

  const esCifra = (letra) => letra >= '0' && letra <= '9';

  /** Cada cifra suelta pasa a su letra, pero solo si todas la tienen, no hay dos seguidas y no acaba en cifra. */
  function sinCifras(palabra) {
    const cifras = palabra.match(RE_CIFRA) ?? [];
    if (esCifra(palabra.at(-1)) || RE_NUMERO_PEGADO.test(palabra)) return palabra;
    if (cifras.some((cifra) => !(cifra in A_LETRA))) return palabra;
    return palabra.replace(RE_CIFRA, (cifra) => A_LETRA[cifra]);
  }

  /** ¿Es una palabra del nombre (con letras de sobra y alguna cifra mezclada)? */
  const esGarabato = (palabra) =>
    [...palabra].filter((letra) => /\p{L}/u.test(letra)).length >= MIN_LETRAS && /\d/.test(palabra);

  /**
   * Arregla las cifras del nombre de la calle; el portal (la primera pieza que empieza por cifra) y lo que va
   * detrás no se tocan.
   * @returns {{texto: string, cambiado: boolean}}
   */
  function reparar(domicilio) {
    const piezas = String(domicilio ?? '').split(' ');
    let hayPortal = false;
    const arregladas = piezas.map((pieza) => {
      if (hayPortal) return pieza;
      if (esGarabato(pieza)) return sinCifras(pieza);
      if (esCifra(pieza[0] ?? '')) hayPortal = true;
      return pieza;
    });
    const texto = arregladas.join(' ');
    return { texto, cambiado: texto !== domicilio };
  }

  raiz.App.letrasDeLaCalle = { reparar };
})(typeof window !== 'undefined' ? window : globalThis);
