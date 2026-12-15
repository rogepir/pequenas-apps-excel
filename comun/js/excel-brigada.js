/**
 * Kit.excelBrigada — escribir Excel con el estilo común de todas las apps (sistema visual «Brigada»).
 * Envuelve ExcelJS para que cada app solo diga QUÉ escribe, no cómo se pinta.
 */
(function (raiz) {
  'use strict';

  const PRIMERA_COLUMNA = 2; // la columna A de las hojas es solo margen
  const FUENTE = 'Aptos';
  const COLOR = {
    grafito: 'FF22262B',
    gris: 'FF5C646C',
    gris100: 'FFE9ECEE',
    gris50: 'FFF4F6F7',
    separador: 'FFEEF0F2',
    teal: 'FF1F6F6A',
    tealOscuro: 'FF174F4B',
    tealClaro: 'FFE3EFEE',
    entradaFondo: 'FFEAF2FB',
    entradaTexto: 'FF1D4F91',
    subtitulo: 'FFAEB4BB',
    alerta: 'FFC0392B',
    blanco: 'FFFFFFFF',
  };
  const PESTANA = { indice: 'FF22262B', maestros: 'FF5C646C', producto: 'FFB07A12', resultados: 'FF1F6F6A' };
  const FORMATO = {
    euros: '#,##0.00 €;(#,##0.00 €);"–"',
    euros3: '#,##0.000 €;(#,##0.000 €);"–"',
    entero: '#,##0;(#,##0);"–"',
    cantidad: '#,##0.000;(#,##0.000);"–"',
    porcentaje: '0.0%;(0.0%);"–"',
    fecha: 'dd/mm/yyyy',
  };

  const TAMANO_CIFRA_TARJETA = 18;
  const ALTO_CIFRA_TARJETA = 28;

  const relleno = (color) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: color } });
  const fuente = (color, extra = {}) => ({ name: FUENTE, size: 10, color: { argb: color }, ...extra });
  const lineaInferior = { bottom: { style: 'thin', color: { argb: COLOR.separador } } };

  /** Estilos de celda con nombre: la misma idea que los NamedStyle de las plantillas. */
  const ESTILO = {
    texto: (c) => Object.assign(c, { font: fuente(COLOR.grafito), border: lineaInferior }),
    entrada: (c) => Object.assign(c, { font: fuente(COLOR.entradaTexto), fill: relleno(COLOR.entradaFondo) }),
    formula: (c) => Object.assign(c, { font: fuente(COLOR.grafito), border: lineaInferior }),
    cabecera: (c) =>
      Object.assign(c, {
        font: fuente(COLOR.grafito, { size: 9, bold: true }),
        fill: relleno(COLOR.gris100),
        border: { bottom: { style: 'medium', color: { argb: COLOR.grafito } } },
      }),
    seccion: (c) =>
      Object.assign(c, { font: fuente(COLOR.gris, { size: 8, bold: true }), fill: relleno(COLOR.gris50) }),
    subtotal: (c) =>
      Object.assign(c, { font: fuente(COLOR.tealOscuro, { bold: true }), fill: relleno(COLOR.tealClaro) }),
    total: (c) =>
      Object.assign(c, { font: fuente(COLOR.blanco, { size: 11, bold: true }), fill: relleno(COLOR.teal) }),
    leyenda: (c) => Object.assign(c, { font: fuente(COLOR.gris, { size: 8 }) }),
  };

  /** Libro nuevo, sin autor real, que Excel recalcula al abrir. */
  function nuevoLibro() {
    const libro = new raiz.ExcelJS.Workbook();
    libro.creator = 'Demo';
    libro.lastModifiedBy = 'Demo';
    libro.calcProperties = { fullCalcOnLoad: true };
    return libro;
  }

  /**
   * Hoja con banda de título grafito, sin cuadrícula y lista para A4.
   * @param {{titulo: string, subtitulo?: string, anchos: number[], rol?: string, filaCabecera?: number}} opciones
   *   anchos: ancho de cada columna desde la A (la A es el margen).
   */
  function nuevaHoja(libro, nombre, { titulo, subtitulo = '', anchos, rol = 'producto', filaCabecera }) {
    const hoja = libro.addWorksheet(nombre, {
      views: [{ showGridLines: false, ...(filaCabecera ? { state: 'frozen', ySplit: filaCabecera } : {}) }],
      properties: { tabColor: { argb: PESTANA[rol] } },
    });
    hoja.columns = anchos.map((width) => ({ width }));
    const ultima = anchos.length;
    hoja.getRow(1).height = 34;
    for (let col = 2; col <= ultima; col++) hoja.getCell(1, col).fill = relleno(COLOR.grafito);
    Object.assign(hoja.getCell(1, 2), {
      value: titulo,
      font: fuente(COLOR.blanco, { size: 18, bold: true }),
      alignment: { vertical: 'middle', indent: 1 },
    });
    Object.assign(hoja.getCell(1, ultima), {
      value: subtitulo,
      font: fuente(COLOR.subtitulo, { size: 9 }),
      alignment: { vertical: 'middle', horizontal: 'right' },
    });
    hoja.pageSetup = {
      paperSize: 9,
      orientation: ultima > 7 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      ...(filaCabecera ? { printTitlesRow: `${filaCabecera}:${filaCabecera}` } : {}),
    };
    hoja.headerFooter = { oddFooter: '&L&A&CPágina &P de &N&R&D' };
    return hoja;
  }

  /** Aplica un estilo a las celdas de una fila entre dos columnas (incluidas). */
  function estiloFila(hoja, fila, desde, hasta, estilo) {
    for (let col = desde; col <= hasta; col++) ESTILO[estilo](hoja.getCell(fila, col));
  }

  /** Escribe una fila de cabecera; las columnas numéricas se alinean a la derecha. */
  function cabecera(hoja, fila, primeraCol, titulos, columnasNumericas = []) {
    titulos.forEach((titulo, i) => {
      const celda = hoja.getCell(fila, primeraCol + i);
      celda.value = titulo;
      ESTILO.cabecera(celda);
      if (columnasNumericas.includes(i)) celda.alignment = { horizontal: 'right' };
    });
    hoja.getRow(fila).height = 22;
  }

  /**
   * Tarjeta de resumen (KPI): la etiqueta en mayúsculas pequeñas en `fila` y, justo debajo, la cifra grande
   * calculada con una fórmula. Con `alerta` el acento y la cifra van en rojo (para «con avisos», «errores»…).
   * @param {{fila: number, columna: number, etiqueta: string, formula: string, formato: string, alerta?: boolean}} datos
   *   formula: sin el «=» inicial, como pide ExcelJS.
   */
  function tarjeta(hoja, { fila, columna, etiqueta, formula, formato, alerta = false }) {
    const acento = alerta ? COLOR.alerta : COLOR.teal;
    const fondo = relleno(COLOR.gris50);
    const rotulo = ESTILO.leyenda(hoja.getCell(fila, columna));
    Object.assign(rotulo, {
      value: etiqueta.toUpperCase(),
      fill: fondo,
      border: { top: { style: 'thick', color: { argb: acento } } },
      alignment: { indent: 1, vertical: 'middle' },
    });
    const cifra = ESTILO.formula(hoja.getCell(fila + 1, columna));
    Object.assign(cifra, {
      value: { formula },
      numFmt: formato,
      fill: fondo,
      border: {},
      alignment: { indent: 1, vertical: 'middle' },
      font: fuente(alerta ? COLOR.alerta : COLOR.grafito, { size: TAMANO_CIFRA_TARJETA, bold: true }),
    });
    hoja.getRow(fila + 1).height = ALTO_CIFRA_TARJETA;
  }

  /**
   * Escribe una fila de valores desde la columna `primeraCol` con un estilo de ESTILO.
   * `formatos[i]` es el formato numérico de la celda i (si lo lleva, también se alinea a la derecha).
   */
  function escribirFila(hoja, fila, primeraCol, valores, estilo, formatos = []) {
    valores.forEach((valor, i) => {
      const celda = hoja.getCell(fila, primeraCol + i);
      celda.value = valor;
      ESTILO[estilo](celda);
      if (formatos[i]) Object.assign(celda, { numFmt: formatos[i], alignment: { horizontal: 'right' } });
    });
  }

  async function aBlob(libro) {
    const contenido = await libro.xlsx.writeBuffer();
    return new Blob([contenido], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.excelBrigada = {
    PRIMERA_COLUMNA,
    COLOR,
    FORMATO,
    ESTILO,
    nuevoLibro,
    nuevaHoja,
    estiloFila,
    cabecera,
    escribirFila,
    tarjeta,
    aBlob,
  };
})(typeof window !== 'undefined' ? window : globalThis);
