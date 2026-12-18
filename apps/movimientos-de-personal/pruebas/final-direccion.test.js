'use strict';

/**
 * El final de la dirección (portal, piso, puerta) y las cifras coladas en el nombre de la calle: forma de
 * dirección exigida, confusiones de letra y cifra arregladas y, si el motor da la confianza de cada palabra,
 * lo leído con dudas a ámbar. Calles y números inventados (las calles son las del callejero de demostración).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const { App } = cargarApp();
const { restoDomicilio, letrasDeLaCalle, domicilioFinal, contrasteDomicilio, lecturaPaginas } = App;
const HOY = fecha('16/03/2026');

const analizar = (resto) => plano(restoDomicilio.analizar(resto));

test('el final de una dirección tiene que parecer una dirección: portal, planta, escalera, puerta', () => {
  for (const bueno of [
    '12 P02 0003',
    '7 B ENT 1',
    'SN BJ',
    'S/N BJ',
    '12 ESC 2 P03 0002',
    '12-14 P01 A',
    '12, piso tercero',
  ]) {
    assert.equal(analizar(bueno).completo, true, bueno);
  }
  for (const malo of [
    '',
    '   ',
    '12 BIS 3',
    'KM 12',
    '11 DE SETEMBRE 24',
    '12 3 4 5 6 7 8',
    'P02 0003',
    '12,5',
    '12.5',
  ]) {
    assert.equal(analizar(malo).completo, false, malo);
  }
  assert.equal(restoDomicilio.analizar(null).completo, false);
});

test('«PO2», «P0 2» y las cifras escritas con letras se arreglan y se dice que se han tocado', () => {
  assert.deepEqual(analizar('12 PO2 OOO3'), { texto: '12 P02 0003', completo: true, reparado: true });
  assert.equal(analizar('12 P0 3').texto, '12 P03');
  assert.equal(analizar('12 P8J A').texto, '12 PBJ A');
  assert.equal(analizar('1O P02').texto, '10 P02');
  assert.deepEqual(analizar('12 P02 0003'), { texto: '12 P02 0003', completo: true, reparado: false });
});

test('«12,5» (kilómetro) no se parte en portal 12 y puerta 5 y «S/N» con cifra delante no es portal', () => {
  assert.equal(analizar('12,5').texto, '12,5');
  assert.equal(analizar('5 SN BJ').completo, false);
});

test('una calle que acaba en número y cuyo número vuelve a salir como portal no se da por buena', () => {
  assert.equal(restoDomicilio.repiteElNumeroDeLaCalle('Revolució de Setembre 1868', '1868 3 P01'), true);
  assert.equal(restoDomicilio.repiteElNumeroDeLaCalle('Revolució de Setembre 1868', '3 P01'), false);
  assert.equal(restoDomicilio.repiteElNumeroDeLaCalle('Calle de la Prueba', '12 P02'), false);
});

test('las cifras coladas en el nombre de una calle pasan a letra, salvo un número pegado o el portal', () => {
  const arregla = (texto) => plano(letrasDeLaCalle.reparar(texto));
  assert.deepEqual(arregla('C. MAJ0R 12 P02'), { texto: 'C. MAJOR 12 P02', cambiado: true });
  assert.equal(arregla('C 1NDUSTRIA 4').texto, 'C INDUSTRIA 4');
  assert.equal(arregla('C 11DESETEMBRE 24').cambiado, false, 'dos cifras seguidas son un número');
  assert.equal(arregla('C MAYOR 12 P02 0003').cambiado, false, 'el portal y lo de detrás no se tocan');
  assert.equal(
    arregla('C MAYOR2 BJ').cambiado,
    false,
    'una palabra que acaba en cifra lleva el portal pegado',
  );
});

const calle = (texto) => plano(App.callejero.corregir(texto, ['28912']));
const revisar = (texto, palabras) => plano(domicilioFinal.revisar(calle(texto), texto, palabras));

test('el final de la dirección se arregla en el texto y deja una nota; un final bueno no deja ninguna', () => {
  const arreglado = revisar('Calle de la Prueba 12 PO2 OOO3');
  assert.equal(arreglado.texto, 'Calle de la Prueba 12 P02 0003');
  assert.match(arreglado.notas[0], /se leyó «12 PO2 OOO3» y se ha corregido a «12 P02 0003»/);
  assert.deepEqual(revisar('Calle de la Prueba 12 P02 0003'), {
    texto: 'Calle de la Prueba 12 P02 0003',
    notas: [],
  });
  assert.match(revisar('Calle de la Prueba 12 BIS 3').notas[0], /no tiene forma de número, piso y puerta/);
  assert.match(revisar('Calle de la Prueba').notas[0], /No se ha leído el número de la calle/);
});

/** Un renglón de palabras con su caja y su confianza: [texto, confianza]. */
function renglonConConfianza(pares, y0) {
  let x0 = 10;
  return pares.map(([texto, confianza]) => {
    const caja = { x0, y0, x1: x0 + texto.length * 12, y1: y0 + 20 };
    x0 += texto.length * 12 + 8;
    return { texto, caja, confianza };
  });
}

test('si el motor da la confianza de cada palabra, un número o piso leído con dudas queda para revisar', () => {
  const segura = renglonConConfianza(
    [
      ['Calle', 92],
      ['de', 90],
      ['la', 91],
      ['Prueba', 93],
      ['12', 90],
      ['P02', 88],
      ['0003', 91],
    ],
    100,
  );
  const dudosa = renglonConConfianza(
    [
      ['Calle', 92],
      ['de', 90],
      ['la', 91],
      ['Prueba', 93],
      ['12', 90],
      ['P02', 41],
      ['0003', 91],
    ],
    100,
  );
  const sinDato = segura.map(({ texto, caja }) => ({ texto, caja }));
  assert.equal(contrasteDomicilio.tramoSeguro(segura, '12 P02 0003'), true);
  assert.equal(contrasteDomicilio.tramoSeguro(dudosa, '12 P02 0003'), false);
  assert.equal(contrasteDomicilio.tramoSeguro(sinDato, '12 P02 0003'), null, 'sin confianzas no se opina');
  assert.equal(
    contrasteDomicilio.tramoSeguro(segura, '99 P09'),
    null,
    'si el final no está en las palabras, tampoco',
  );
  assert.deepEqual(revisar('Calle de la Prueba 12 P02 0003', segura).notas, []);
  assert.match(revisar('Calle de la Prueba 12 P02 0003', dudosa).notas[0], /se leyeron con poca seguridad/);
});

test('en la página leída, el final con dudas y las cifras de la calle salen en ámbar', () => {
  const texto = EJEMPLOS['caso-1-limpio']['identidad-reverso'].replace(
    'Calle de la Prueba 12, piso tercero',
    'Calle de la Prueba 12 PO2 0003',
  );
  const pagina = plano(lecturaPaginas.leer(texto, HOY));
  assert.equal(pagina.visual.domicilio, 'Calle de la Prueba 12 P02 0003');
  assert.match(pagina.notas.domicilio, /corregido a «12 P02 0003»/);
  assert.equal(pagina.crudos.domicilio, 'Calle de la Prueba 12 PO2 0003', 'lo leído queda guardado');
  const cifra = EJEMPLOS['caso-1-limpio']['identidad-reverso'].replace(
    'Calle de la Prueba 12, piso tercero',
    'Calle Pr0eba 12 P02 0003',
  );
  assert.match(plano(lecturaPaginas.leer(cifra, HOY)).notas.domicilio, /cifra del nombre de la calle/);
});
