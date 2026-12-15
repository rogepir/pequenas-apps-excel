'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { Kit } = cargar(['comun/js/texto.js', 'comun/js/fechas.js']);
const F = Kit.fechas;
const fecha = (iso) => Kit.texto.fecha(iso);

test('indiceDia cuenta desde el lunes (0) hasta el domingo (6)', () => {
  assert.equal(F.indiceDia(fecha('2026-09-07')), 0);
  assert.equal(F.indiceDia(fecha('2026-09-12')), 5);
  assert.equal(F.indiceDia(fecha('2026-09-13')), 6);
});

test('lunesDe devuelve el lunes de la semana, también cruzando de año', () => {
  assert.equal(F.corta(F.lunesDe(fecha('2026-09-07'))), '07/09/2026');
  assert.equal(F.corta(F.lunesDe(fecha('2026-09-13'))), '07/09/2026');
  assert.equal(F.corta(F.lunesDe(fecha('2027-01-01'))), '28/12/2026');
});

test('sumarDias y semanasEntre', () => {
  assert.equal(F.corta(F.sumarDias(fecha('2028-02-28'), 1)), '29/02/2028');
  assert.equal(F.corta(F.sumarDias(fecha('2026-12-31'), 1)), '01/01/2027');
  assert.equal(F.semanasEntre(fecha('2026-09-07'), fecha('2026-10-05')), 4);
  assert.equal(F.semanasEntre(fecha('2026-09-07'), fecha('2026-08-31')), -1);
});

test('larga y corta escriben la fecha en castellano', () => {
  assert.equal(F.larga(fecha('2026-09-02')), 'miércoles, 2 de septiembre de 2026');
  assert.equal(F.larga(fecha('2028-02-29')), 'martes, 29 de febrero de 2028');
  assert.equal(F.corta(fecha('2026-03-05')), '05/03/2026');
});

test('hay 7 días y 12 meses con su nombre', () => {
  assert.equal(F.DIAS.length, 7);
  assert.equal(F.MESES.length, 12);
  assert.equal(F.DIAS[F.indiceDia(fecha('2026-12-13'))], 'domingo');
});

test('desdeLocal usa el día del reloj local, no el de UTC', () => {
  const tarde = new Date(2026, 11, 31, 23, 30); // 31/12/2026 a las 23:30 locales
  assert.equal(F.corta(F.desdeLocal(tarde)), '31/12/2026');
});
