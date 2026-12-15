'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarConExcel } = require('./cargar-excel');

const contexto = cargarConExcel(['comun/js/texto.js', 'comun/js/excel-leer.js']);

async function libroConUnError() {
  const libro = new contexto.ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Hoja');
  hoja.getCell('A1').value = { error: '#N/A' };
  hoja.getCell('B1').value = 'texto';
  return libro.xlsx.writeBuffer();
}

test('una celda de error sale vacía y se cuenta', async () => {
  const leido = await contexto.Kit.excelLeer.leerLibro(await libroConUnError());
  assert.deepEqual(JSON.parse(JSON.stringify(leido.hojas[0].filas[0])), ['', 'texto']);
  assert.equal(leido.avisos.errores, 1);
});

test('con erroresComoTexto una celda de error sale como su texto (#N/A)', async () => {
  const leido = await contexto.Kit.excelLeer.leerLibro(await libroConUnError(), { erroresComoTexto: true });
  assert.deepEqual(JSON.parse(JSON.stringify(leido.hojas[0].filas[0])), ['#N/A', 'texto']);
  assert.equal(leido.avisos.errores, 1);
});
