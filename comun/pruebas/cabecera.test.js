'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { Kit } = cargar(['comun/js/texto.js', 'comun/js/excel-cabecera.js']);
// Los objetos nacen en otro contexto de Node: se comparan como JSON.
const plano = (valor) => JSON.parse(JSON.stringify(valor));
const campos = {
  requeridos: { nombre: ['residente'], plato: ['plato', 'producto'] },
  opcionales: { obs: ['notas'] },
};

test('encuentra la cabecera debajo de una portada y localiza cada columna', () => {
  const filas = [['Portada'], [], ['', ' Producto ', 'RESIDENTE', 'Notas']];
  assert.deepEqual(plano(Kit.excelCabecera.buscar(filas, campos)), {
    fila: 2,
    columnas: { nombre: 2, plato: 1, obs: 3 },
  });
});

test('los campos opcionales pueden faltar', () => {
  const resultado = Kit.excelCabecera.buscar([['Residente', 'Plato']], campos);
  assert.deepEqual(plano(resultado.columnas), { nombre: 0, plato: 1 });
});

test('devuelve null si falta un campo requerido o la cabecera está demasiado abajo', () => {
  assert.equal(Kit.excelCabecera.buscar([['Residente']], campos), null);
  const lejos = [...Array(20).fill([]), ['Residente', 'Plato']];
  assert.equal(Kit.excelCabecera.buscar(lejos, campos), null);
});
