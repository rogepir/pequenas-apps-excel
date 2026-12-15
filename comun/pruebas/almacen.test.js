'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

/** Un localStorage falso que guarda texto, como el de verdad. */
function localStorageFalso(datos = {}) {
  const guardado = new Map(Object.entries(datos));
  return {
    getItem: (clave) => (guardado.has(clave) ? guardado.get(clave) : null),
    setItem: (clave, valor) => guardado.set(clave, String(valor)),
    removeItem: (clave) => guardado.delete(clave),
  };
}

const cargarPantalla = (localStorage) => cargar(['comun/js/pantalla.js'], { localStorage }).Kit.pantalla;

test('almacen.estaRoto: solo es cierto si hay algo guardado que no es JSON', () => {
  const { almacen } = cargarPantalla(localStorageFalso({ roto: '{"a":', bueno: '[1,2]', vacio: '' }));
  assert.equal(almacen.estaRoto('roto'), true);
  assert.equal(almacen.estaRoto('vacio'), true);
  assert.equal(almacen.estaRoto('bueno'), false);
  assert.equal(almacen.estaRoto('ausente'), false);
});

test('almacen: sin almacenamiento en el navegador no hay nada roto ni se guarda nada', () => {
  const bloqueado = {
    getItem: () => {
      throw new Error('bloqueado');
    },
    setItem: () => {
      throw new Error('bloqueado');
    },
  };
  const { almacen } = cargarPantalla(bloqueado);
  assert.equal(almacen.estaRoto('x'), false);
  assert.equal(almacen.leer('x'), null);
  assert.equal(almacen.guardar('x', 1), false);
});

test('almacen.leer devuelve null con JSON roto y los datos con JSON bueno', () => {
  const { almacen } = cargarPantalla(localStorageFalso({ roto: '[1,', bueno: '{"a":1}' }));
  assert.equal(almacen.leer('roto'), null);
  assert.equal(almacen.leer('bueno').a, 1);
});

test('avisoDeDatosInvalidos: vacío si todo vale y, si no, nombra lo que se ha ignorado', () => {
  const { avisoDeDatosInvalidos } = cargarPantalla(localStorageFalso());
  assert.equal(avisoDeDatosInvalidos([]), '');
  assert.match(avisoDeDatosInvalidos(['los precios']), /\(los precios\) estaban dañados/);
  assert.match(avisoDeDatosInvalidos(['los precios', 'el historial']), /\(los precios y el historial\)/);
});
