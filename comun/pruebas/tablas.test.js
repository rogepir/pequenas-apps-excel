'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

// Un «documento» mínimo: lo justo para ver qué elementos y textos crea Kit.tablas.
class Nodo {
  constructor(etiqueta) {
    Object.assign(this, { etiqueta, hijos: [], className: '', textContent: '' });
  }
  append(...hijos) {
    this.hijos.push(...hijos);
  }
}
const contexto = cargar(['comun/js/texto.js', 'comun/js/pantalla.js', 'comun/js/tablas.js']);
contexto.document = { createElement: (etiqueta) => new Nodo(etiqueta) };

test('crea cabecera y filas, alinea las columnas numéricas y admite clases por celda', () => {
  const contenedor = contexto.Kit.tablas.crear({
    columnas: [{ titulo: 'Mes' }, { titulo: 'Menús', numerica: true }],
    filas: [
      ['Noviembre', 12],
      ['Total', { texto: 3, clase: 'fuerte' }],
    ],
  });
  const tabla = contenedor.hijos[0];
  const [encabezado, cuerpo] = tabla.hijos;
  assert.equal(encabezado.hijos[0].hijos[1].textContent, 'Menús');
  assert.equal(encabezado.hijos[0].hijos[1].className, 'num');
  assert.equal(cuerpo.hijos.length, 2);
  assert.equal(cuerpo.hijos[0].hijos[1].textContent, '12');
  assert.equal(cuerpo.hijos[1].hijos[1].className, 'num fuerte');
});

test('una celda puede ser un elemento ya hecho (un desplegable, un enlace…)', () => {
  const selector = Object.assign(new Nodo('select'), { nodeType: 1 });
  const contenedor = contexto.Kit.tablas.crear({ columnas: [{ titulo: 'Elegir' }], filas: [[selector]] });
  const celdaDeLaFila = contenedor.hijos[0].hijos[1].hijos[0].hijos[0];
  assert.equal(celdaDeLaFila.hijos[0], selector);
});

test('una columna puede pedir su propia clase para todas sus celdas', () => {
  const contenedor = contexto.Kit.tablas.crear({
    columnas: [
      { titulo: 'Plato' },
      { titulo: 'Acciones', clase: 'acciones' },
      { titulo: 'N', numerica: true, clase: 'x' },
    ],
    filas: [['Sopa', 'Borrar', 3]],
  });
  const [encabezado, cuerpo] = contenedor.hijos[0].hijos;
  assert.equal(encabezado.hijos[0].hijos[1].className, 'acciones');
  assert.equal(cuerpo.hijos[0].hijos[1].className, 'acciones');
  assert.equal(cuerpo.hijos[0].hijos[2].className, 'num x');
});
