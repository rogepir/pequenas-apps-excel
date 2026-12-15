/**
 * App.excelFiniquito — la ficha de finiquito de una persona: datos de la baja, hasta 4 líneas de importes
 * y, con fórmulas, devengos, descuentos y líquido a percibir. Usa las piezas de App.excelFicha.
 */
(function (raiz) {
  'use strict';

  const { LINEAS_FINIQUITO, TIPO_DEVENGO, TIPO_DESCUENTO } = raiz.App.constantes;
  const { excelFicha: ficha, excelListas, excelComun, especificacion, formulas: F } = raiz.App;
  const { FORMATO, ESTILO, estiloFila, nuevoLibro, nuevaHoja, cabecera } = raiz.Kit.excelBrigada;
  const { letra } = excelListas;
  const { ALTO_FILA, escribirEntrada, validacionDeLista } = excelComun;

  const ANCHOS = [2, 34, 34, 22, 18];
  const LISTAS_DEL_FINIQUITO = ['centros', 'motivosBaja', 'conceptos', 'sino'];
  const COL_CONCEPTO = 2;
  const COL_TIPO = 3;
  const COL_CANTIDAD = 4;
  const COL_IMPORTE = 5;
  const COLUMNAS_NUMERICAS = [2, 3]; // posición de «Cantidad» e «Importe» en la cabecera, para alinearlas a la derecha
  const FORMATO_CANTIDAD = '#,##0.##';
  const FILAS_ENTRE_LINEAS_Y_TOTALES = 2;

  /** Escribe una línea de importes: concepto (lista), tipo (fórmula), cantidad e importe. */
  function escribirLinea(hoja, fila, linea, rangos) {
    const concepto = escribirEntrada(hoja.getCell(fila, COL_CONCEPTO), linea.concepto);
    concepto.dataValidation = validacionDeLista(rangos.conceptos, 'Elige un concepto de la lista.');
    const tipo = ESTILO.formula(hoja.getCell(fila, COL_TIPO));
    tipo.value = {
      formula: F.buscar(`${letra(COL_CONCEPTO)}${fila}`, rangos.tiposDeLinea, rangos.conceptos),
    };
    escribirEntrada(hoja.getCell(fila, COL_CANTIDAD), linea.cantidad, FORMATO_CANTIDAD);
    escribirEntrada(hoja.getCell(fila, COL_IMPORTE), linea.importe, FORMATO.euros);
    hoja.getRow(fila).height = ALTO_FILA;
  }

  /** Escribe la cabecera y las 4 líneas de importes; devuelve el rango de filas { primera, ultima }. */
  function escribirLineas(hoja, fila, lineas, rangos) {
    cabecera(
      hoja,
      fila,
      COL_CONCEPTO,
      ['Concepto', 'Tipo de línea', 'Cantidad', 'Importe'],
      COLUMNAS_NUMERICAS,
    );
    const primera = fila + 1;
    for (let i = 0; i < LINEAS_FINIQUITO; i++) escribirLinea(hoja, primera + i, lineas[i] ?? {}, rangos);
    return { primera, ultima: primera + LINEAS_FINIQUITO - 1 };
  }

  /** Devengos, descuentos y líquido (devengos − descuentos), siempre con fórmula. */
  function escribirTotales(hoja, fila, { primera, ultima }) {
    const tipos = `${letra(COL_TIPO)}${primera}:${letra(COL_TIPO)}${ultima}`;
    const importes = `${letra(COL_IMPORTE)}${primera}:${letra(COL_IMPORTE)}${ultima}`;
    const filas = [
      ['Devengos', `SUMIF(${tipos},"${TIPO_DEVENGO}",${importes})`, 'subtotal'],
      ['Descuentos', `SUMIF(${tipos},"${TIPO_DESCUENTO}",${importes})`, 'subtotal'],
      ['Líquido a percibir', `${letra(COL_IMPORTE)}${fila}-${letra(COL_IMPORTE)}${fila + 1}`, 'total'],
    ];
    filas.forEach(([etiqueta, formula, estilo], i) => {
      estiloFila(hoja, fila + i, COL_CONCEPTO, COL_IMPORTE, estilo);
      hoja.getCell(fila + i, COL_CONCEPTO).value = etiqueta;
      Object.assign(hoja.getCell(fila + i, COL_IMPORTE), { value: { formula }, numFmt: FORMATO.euros });
    });
    return fila + filas.length;
  }

  /**
   * Libro de la ficha de finiquito: hoja «Finiquito» y hoja «Listas».
   * @param {object} datos  los datos tipados de App.armado.datosFiniquito (con `lineas`)
   * @param {Date} fecha  fecha de elaboración
   */
  function construir(datos, fecha) {
    const libro = nuevoLibro();
    const hoja = nuevaHoja(libro, 'Finiquito', {
      titulo: 'Finiquito',
      subtitulo: `Ficha del ${raiz.Kit.fechas.corta(fecha)}`,
      anchos: ANCHOS,
      rol: 'resultados',
    });
    const rangos = excelListas.hojaDeListas(
      libro,
      'Valores admitidos en la ficha',
      excelListas.bloquesDeDatos(LISTAS_DEL_FINIQUITO),
    );
    const secciones = ficha.seccionesDe(especificacion.finiquito(), (e) =>
      especificacion.IDENTIDAD.includes(e.clave) ? 'Trabajador' : 'Baja',
    );
    ficha.escribirFecha(hoja, fecha);
    const comprobaciones = { dni: ficha.COMPROBACION_DNI };
    const disposicion = ficha.disponer(secciones);
    let fila = ficha.escribirSecciones(hoja, disposicion, datos, comprobaciones, rangos, COL_IMPORTE);
    estiloFila(hoja, fila, COL_CONCEPTO, COL_IMPORTE, 'seccion');
    hoja.getCell(fila++, COL_CONCEPTO).value = 'IMPORTES';
    const lineas = escribirLineas(hoja, fila, datos.lineas ?? [], rangos);
    fila = escribirTotales(hoja, lineas.ultima + FILAS_ENTRE_LINEAS_Y_TOTALES, lineas);
    ficha.ajustarHoja(hoja, fila, COL_IMPORTE);
    return libro;
  }

  raiz.App.excelFiniquito = { construir };
})(typeof window !== 'undefined' ? window : globalThis);
