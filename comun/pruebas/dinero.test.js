'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { aCentimos, aEuros, redondear } = cargar(['comun/js/dinero.js']).Kit.dinero;

test('pasa de euros a céntimos y vuelta sin decimales sueltos', () => {
  assert.equal(aCentimos(1.1), 110);
  assert.equal(aCentimos(0.29), 29);
  assert.equal(aEuros(125), 1.25);
});

test('redondear deja el importe en céntimos', () => {
  assert.equal(redondear(2.3456), 2.35);
  assert.equal(redondear(0.1 + 0.2), 0.3);
});
