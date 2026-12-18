'use strict';

/**
 * Geometría de los renglones: cajas en vertical apartadas, renglones que se pisan en fotos pequeñas y fotos
 * torcidas (se miden con las propias palabras y se giran las coordenadas). Todo con cajas de ejemplo inventadas.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, plano } = require('./ayuda');

const { App } = cargarApp();
const { renglones, enderezado } = App;

const palabra = (text, x0, y0, x1, y1) => ({ text, bbox: { x0, y0, x1, y1 } });

/** Palabras de un renglón recto: cada una de 12 px por letra y 20 de alto, separadas 8 px. */
function renglon(textos, y0, x0 = 10) {
  let x = x0;
  return textos.map((texto) => {
    const caja = palabra(texto, x, y0, x + texto.length * 12, y0 + 20);
    x += texto.length * 12 + 8;
    return caja;
  });
}

/** Las mismas palabras de un renglón torcido `grados` (baja hacia la derecha): la caja envuelve al rectángulo girado. */
function renglonTorcido(textos, origen, grados) {
  const angulo = (grados * Math.PI) / 180;
  const [cos, sen] = [Math.cos(angulo), Math.sin(angulo)];
  const alto = 20;
  let recorrido = 0;
  return textos.map((texto) => {
    const largo = texto.length * 12;
    const centro = recorrido + largo / 2;
    const cx = origen.x + centro * cos;
    const cy = origen.y + centro * sen;
    recorrido += largo + 8;
    const ancho = largo * cos + alto * sen;
    const altoCaja = alto * cos + largo * sen;
    return palabra(texto, cx - ancho / 2, cy - altoCaja / 2, cx + ancho / 2, cy + altoCaja / 2);
  });
}

test('una caja de texto en vertical (el número de soporte) no junta los renglones de al lado', () => {
  const palabras = [
    ...renglon(['DOMICILIO'], 100),
    ...renglon(['CL', 'MAYOR', '5'], 130),
    ...renglon(['MADRID'], 160),
    palabra('ABC123456', 400, 90, 420, 200),
  ];
  assert.deepEqual(plano(renglones.lineasVisuales(palabras)), [
    'DOMICILIO',
    'CL MAYOR 5',
    'MADRID',
    'ABC123456',
  ]);
});

test('en una foto pequeña, dos renglones cuyas cajas se tocan en vertical no se pegan si se pisan en horizontal', () => {
  // Cajas infladas: cada renglón mide 28 de alto y están a 20 de distancia, así que se tocan.
  const palabras = [
    palabra('CL', 10, 100, 34, 128),
    palabra('MAYOR', 40, 100, 100, 128),
    palabra('BARRIO', 12, 115, 84, 143),
    palabra('NUEVO', 90, 115, 150, 143),
  ];
  assert.deepEqual(plano(renglones.lineasVisuales(palabras)), ['CL MAYOR', 'BARRIO NUEVO']);
});

test('las palabras de un mismo renglón, una detrás de otra, siguen formando una sola fila', () => {
  const palabras = [...renglon(['PLAZA', 'DEL', 'ENSAYO', '7'], 100), ...renglon(['VALENCIA'], 124)];
  assert.deepEqual(plano(renglones.lineasVisuales(palabras)), ['PLAZA DEL ENSAYO 7', 'VALENCIA']);
});

test('una foto torcida se mide con los renglones y las filas salen bien aunque las cajas se mezclen', () => {
  const frases = [
    ['DOMICILIO'],
    ['CL', 'PRUEBA', 'NUMERO', '12', 'P02', '0003', 'ESCALERA', 'DERECHA'],
    ['SEVILLA', 'CIUDAD', 'JARDIN', 'ALTO'],
    ['PROVINCIA', 'DE', 'TERUEL', 'NORTE', 'SUR'],
    ['LUGAR', 'DE', 'NACIMIENTO'],
  ];
  const palabras = frases.flatMap((textos, i) => renglonTorcido(textos, { x: 30, y: 60 + i * 50 }, 9));
  const grados = (enderezado.inclinacion(renglones.comoCajas(palabras)) * 180) / Math.PI;
  assert.ok(Math.abs(grados - 9) < 1.5, `se midieron ${grados} grados`);
  assert.deepEqual(
    plano(renglones.lineasVisuales(palabras)),
    frases.map((textos) => textos.join(' ')),
  );
});

test('una página recta, o con muy pocas palabras, no se gira', () => {
  const recta = renglones.comoCajas([...renglon(['CL', 'PRUEBA', '12'], 100), ...renglon(['SEVILLA'], 140)]);
  assert.equal(enderezado.inclinacion(recta), 0);
  assert.equal(enderezado.enderezar(recta), recta);
  assert.equal(
    enderezado.inclinacion(renglones.comoCajas(renglonTorcido(['UNA', 'SOLA'], { x: 5, y: 5 }, 9))),
    0,
  );
});

test('una página con columnas de alturas distintas no se toma por torcida', () => {
  const izquierda = ['NOMBRE', 'APELLIDOS', 'DOMICILIO', 'POBLACION', 'PROVINCIA'].map(
    (t, i) => renglon([t], 100 + i * 40, 10)[0],
  );
  const derecha = ['ANA', 'LOPEZ', 'CL', 'LEON', 'LEON'].map((t, i) => renglon([t], 112 + i * 40, 300)[0]);
  assert.equal(enderezado.inclinacion(renglones.comoCajas([...izquierda, ...derecha])), 0);
});
