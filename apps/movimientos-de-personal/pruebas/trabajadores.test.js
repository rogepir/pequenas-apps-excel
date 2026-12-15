'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');

const { App } = cargarApp();
const { trabajadores } = App;
const HOY = fecha('16/03/2026');

const VALORES = {
  apellidos: 'Apellidos Demo 01',
  nombre: 'Persona 01',
  dni: '0000 1234-s',
  caducidad: '20/05/2030',
  nacimiento: '12/04/1994',
  sexo: 'Mujer',
  nacionalidad: 'Española',
  domicilio: 'Calle Demo 1',
  cp: '28001',
  poblacion: 'Madrid',
  provincia: 'Madrid',
  telefono: '600112233',
  correo: 'persona01@ejemplo.es',
  nuss: '28 00000123 20',
  iban: 'ES88 9999 0001 4612 3456 7890',
  estudios: 'Bachillerato',
  estadoCivil: 'Soltero/a',
};

test('se guardan 14 datos y la clave es el DNI normalizado; nunca IBAN ni domicilio (M-11)', () => {
  assert.equal(trabajadores.CAMPOS_GUARDADOS.length, 14);
  const { coleccion, dni } = trabajadores.guardar(trabajadores.vacia(), VALORES, HOY);
  assert.equal(dni, '00001234S');
  const guardado = coleccion['00001234S'];
  assert.equal(Object.keys(guardado.datos).length, 14);
  assert.ok(!('iban' in guardado.datos) && !('domicilio' in guardado.datos));
  assert.ok(!JSON.stringify(coleccion).includes('4612'));
  assert.equal(guardado.ultimoUso, '2026-03-16');
});

test('sin un DNI/NIE válido no se guarda', () => {
  for (const dni of ['', '00001234Q', 'abc']) {
    const resultado = trabajadores.guardar(trabajadores.vacia(), { ...VALORES, dni }, HOY);
    assert.ok(resultado.error, dni);
    assert.equal(resultado.coleccion, undefined);
  }
});

test('la última escritura gana, pero un campo vacío no pisa un dato guardado', () => {
  const primera = trabajadores.guardar(trabajadores.vacia(), VALORES, HOY).coleccion;
  const segunda = trabajadores.guardar(
    primera,
    { dni: '00001234S', telefono: '611223344', correo: '' },
    HOY,
  ).coleccion;
  const datos = segunda['00001234S'].datos;
  assert.equal(datos.telefono, '611223344');
  assert.equal(datos.correo, 'persona01@ejemplo.es');
  assert.equal(datos.apellidos, 'Apellidos Demo 01');
});

test('a los 120 días sin usar se borran; usar a un trabajador reinicia el plazo (M-12)', () => {
  const guardada = trabajadores.guardar(trabajadores.vacia(), VALORES, fecha('16/03/2026')).coleccion;
  const dia119 = fecha('13/07/2026'); // 119 días después
  const dia120 = fecha('14/07/2026');
  assert.equal(trabajadores.purgar(guardada, dia119).borrados, 0);
  assert.equal(trabajadores.purgar(guardada, dia120).borrados, 1);
  const usada = trabajadores.usar(guardada, '00001234S', dia119);
  assert.equal(trabajadores.purgar(usada, dia120).borrados, 0);
});

test('buscar ignora acentos y mayúsculas; quitar borra uno', () => {
  const coleccion = trabajadores.guardar(trabajadores.vacia(), VALORES, HOY).coleccion;
  const lista = trabajadores.lista(coleccion);
  assert.equal(trabajadores.buscar(lista, 'PERSONA 01').length, 1);
  assert.equal(trabajadores.buscar(lista, '1234s').length, 1);
  assert.equal(trabajadores.buscar(lista, 'otro').length, 0);
  assert.deepEqual(plano(trabajadores.quitar(coleccion, '00001234S')), {});
});
