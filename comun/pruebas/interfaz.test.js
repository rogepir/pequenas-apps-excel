'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

/** Un elemento de mentira: guarda hijos, texto, clases y escuchas, lo justo para ver qué se pinta. */
class Elemento {
  constructor(etiqueta) {
    Object.assign(this, { etiqueta, hijos: [], className: '', textContent: '', atributos: {}, escuchas: {} });
    this.classList = {
      remove: (clase) =>
        (this.className = this.className
          .split(' ')
          .filter((c) => c !== clase)
          .join(' ')),
    };
  }
  append(...hijos) {
    this.hijos.push(...hijos);
  }
  replaceChildren(...hijos) {
    this.hijos = hijos;
  }
  setAttribute(nombre, valor) {
    this.atributos[nombre] = valor;
  }
  addEventListener(tipo, funcion) {
    this.escuchas[tipo] = funcion;
  }
}

function almacenFalso(datos) {
  return {
    getItem: (clave) => (clave in datos ? datos[clave] : null),
    setItem: () => {},
    removeItem: () => {},
  };
}

function cargarInterfaz(datos = {}) {
  const contexto = cargar(['comun/js/dinero.js', 'comun/js/pantalla.js', 'comun/js/interfaz.js'], {
    localStorage: almacenFalso(datos),
  });
  contexto.document = { createElement: (etiqueta) => new Elemento(etiqueta) };
  return contexto.Kit.interfaz;
}

test('kpi: título y valor como texto, y la clase de destacado', () => {
  const { kpi } = cargarInterfaz();
  const normal = kpi('Comensales', 12);
  assert.equal(normal.className, 'kpi');
  assert.deepEqual(
    normal.hijos.map((hijo) => hijo.textContent),
    ['Comensales', '12'],
  );
  assert.equal(kpi('Total', '5 €', true).className, 'kpi destacado');
});

test('euros, eurosDeCentimos y numero escriben las cifras a la española', () => {
  const { euros, eurosDeCentimos, numero } = cargarInterfaz();
  assert.match(euros(12345.5), /12\.345,50\s€/);
  assert.match(eurosDeCentimos(1234), /12,34\s€/);
  assert.equal(numero(12345.5), '12.345,5');
});

test('informe enseña un título y una frase por punto, y informeDeError solo el mensaje', () => {
  const { informe, informeDeError } = cargarInterfaz();
  const contenedor = new Elemento('div');
  contenedor.className = 'informe oculto';
  informe(contenedor, 'Leído', ['una', 'dos']);
  assert.equal(contenedor.className, 'informe');
  assert.equal(contenedor.hijos[0].textContent, 'Leído');
  assert.equal(contenedor.hijos[1].hijos.length, 2);
  informeDeError(contenedor, '<b>mal</b>');
  assert.equal(contenedor.hijos.length, 1);
  assert.equal(contenedor.hijos[0].textContent, '<b>mal</b>');
});

test('desplegable: nombre accesible, opción elegida y aviso del valor elegido', () => {
  const { desplegable } = cargarInterfaz();
  const elegidos = [];
  const selector = desplegable({
    etiqueta: 'Tipo de sopa',
    opciones: [
      { valor: 'a', texto: 'Uno' },
      { valor: 'b', texto: 'Dos' },
    ],
    valor: 'b',
    alCambiar: (valor) => elegidos.push(valor),
  });
  assert.equal(selector.atributos['aria-label'], 'Tipo de sopa');
  assert.deepEqual(
    selector.hijos.map((opcion) => opcion.selected),
    [false, true],
  );
  selector.value = 'a';
  selector.escuchas.change();
  assert.deepEqual(elegidos, ['a']);
});

test('avisoDeDatosGuardados: nombra lo roto o inválido y calla si no hay nada o todo vale', () => {
  const comprobaciones = [
    { clave: 'tipos', nombre: 'los tipos', esValido: Array.isArray },
    { clave: 'precios', nombre: 'los precios', esValido: Array.isArray },
  ];
  assert.equal(cargarInterfaz().avisoDeDatosGuardados(comprobaciones), '');
  assert.equal(cargarInterfaz({ tipos: '[1]', precios: '[]' }).avisoDeDatosGuardados(comprobaciones), '');
  assert.match(
    cargarInterfaz({ tipos: '{"a":1}', precios: '[' }).avisoDeDatosGuardados(comprobaciones),
    /\(los tipos y los precios\)/,
  );
});
