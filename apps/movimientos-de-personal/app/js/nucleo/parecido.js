/**
 * App.parecido — cuánto se parecen dos textos cortos (nombres de calle, de municipio, etiquetas).
 * Es el algoritmo de los «bloques coincidentes» (Ratcliff/Obershelp) de la biblioteca estándar de Python
 * (`difflib.SequenceMatcher`, sin la heurística de «autojunk» porque los textos son cortos):
 * parecido = 2 · letras en común / letras de los dos textos, de 0 (nada) a 1 (iguales). Se usa este y no la
 * distancia de edición porque los umbrales de la lectura de domicilios (0,82, 0,86…) se midieron con él.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const MARGEN = 1e-9; // para no descartar por error de redondeo un parecido que justo llega al corte

  /** Para cada letra de `b`, en qué posiciones aparece. */
  function posiciones(b) {
    const donde = new Map();
    for (let j = 0; j < b.length; j++) donde.set(b[j], [...(donde.get(b[j]) ?? []), j]);
    return donde;
  }

  /** El trozo más largo que `a[alo..ahi)` y `b[blo..bhi)` tienen en común: { i, j, largo } (el primero si hay empate). */
  function trozoMasLargo(a, b, donde, [alo, ahi, blo, bhi]) {
    let mejor = { i: alo, j: blo, largo: 0 };
    let largos = new Map();
    for (let i = alo; i < ahi; i++) {
      const nuevos = new Map();
      for (const j of donde.get(a[i]) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const largo = (largos.get(j - 1) ?? 0) + 1;
        nuevos.set(j, largo);
        if (largo > mejor.largo) mejor = { i: i - largo + 1, j: j - largo + 1, largo };
      }
      largos = nuevos;
    }
    return mejor;
  }

  /** Cuántas letras suman los trozos comunes: el más largo, y luego lo que queda a cada lado de él. */
  function letrasEnComun(a, b) {
    const donde = posiciones(b);
    const pendientes = [[0, a.length, 0, b.length]];
    let suma = 0;
    while (pendientes.length > 0) {
      const [alo, ahi, blo, bhi] = pendientes.pop();
      const { i, j, largo } = trozoMasLargo(a, b, donde, [alo, ahi, blo, bhi]);
      if (largo === 0) continue;
      suma += largo;
      if (alo < i && blo < j) pendientes.push([alo, i, blo, j]);
      if (i + largo < ahi && j + largo < bhi) pendientes.push([i + largo, ahi, j + largo, bhi]);
    }
    return suma;
  }

  /** El texto como se compara: sin tildes, en minúsculas, solo letras y cifras separadas por un espacio. */
  const forma = (texto) =>
    raiz.Kit.texto
      .clave(texto)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  /** Parecido entre dos textos, de 0 a 1 (dos textos vacíos son iguales). */
  function ratio(a, b) {
    const total = a.length + b.length;
    return total === 0 ? 1 : (2 * letrasEnComun(a, b)) / total;
  }

  /** Dos textos de tan distinto largo no pueden llegar al parecido `corte`: no hace falta compararlos. */
  function demasiadoDistintos(a, b, corte) {
    const [corto, largo] = a.length < b.length ? [a.length, b.length] : [b.length, a.length];
    return corto * (2 - corte) < corte * largo - MARGEN;
  }

  /**
   * La posibilidad que más se parece a `palabra`, o null si ninguna llega a `corte`. En un empate gana la
   * que va después por orden alfabético (así lo hace `difflib.get_close_matches`).
   */
  function mejorParecida(palabra, posibilidades, corte) {
    let mejor = null;
    let mejorRatio = -1;
    for (const candidata of posibilidades) {
      if (demasiadoDistintos(candidata, palabra, corte)) continue;
      const parecido = ratio(candidata, palabra);
      if (parecido < corte) continue;
      if (parecido > mejorRatio || (parecido === mejorRatio && candidata > mejor)) {
        mejor = candidata;
        mejorRatio = parecido;
      }
    }
    return mejor;
  }

  raiz.App = raiz.App || {};
  raiz.App.parecido = { forma, ratio, mejorParecida };
})(typeof window !== 'undefined' ? window : globalThis);
