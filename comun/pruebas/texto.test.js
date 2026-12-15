'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { Kit } = cargar(['comun/js/texto.js']);
const { clave, limpiar, limpiarSiEsTexto, enFrase, numero, fecha, fechaIso, esFilaTotal } = Kit.texto;
const { plural, comparar, primeraMayuscula, dosCifras, diaYMes, hoyIso } = Kit.texto;

test('clave quita acentos, mayúsculas y espacios', () => {
  assert.equal(clave('  Café   CON leche '), 'cafe con leche');
});

test('limpiar quita caracteres invisibles', () => {
  assert.equal(limpiar('a​b  c'), 'a b c');
});

test('enFrase solo cambia textos en mayúsculas', () => {
  assert.equal(enFrase('ACEITE DE OLIVA'), 'Aceite de oliva');
  assert.equal(enFrase('Pan de molde'), 'Pan de molde');
});

test('numero entiende formatos españoles y con euro', () => {
  assert.equal(numero('1.234,50 €'), 1234.5);
  assert.equal(numero('3,2'), 3.2);
  assert.equal(numero(7), 7);
  assert.ok(Number.isNaN(numero('abc')));
});

test('fechaIso entiende texto y número de serie de Excel', () => {
  assert.equal(fechaIso(fecha('03/11/2025')), '2025-11-03');
  assert.equal(fechaIso(fecha(45964)), '2025-11-03');
  assert.equal(fecha('31/02/2026'), null);
});

test('esFilaTotal reconoce filas de totales', () => {
  assert.ok(esFilaTotal('TOTAL general'));
  assert.ok(!esFilaTotal('Tomate'));
});

test('limpiarSiEsTexto solo acepta textos y recorta al máximo', () => {
  assert.equal(limpiarSiEsTexto('  hola   mundo ', 6), 'hola m');
  assert.equal(limpiarSiEsTexto(42, 10), '');
  assert.equal(limpiarSiEsTexto(null, 10), '');
  assert.equal(limpiarSiEsTexto({ toString: () => 'x' }, 10), '');
});

test('plural pone el número delante o donde esté la almohadilla', () => {
  assert.equal(plural(1, 'línea', 'líneas'), '1 línea');
  assert.equal(plural(0, 'línea', 'líneas'), '0 líneas');
  assert.equal(plural(3, '# línea se ignora', '# líneas se ignoran'), '3 líneas se ignoran');
  assert.equal(plural(1, '# línea se ignora', '# líneas se ignoran'), '1 línea se ignora');
});

test('comparar ordena textos y números', () => {
  assert.deepEqual(['b', 'a', 'c'].sort(comparar), ['a', 'b', 'c']);
  assert.equal(comparar(2, 2), 0);
});

test('dosCifras y diaYMes escriben fechas cortas', () => {
  assert.equal(dosCifras(7), '07');
  assert.equal(dosCifras(12), '12');
  assert.equal(diaYMes('2026-11-05'), '05/11');
});

test('primeraMayuscula solo toca la primera letra', () => {
  assert.equal(primeraMayuscula('noviembre'), 'Noviembre');
  assert.equal(primeraMayuscula(''), '');
  assert.equal(primeraMayuscula('ñu del Sur'), 'Ñu del Sur');
});

test('hoyIso usa el día local, no el de UTC', () => {
  assert.equal(hoyIso(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  assert.equal(hoyIso(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});
