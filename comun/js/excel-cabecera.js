/**
 * Kit.excelCabecera — encontrar la fila de cabecera de una hoja que llega con portada, avisos
 * o filas vacías por encima, y saber en qué columna está cada dato.
 */
(function (raiz) {
  'use strict';

  const MAX_FILAS_BUSQUEDA = 15;

  /** Columna de cada campo dentro de una fila: el primer título que coincide con algún alias. */
  function columnasDeFila(fila, campos) {
    const titulos = fila.map((celda) => raiz.Kit.texto.clave(celda));
    const columnas = {};
    for (const [campo, alias] of Object.entries(campos)) {
      const indice = titulos.findIndex((titulo) => titulo !== '' && alias.includes(titulo));
      if (indice !== -1) columnas[campo] = indice;
    }
    return columnas;
  }

  /**
   * Busca, entre las primeras filas, la primera que lleva todos los campos requeridos.
   * Los alias se escriben ya sin acentos ni mayúsculas (como los deja Kit.texto.clave).
   * @param {Array<Array>} filas filas de la hoja (Kit.excelLeer)
   * @param {{requeridos: Object<string, string[]>, opcionales?: Object<string, string[]>}} campos
   * @returns {{fila: number, columnas: Object<string, number>} | null} fila: posición en `filas`
   */
  function buscar(filas, { requeridos, opcionales = {} }, maxFilas = MAX_FILAS_BUSQUEDA) {
    for (let fila = 0; fila < Math.min(filas.length, maxFilas); fila++) {
      const columnas = columnasDeFila(filas[fila] || [], { ...requeridos, ...opcionales });
      if (Object.keys(requeridos).every((campo) => campo in columnas)) return { fila, columnas };
    }
    return null;
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.excelCabecera = { MAX_FILAS_BUSQUEDA, buscar };
})(typeof window !== 'undefined' ? window : globalThis);
