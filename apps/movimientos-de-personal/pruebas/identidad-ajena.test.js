'use strict';

/** Un pasaporte de otra persona junto al DNI no se mezcla con él. Datos inventados. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { lecturaPaginas, lecturaCombinada } = App;
const { td1, td3 } = constructores(App);
const HOY = fecha('16/03/2026');

const dni = [
  'APELLIDOS\nQUISPEROMERO LAVADO\nNOMBRE\nJORGELINO\nSEXO\nM\nFECHA DE NACIMIENTO\n14 03 1991',
  ...td1({ apellidos: 'QUISPEROMERO<LAVADO', nombre: 'JORGELINO', sexo: 'M', nacimiento: '910314' }),
].join('\n');
const pasaporte = (opciones) =>
  td3({ pais: 'ESP', numero: 'AB1234567', personal: '', ...opciones }).join('\n');
const combinar = (...textos) =>
  plano(
    lecturaCombinada.combinar(
      textos.map((texto) => lecturaPaginas.leer(texto, HOY)),
      HOY,
    ),
  );

test('el pasaporte de otra persona (otros apellidos y otra fecha) no cambia lo del DNI', () => {
  const ajeno = pasaporte({ apellidos: 'RUNDELAVO<MARCIANO', nombre: 'FERMINIO', nacimiento: '840909' });
  const resultado = combinar(ajeno, dni);
  assert.equal(resultado.valores.nombre, 'Jorgelino');
  assert.equal(resultado.valores.nacimiento, '14/03/1991');
});

test('el pasaporte de la misma persona sí se acepta', () => {
  const propio = pasaporte({
    apellidos: 'QUISPEROMERO<LAVADO',
    nombre: 'JORGELINO',
    nacimiento: '910314',
    sexo: 'M',
  });
  const resultado = combinar(dni, propio);
  assert.equal(resultado.valores.nombre, 'Jorgelino');
});

test('si solo difiere la fecha (los apellidos son los mismos), no se descarta pero va a revisar', () => {
  const casi = pasaporte({
    apellidos: 'QUISPEROMERO<LAVADO',
    nombre: 'JORGELINO',
    nacimiento: '880101',
    sexo: 'M',
  });
  const resultado = combinar(casi, dni);
  assert.ok(resultado.notas.nacimiento, 'la fecha queda con nota');
});
