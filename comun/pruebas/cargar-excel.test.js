'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarConExcel } = require('./cargar-excel');

const contexto = cargarConExcel(['comun/js/texto.js', 'comun/js/excel-leer.js', 'comun/js/excel-brigada.js']);

test('un libro escrito con excelBrigada se vuelve a leer con excelLeer', async () => {
  const { Kit } = contexto;
  const libro = Kit.excelBrigada.nuevoLibro();
  const hoja = Kit.excelBrigada.nuevaHoja(libro, 'Prueba', { titulo: 'Título', anchos: [3, 20, 12] });
  Kit.excelBrigada.cabecera(hoja, 3, 2, ['Concepto', 'Cantidad'], [1]);
  hoja.getCell(4, 2).value = 'Menús';
  hoja.getCell(4, 3).value = 12;
  const contenido = await libro.xlsx.writeBuffer();
  const leido = await Kit.excelLeer.leerLibro(contenido);
  assert.equal(leido.hojas[0].nombre, 'Prueba');
  assert.deepEqual(JSON.parse(JSON.stringify(leido.hojas[0].filas[3])), ['', 'Menús', 12]);
  assert.equal(leido.avisos.errores, 0);
});

test('escribirFila pone los valores desde la columna dada, con estilo y formato en las celdas con formato', () => {
  const { excelBrigada } = contexto.Kit;
  const libro = excelBrigada.nuevoLibro();
  const hoja = excelBrigada.nuevaHoja(libro, 'Filas', { titulo: 'Filas', anchos: [3, 20, 12] });
  excelBrigada.escribirFila(hoja, 4, excelBrigada.PRIMERA_COLUMNA, ['Menús', 12], 'texto', [
    undefined,
    excelBrigada.FORMATO.entero,
  ]);
  assert.equal(hoja.getCell(4, 2).value, 'Menús');
  assert.equal(hoja.getCell(4, 3).value, 12);
  assert.equal(hoja.getCell(4, 3).numFmt, excelBrigada.FORMATO.entero);
  assert.equal(hoja.getCell(4, 3).alignment.horizontal, 'right');
  assert.equal(hoja.getCell(4, 2).alignment, undefined);
});
