'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarConExcel } = require('./cargar-excel');

const { Kit } = cargarConExcel(['comun/js/texto.js', 'comun/js/excel-brigada.js']);

function hojaConTarjetas() {
  const { nuevoLibro, nuevaHoja, tarjeta } = Kit.excelBrigada;
  const libro = nuevoLibro();
  const hoja = nuevaHoja(libro, 'Resumen', { titulo: 'Resumen', anchos: [2, 16, 16] });
  hoja.getCell('B6').value = 4;
  tarjeta(hoja, { fila: 3, columna: 2, etiqueta: 'Personas', formula: 'B6*2', formato: '0' });
  tarjeta(hoja, { fila: 3, columna: 3, etiqueta: 'Con avisos', formula: 'B6', formato: '0', alerta: true });
  return { hoja };
}

test('tarjeta pone la etiqueta en mayúsculas y la cifra con su fórmula y su formato', () => {
  const { hoja } = hojaConTarjetas();
  assert.equal(hoja.getCell('B3').value, 'PERSONAS');
  assert.deepEqual({ ...hoja.getCell('B4').value }, { formula: 'B6*2' });
  assert.equal(hoja.getCell('B4').numFmt, '0');
  assert.equal(hoja.getRow(4).height, 28);
});

test('tarjeta con alerta usa el rojo en el acento y en la cifra; sin alerta, el verde azulado y el grafito', () => {
  const { hoja } = hojaConTarjetas();
  const { COLOR } = Kit.excelBrigada;
  assert.equal(hoja.getCell('B3').border.top.color.argb, COLOR.teal);
  assert.equal(hoja.getCell('B4').font.color.argb, COLOR.grafito);
  assert.equal(hoja.getCell('C3').border.top.color.argb, COLOR.alerta);
  assert.equal(hoja.getCell('C4').font.color.argb, COLOR.alerta);
  assert.equal(hoja.getCell('C4').font.size, 18);
});
