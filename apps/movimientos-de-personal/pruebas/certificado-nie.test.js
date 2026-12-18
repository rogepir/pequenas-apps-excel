'use strict';

/** Certificado de asignación de NIE: rótulos a la izquierda y valores a la derecha, todo a revisar. Datos inventados. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { lecturaPaginas, lecturaCertificadoNie, clasificadorTipos } = App;
const { letraDni } = constructores(App);
const HOY = fecha('16/03/2026');

const NIE = `Z9131487${letraDni('29131487')}`;
const CERTIFICADO = [
  'CERTIFICADO DE ASIGNACIÓN DE NÚMERO DE IDENTIDAD DE EXTRANJERO',
  'Apellidos:        MORVANDELI QUISTARRO',
  'Nombre:           YASMINARA',
  'Nacionalidad:     MARRUECOS',
  `N.I.E.:           Z-9131487-${NIE.slice(-1)}`,
].join('\n');

test('el certificado de NIE se lee por la posición de sus rótulos y va a revisar', () => {
  const pagina = plano(lecturaPaginas.leer(CERTIFICADO, HOY));
  assert.equal(pagina.tipo, clasificadorTipos.TIPO.EXTRANJERIA);
  assert.deepEqual(pagina.visual.apellidos, ['MORVANDELI', 'QUISTARRO']);
  assert.deepEqual(pagina.visual.nombre, ['YASMINARA']);
  assert.equal(pagina.visual.dni, NIE);
  assert.match(pagina.notas.apellidos, /certificado de asignación de NIE/);
});

test('el NIE se lee con la «2» por «Z» y con la letra final leída como cifra solo si cuadra', () => {
  assert.equal(lecturaCertificadoNie.leerNie(`2-9131487-${NIE.slice(-1)}`), NIE);
  assert.equal(lecturaCertificadoNie.leerNie('Z-9131487-9'), '');
});

test('un papel sin el título del certificado no se toma por uno', () => {
  const pagina = plano(lecturaPaginas.leer(CERTIFICADO.split('\n').slice(1).join('\n'), HOY));
  assert.notEqual(pagina.tipo, clasificadorTipos.TIPO.EXTRANJERIA);
});
