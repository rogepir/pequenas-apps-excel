'use strict';

/** Tarjeta de residencia con «DATE OF EXPIRY» y la nacionalidad impresa que confirma la de la banda. Datos inventados. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { lecturaPaginas, lecturaCombinada } = App;
const { td1 } = constructores(App);
const HOY = fecha('16/03/2026');

const banda = (opciones) =>
  td1({
    apellidos: 'QUISPEROMERO<LAVADO',
    nombre: 'JORGELINO',
    sexo: 'M',
    nacionalidad: 'COL',
    opcional: 'X0002681J',
    ...opciones,
  }).join('\n');
const tarjeta = (nacionalidad) =>
  [
    'TARJETA DE RESIDENCIA DE FAMILIAR DE CIUDADANO DE LA UNION',
    'SEX',
    'M',
    'NATIONALITY',
    nacionalidad,
    'DATE OF EXPIRY',
    '22 07 2031',
    banda(),
  ].join('\n');
const combinar = (texto) => plano(lecturaCombinada.combinar([lecturaPaginas.leer(texto, HOY)], HOY));

test('«DATE OF EXPIRY» da la caducidad de la tarjeta de la UE', () => {
  const pagina = plano(lecturaPaginas.leer(tarjeta('COLOMBIA'), HOY));
  assert.equal(pagina.visual.caducidad, '22/07/2031');
});

test('la nacionalidad impresa que dice lo mismo que la banda la deja en verde', () => {
  const resultado = combinar(tarjeta('COLOMBIA'));
  assert.equal(resultado.valores.nacionalidad, 'Colombiana');
  assert.equal(resultado.notas.nacionalidad, undefined);
});

test('una nacionalidad impresa que contradice a la banda no se da por buena', () => {
  const resultado = combinar(tarjeta('MARRUECOS'));
  assert.ok(resultado.notas.nacionalidad);
});
