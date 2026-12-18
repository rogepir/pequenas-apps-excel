'use strict';

/**
 * Relectura ampliada del trozo que falta: al domicilio le falta el número de la calle (el detector pierde un
 * carácter suelto) y se relee solo ese trozo. Lo releído tiene que empezar igual que lo leído. Cajas de ejemplo
 * inventadas, con la forma de las palabras del motor.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { cargarApp, fecha, plano, RAIZ } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const contexto = cargarApp();
const archivo = path.join(RAIZ, 'apps/movimientos-de-personal/app/js/nucleo/rescates.js');
vm.runInContext(fs.readFileSync(archivo, 'utf8'), contexto, { filename: archivo });
const { rescateNumero, rescates, lecturaPaginas } = contexto.App;
const HOY = fecha('16/03/2026');

const palabra = (texto, x0, y0, x1, y1) => ({ texto, caja: { x0, y0, x1, y1 } });
/** Un renglón de palabras de 20 de alto a partir de (x0, y0): cada letra mide 10 y entre palabras hay 8. */
function renglon(textos, x0, y0) {
  let x = x0;
  return textos.map((texto) => {
    const w = palabra(texto, x, y0, x + texto.length * 10, y0 + 20);
    x += texto.length * 10 + 8;
    return w;
  });
}

const ROTULO = renglon(['DOMICILIO'], 10, 100);
const CALLE_SIN_NUMERO = renglon(['Calle', 'de', 'la', 'Prueba'], 10, 130);
const POBLACION = renglon(['Leganés'], 10, 200);
const PAGINA = [...ROTULO, ...CALLE_SIN_NUMERO, ...POBLACION];
const textos = (palabras) => palabras.map((p) => p.texto);

test('si a la calle le falta el número, se recorta solo el trozo de la calle, ampliado a la derecha', () => {
  const zona = rescateNumero.zonaDelNumero(PAGINA, 1000, 800);
  assert.deepEqual(plano(zona.recorte), { x: 0, y: 94, ancho: 184 + 360, alto: 150 + 50 - 94 });
  assert.equal(zona.alto, 20);
});

test('con un número ya en la fila, sin rótulo o sin calle debajo, no hay nada que releer', () => {
  const conNumero = [...ROTULO, ...renglon(['Calle', 'de', 'la', 'Prueba', '12'], 10, 130)];
  assert.equal(rescateNumero.zonaDelNumero(conNumero, 1000, 800), null);
  assert.equal(rescateNumero.zonaDelNumero(CALLE_SIN_NUMERO, 1000, 800), null, 'sin rótulo');
  assert.equal(rescateNumero.zonaDelNumero(ROTULO, 1000, 800), null, 'sin calle');
  assert.equal(rescateNumero.zonaDelNumero([], 1000, 800), null);
});

test('solo se relee en el reverso del documento de identidad', () => {
  assert.notEqual(rescates.zonaDelNumero({ tipo: 'identidad-reverso' }, PAGINA, 1000, 800), null);
  assert.equal(rescates.zonaDelNumero({ tipo: 'banco' }, PAGINA, 1000, 800), null);
});

test('lo releído sustituye al renglón de la calle si trae una cifra y empieza igual', () => {
  const zona = rescateNumero.zonaDelNumero(PAGINA, 1000, 800);
  const nuevas = renglon(['Calle', 'de', 'la', 'Prueba', '12'], 10, 130);
  assert.deepEqual(textos(rescateNumero.completar(PAGINA, zona, nuevas)), [
    'DOMICILIO',
    'Calle',
    'de',
    'la',
    'Prueba',
    '12',
    'Leganés',
  ]);
});

test('lo releído que empieza distinto, sin cifra o más corto no vale', () => {
  const zona = rescateNumero.zonaDelNumero(PAGINA, 1000, 800);
  assert.equal(
    rescateNumero.completar(PAGINA, zona, renglon(['Avenida', 'del', 'Mar', 'Grande', '12'], 10, 130)),
    null,
  );
  assert.equal(
    rescateNumero.completar(PAGINA, zona, renglon(['Calle', 'de', 'la', 'Prueba'], 10, 130)),
    null,
  );
  assert.equal(rescateNumero.completar(PAGINA, zona, renglon(['Calle', '3'], 10, 130)), null);
});

test('una cifra suelta al otro lado de la hoja, en la misma fila, no es el número de la calle', () => {
  const zona = rescateNumero.zonaDelNumero(PAGINA, 1000, 800);
  const lejos = [...renglon(['Calle', 'de', 'la', 'Prueba'], 10, 130), palabra('7', 600, 130, 610, 150)];
  assert.equal(rescateNumero.completar(PAGINA, zona, lejos), null);
});

test('la página leída vuelve a tener su domicilio con el número y sus notas son las de la nueva lectura', () => {
  const reverso = EJEMPLOS['caso-1-limpio']['identidad-reverso'];
  const sinNumero = lecturaPaginas.leer(
    reverso.replace('Calle de la Prueba 12, piso tercero', 'Calle de la Prueba'),
    HOY,
  );
  const completo = lecturaPaginas.leer(reverso.replace('12, piso tercero', '12 P02 0003'), HOY);
  assert.match(plano(sinNumero.notas).domicilio, /No se ha leído el número/);
  const mejorada = plano(rescates.conDomicilio(sinNumero, completo));
  assert.equal(mejorada.visual.domicilio, 'Calle de la Prueba 12 P02 0003');
  assert.equal(mejorada.notas.domicilio, undefined);
  assert.equal(mejorada.visual.cp, '28912', 'el resto de la página no se toca');
  assert.equal(rescates.conDomicilio(sinNumero, { ...completo, tipo: 'banco' }), sinNumero);
});
