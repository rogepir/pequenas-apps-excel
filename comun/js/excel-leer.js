/**
 * Kit.excelLeer — abrir un Excel elegido por la persona y convertir cada hoja en filas de valores.
 * Usa ExcelJS (comun/lib). Pone topes para que un archivo raro no cuelgue el navegador.
 */
(function (raiz) {
  'use strict';

  const MAX_BYTES = 25 * 1024 * 1024;
  const MAX_FILAS = 50000;
  const MAX_COLUMNAS = 300;
  const EXTENSIONES = /\.(xlsx|xlsm)$/i;

  /** Comprueba nombre y tamaño antes de leer. Devuelve un mensaje de error o null. */
  function comprobarArchivo(archivo) {
    if (!archivo) return 'No se ha elegido ningún archivo.';
    if (/\.xls$/i.test(archivo.name))
      return 'Es un Excel antiguo (.xls). Ábrelo en Excel y guárdalo como .xlsx.';
    if (!EXTENSIONES.test(archivo.name)) return 'Ese archivo no es un Excel (.xlsx o .xlsm).';
    if (archivo.size === 0) return 'El archivo está vacío.';
    if (archivo.size > MAX_BYTES) return 'El archivo pesa más de 25 MB: no parece el Excel esperado.';
    return null;
  }

  /**
   * Valor visible de una celda de ExcelJS: resultado de fórmula, texto enriquecido, hipervínculo…
   * Una celda de error («#N/A») sale vacía, salvo con `erroresComoTexto`: entonces sale su texto.
   */
  function valorCelda(valor, contador, erroresComoTexto) {
    if (valor === null || valor === undefined) return '';
    if (valor instanceof Date) return valor;
    if (typeof valor !== 'object') {
      if (raiz.Kit.texto.esErrorExcel(valor)) contador.errores++;
      return valor;
    }
    if (valor.error) {
      contador.errores++;
      return erroresComoTexto ? String(valor.error) : '';
    }
    return valorCompuesto(valor, contador);
  }

  /** Celdas con fórmula, texto enriquecido o hipervínculo: lo que se ve en pantalla. */
  function valorCompuesto(valor, contador) {
    if (valor.formula !== undefined || valor.sharedFormula !== undefined) {
      if (valor.result === undefined) contador.formulasSinValor++;
      return valor.result ?? '';
    }
    if (valor.richText) return valor.richText.map((trozo) => trozo.text).join('');
    if (valor.text !== undefined) return valor.text;
    return '';
  }

  /** Convierte una hoja de ExcelJS en un array de filas (array de valores), empezando en la fila 1. */
  function filasDeHoja(hoja, contador, erroresComoTexto) {
    if (hoja.rowCount > MAX_FILAS || hoja.columnCount > MAX_COLUMNAS) {
      throw new Error(
        `La hoja «${hoja.name}» es demasiado grande (más de ${MAX_FILAS} filas o ${MAX_COLUMNAS} columnas).`,
      );
    }
    const filas = [];
    hoja.eachRow({ includeEmpty: true }, (fila, numeroFila) => {
      const valores = [];
      for (let col = 1; col <= hoja.columnCount; col++) {
        valores.push(valorCelda(fila.getCell(col).value, contador, erroresComoTexto));
      }
      filas[numeroFila - 1] = valores;
    });
    for (let i = 0; i < filas.length; i++) filas[i] = filas[i] || [];
    return filas;
  }

  /**
   * Lee el libro completo. Devuelve { hojas: [{ nombre, filas }], avisos: { errores, formulasSinValor } }.
   * @param {ArrayBuffer} contenido
   * @param {{erroresComoTexto?: boolean}} [opciones] con `erroresComoTexto`, una celda de error sale como «#N/A»
   */
  async function leerLibro(contenido, { erroresComoTexto = false } = {}) {
    const libro = new raiz.ExcelJS.Workbook();
    try {
      await libro.xlsx.load(contenido);
    } catch {
      throw new Error('No se ha podido abrir: el archivo está dañado, tiene contraseña o no es un Excel.');
    }
    const contador = { errores: 0, formulasSinValor: 0 };
    const hojas = libro.worksheets.map((hoja) => ({
      nombre: hoja.name,
      filas: filasDeHoja(hoja, contador, erroresComoTexto),
    }));
    return { hojas, avisos: contador };
  }

  /** Lee un File del navegador (selector o arrastrar) y devuelve lo mismo que leerLibro. */
  async function leerArchivo(archivo, opciones) {
    const error = comprobarArchivo(archivo);
    if (error) throw new Error(error);
    return leerLibro(await archivo.arrayBuffer(), opciones);
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.excelLeer = { comprobarArchivo, leerLibro, leerArchivo, MAX_FILAS, MAX_COLUMNAS };
})(typeof window !== 'undefined' ? window : globalThis);
