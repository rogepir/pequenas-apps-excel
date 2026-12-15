'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { Kit } = cargar(['comun/js/texto.js']);
const { fecha, fechaIso, partesDeFecha } = Kit.texto;

test('fecha sin opciones sigue limitando los años a 2000-2100 y acepta ISO y dd/mm/aaaa', () => {
  assert.equal(fechaIso(fecha('2026-11-25')), '2026-11-25');
  assert.equal(fechaIso(fecha('25-11-2026')), '2026-11-25');
  assert.equal(fecha('25/11/1999'), null);
  assert.equal(fecha('25/11/2101'), null);
  assert.equal(fecha('31/04/2026'), null);
});

test('fecha con anioMin y anioMax cambia el rango de años (también en Date y en números de serie)', () => {
  const rango = { anioMin: 1900, anioMax: 9999 };
  assert.equal(fechaIso(fecha('01/01/1950', rango)), '1950-01-01');
  assert.equal(fechaIso(fecha('01/01/9999', rango)), '9999-01-01');
  assert.equal(fecha('31/12/1899', rango), null);
  assert.equal(fechaIso(fecha(new Date(Date.UTC(1950, 5, 1)), rango)), '1950-06-01');
  assert.equal(fechaIso(fecha(18264, rango)), '1950-01-01'); // número de serie de Excel
  assert.equal(fecha(18264), null);
});

test('soloEspanola rechaza ISO, separadores mezclados y texto sobrante', () => {
  const estricta = { soloEspanola: true };
  assert.equal(fechaIso(fecha('5/3/2026', estricta)), '2026-03-05');
  assert.equal(fechaIso(fecha(' 05.03.2026 ', estricta)), '2026-03-05');
  for (const texto of ['2026-03-05', '05/03-2026', '05/03/2026 08:00', '5/3/26'])
    assert.equal(fecha(texto, estricta), null, texto);
  // Sin la opción, el modo flexible de siempre sí los acepta.
  assert.equal(fechaIso(fecha('05/03-2026')), '2026-03-05');
});

test('partesDeFecha separa día, mes y año sin comprobar el calendario', () => {
  assert.deepEqual({ ...partesDeFecha('31/02/2026') }, { anio: 2026, mes: 2, dia: 31 });
  assert.deepEqual({ ...partesDeFecha('2026-11-25') }, { anio: 2026, mes: 11, dia: 25 });
  assert.equal(partesDeFecha('mañana'), null);
  assert.equal(partesDeFecha('2026-11-25', { soloEspanola: true }), null);
});
