'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { Kit } = cargar(['comun/js/texto.js', 'comun/js/fechas.js']);
const fecha = (texto) => Kit.texto.fecha(texto);

test('diasEntre cuenta días de calendario, también cruzando febrero bisiesto y de año', () => {
  assert.equal(Kit.fechas.diasEntre(fecha('2026-03-16'), fecha('2026-04-15')), 30);
  assert.equal(Kit.fechas.diasEntre(fecha('2028-02-28'), fecha('2028-03-01')), 2);
  assert.equal(Kit.fechas.diasEntre(fecha('2026-12-31'), fecha('2027-01-01')), 1);
  assert.equal(Kit.fechas.diasEntre(fecha('2026-03-16'), fecha('2026-03-16')), 0);
  assert.equal(Kit.fechas.diasEntre(fecha('2026-03-16'), fecha('2026-03-10')), -6);
});
