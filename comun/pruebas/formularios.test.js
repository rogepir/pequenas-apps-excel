'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

/** Un elemento de mentira que apunta lo que se le pone y guarda sus escuchas de eventos. */
function elementoFalso(etiqueta) {
  const escuchas = {};
  return {
    etiqueta,
    atributos: {},
    setAttribute(nombre, valor) {
      this.atributos[nombre] = valor;
    },
    addEventListener(tipo, funcion) {
      escuchas[tipo] = funcion;
    },
    disparar: (tipo) => escuchas[tipo](),
  };
}

const { Kit } = cargar(['comun/js/pantalla.js', 'comun/js/formularios.js'], {
  document: { createElement: elementoFalso },
});
const { campoTexto, boton } = Kit.formularios;

test('campoTexto: valor, tope, nombre accesible y aviso al escribir', () => {
  const avisos = [];
  const campo = campoTexto({
    valor: 'sopa',
    etiqueta: 'Palabra de la regla 1',
    maxLetras: 40,
    clase: 'celda',
    alEscribir: (texto) => avisos.push(texto),
  });
  assert.equal(campo.type, 'text');
  assert.equal(campo.value, 'sopa');
  assert.equal(campo.maxLength, 40);
  assert.equal(campo.className, 'celda');
  assert.equal(campo.atributos['aria-label'], 'Palabra de la regla 1');
  campo.value = 'crema';
  campo.disparar('input');
  assert.deepEqual(avisos, ['crema']);
});

test('campoTexto: sin valor empieza vacío y sin alEscribir no falla', () => {
  const campo = campoTexto({ etiqueta: 'Nombre', maxLetras: 10 });
  assert.equal(campo.value, '');
  assert.equal(campo.className, undefined);
});

test('boton: tipo button, texto visible, nombre accesible y clic', () => {
  let pulsado = 0;
  const quitar = boton({ texto: 'Quitar', etiqueta: 'Quitar el primero 2', alPulsar: () => pulsado++ });
  assert.equal(quitar.type, 'button');
  assert.equal(quitar.textContent, 'Quitar');
  assert.equal(quitar.className, 'btn discreto');
  assert.equal(quitar.atributos['aria-label'], 'Quitar el primero 2');
  quitar.disparar('click');
  assert.equal(pulsado, 1);
});
