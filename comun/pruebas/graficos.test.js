'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');

const { Kit } = cargar(['comun/js/graficos.js']);
const plano = (valor) => JSON.parse(JSON.stringify(valor));

test('topeRedondo sube el máximo a 1, 2, 5 o 10 por una potencia de diez', () => {
  assert.equal(Kit.graficos.topeRedondo(93), 100);
  assert.equal(Kit.graficos.topeRedondo(100), 100);
  assert.equal(Kit.graficos.topeRedondo(101), 200);
  assert.equal(Kit.graficos.topeRedondo(3.4), 5);
  assert.equal(Kit.graficos.topeRedondo(0), 1);
});

test('calcularBarras reparte las barras y deja la más alta en el tope del eje', () => {
  const margen = { arriba: 10, derecha: 10, abajo: 10, izquierda: 10 };
  const g = plano(Kit.graficos.calcularBarras([50, 100], { ancho: 120, alto: 120, margen }));
  assert.equal(g.tope, 100);
  assert.equal(g.base, 110);
  assert.equal(g.barras[1].alto, 100);
  assert.equal(g.barras[0].alto, 50);
  assert.equal(g.barras[0].y, 60);
  assert.ok(g.barras[0].x + g.barras[0].ancho < g.barras[1].x);
  assert.deepEqual(
    g.marcas.map((m) => m.valor),
    [0, 25, 50, 75, 100],
  );
});

test('los valores negativos o vacíos no dibujan barras al revés', () => {
  const g = plano(Kit.graficos.calcularBarras([-5, 0], { ancho: 100, alto: 100 }));
  assert.deepEqual(
    g.barras.map((b) => b.alto),
    [0, 0],
  );
});
