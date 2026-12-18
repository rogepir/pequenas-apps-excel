'use strict';

/**
 * Los apellidos y el nombre cuando la banda MRZ pierde los «<<» que los separan: el reparto es el del anverso, en
 * verde solo lo que la banda confirma letra a letra. Textos y bandas inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { lecturaPaginas, lecturaCombinada } = App;
const { td1 } = constructores(App);
const HOY = fecha('16/03/2026');

const anverso = (apellidos, nombre) =>
  `APELLIDOS\n${apellidos}\nNOMBRE\n${nombre}\nSEXO\nF\nNACIONALIDAD\nESP\nFECHA DE NACIMIENTO\n14 03 1991\nNUMERO\n00002951F`;
const banda = (opciones, cambia) => {
  const [l1, l2, l3] = td1(opciones);
  return [l1, l2, cambia ? cambia(l3) : l3].join('\n');
};
const combinar = (...textos) =>
  plano(
    lecturaCombinada.combinar(
      textos.map((texto) => lecturaPaginas.leer(texto, HOY)),
      HOY,
    ),
  );
const SIN_SEPARAR = (linea) => linea.replace('<<', '<');

test('banda sin «<<»: el reparto de apellidos y nombre es el del anverso, en verde si las letras coinciden', () => {
  const resultado = combinar(anverso('VALDERRIEL OSTRAMA', 'ELVIRANA'), banda({}, SIN_SEPARAR));
  assert.equal(resultado.valores.apellidos, 'Valderriel Ostrama');
  assert.equal(resultado.valores.nombre, 'Elvirana');
  assert.equal(resultado.notas.apellidos, undefined);
  assert.equal(resultado.notas.nombre, undefined);
});

test('banda sin «<<» y con el relleno del final leído como letras: las mismas letras siguen confirmando', () => {
  const resultado = combinar(
    anverso('VALDERRIEL OSTRAMA', 'ELVIRANA'),
    banda({}, (linea) => SIN_SEPARAR(linea).replace(/<+$/, 'KKKK')),
  );
  assert.equal(resultado.valores.nombre, 'Elvirana');
  assert.equal(resultado.notas.nombre, undefined);
});

test('banda sin «<<» cuyas letras solo se parecen al anverso: se toma el anverso, a revisar', () => {
  const resultado = combinar(anverso('VALDERRIEL OSTRAMA', 'ELVIRANO'), banda({}, SIN_SEPARAR));
  assert.equal(resultado.valores.nombre, 'Elvirano');
  assert.ok(resultado.notas.nombre, 'una letra distinta: no lo confirma la banda');
  assert.ok(resultado.notas.apellidos);
});

test('banda sin «<<» y un anverso que no se parece (otra persona o un campo que falta): no se adopta', () => {
  const resultado = combinar(anverso('GARCIA', 'MARIA'), banda({}, SIN_SEPARAR));
  assert.equal(resultado.valores.nombre, 'Maria', 'se deja lo impreso, pero sin confirmar');
  assert.ok(resultado.notas.apellidos, 'lo que no cuadra va a revisar');
});

test('banda con sus «<<»: nada cambia, el anverso y la banda se confirman entre sí', () => {
  const resultado = combinar(anverso('VALDERRIEL OSTRAMA', 'ELVIRANA'), banda({}));
  assert.equal(resultado.valores.apellidos, 'Valderriel Ostrama');
  assert.equal(resultado.notas.apellidos, undefined);
});
