/**
 * App.excelComun — lo que comparten los tres Excels de la app (ronda, ficha de alta y finiquito):
 * la celda de entrada azul con marco, la lista desplegable, la fecha de referencia y la impresión en A4.
 */
(function (raiz) {
  'use strict';

  const { FORMATO, ESTILO } = raiz.Kit.excelBrigada;

  const ALTO_FILA = 20;
  const FORMATO_HORAS = '0.0" h";(0.0" h");"–"';
  const COLOR_MARCO_ENTRADA = 'FFB9D0EC';
  const LINEA_ENTRADA = { style: 'thin', color: { argb: COLOR_MARCO_ENTRADA } };
  const BORDE_ENTRADA = {
    top: LINEA_ENTRADA,
    left: LINEA_ENTRADA,
    bottom: LINEA_ENTRADA,
    right: LINEA_ENTRADA,
  };
  const NOTA_FECHA_DE_REFERENCIA = 'Referencia para la edad, la caducidad de los documentos y los avisos.';
  const MARGEN_CABECERA_PIE = 0.3; // pulgadas
  /** Márgenes en pulgadas: la ronda (muy ancha) los lleva más estrechos que las fichas. */
  const MARGENES = Object.freeze({
    ronda: { lateral: 0.4, vertical: 0.5 },
    ficha: { lateral: 0.5, vertical: 0.6 },
  });

  /**
   * Celda de entrada (azul, con marco). Sin dato queda vacía de verdad (null), nunca con un texto vacío (M-10).
   * @param {string} [formato] formato numérico de Excel (fechas, horas…)
   */
  function escribirEntrada(celda, valor, formato) {
    ESTILO.entrada(celda);
    celda.border = BORDE_ENTRADA;
    celda.value = valor ?? null;
    if (formato) celda.numFmt = formato;
    return celda;
  }

  /** Validación de celda para elegir de una lista; `rango` sale de App.excelListas.hojaDeListas. */
  function validacionDeLista(rango, error = 'Elige un valor de la lista.') {
    return {
      type: 'list',
      allowBlank: true,
      showErrorMessage: true,
      formulae: [rango],
      errorTitle: 'Valor no admitido',
      error,
    };
  }

  /**
   * «Fecha de …» con su celda de entrada a la derecha y una nota más allá. Es la «fecha de referencia»
   * que usan las fórmulas (edad, caducidad, avisos) en lugar de HOY(). Devuelve la celda de la fecha.
   */
  function escribirFechaDeReferencia(hoja, { fila, columna, etiqueta, fecha }) {
    ESTILO.seccion(hoja.getCell(fila, columna)).value = etiqueta;
    const celda = escribirEntrada(hoja.getCell(fila, columna + 1), fecha, FORMATO.fecha);
    const nota = ESTILO.leyenda(hoja.getCell(fila, columna + 2));
    nota.value = NOTA_FECHA_DE_REFERENCIA;
    return celda;
  }

  /** Área de impresión, centrada en la página, con los márgenes de `MARGENES.ronda` o `MARGENES.ficha`. */
  function ajustarImpresion(hoja, areaDeImpresion, { lateral, vertical }) {
    hoja.pageSetup.printArea = areaDeImpresion;
    hoja.pageSetup.horizontalCentered = true;
    hoja.pageSetup.margins = {
      left: lateral,
      right: lateral,
      top: vertical,
      bottom: vertical,
      header: MARGEN_CABECERA_PIE,
      footer: MARGEN_CABECERA_PIE,
    };
  }

  raiz.App.excelComun = {
    ALTO_FILA,
    FORMATO_HORAS,
    MARGENES,
    escribirEntrada,
    validacionDeLista,
    escribirFechaDeReferencia,
    ajustarImpresion,
  };
})(typeof window !== 'undefined' ? window : globalThis);
