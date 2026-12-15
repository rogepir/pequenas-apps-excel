'use strict';

/**
 * El parche del worker de tesseract.js (motor-ocr.js): se prueba con el worker de verdad de app/lib/ocr/, para
 * que una actualización del motor que cambie esa expresión haga fallar esta prueba y no la lectura en pantalla.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('../../../comun/pruebas/cargar');

const APP = 'apps/movimientos-de-personal/app';
const ORIGINAL = '"string"==typeof t?t:t.data';
const CORREGIDO = '"string"==typeof t?t:t.code';

// El parche no usa nada de la página: basta una `ayudas` vacía para cargar el módulo fuera del navegador.
const pantalla = cargar([`${APP}/js/pantalla/motor-ocr.js`], { App: { pantalla: { ayudas: {} } } }).App
  .pantalla;
const { parchearWorker } = pantalla.motorOcr;
const workerReal = cargar([`${APP}/lib/ocr/ocr-worker.js`]).OcrFuentes.worker;

test('el worker incluido trae la expresión a corregir exactamente una vez', () => {
  assert.equal(workerReal.split(ORIGINAL).length - 1, 1);
});

test('parchearWorker cambia solo esa expresión del worker real', () => {
  const parcheado = parchearWorker(workerReal);
  assert.equal(parcheado.includes(ORIGINAL), false);
  assert.equal(parcheado.split(CORREGIDO).length - 1, 1);
  assert.equal(parcheado.replace(CORREGIDO, ORIGINAL), workerReal, 'no hay ningún otro cambio');
});

test('parchearWorker rechaza un worker en el que la expresión no está o sale más de una vez', () => {
  assert.throws(() => parchearWorker('(()=>{})()'), /no es el esperado/);
  assert.throws(() => parchearWorker(`${ORIGINAL};${ORIGINAL}`), /no es el esperado/);
  assert.throws(() => parchearWorker(''), /no es el esperado/);
});
