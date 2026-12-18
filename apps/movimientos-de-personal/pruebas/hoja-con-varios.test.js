'use strict';

/**
 * Una hoja con dos documentos (las dos caras de un DNI en la misma hoja) se parte solo con prueba, en un trozo por
 * documento, y se queda entera si al partir se lee peor. Cajas de palabras inventadas, sin imagen ni motor.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp } = require('./ayuda');

const { App } = cargarApp();
const { hojaConVarios, clasificador } = App;
const { TIPO } = clasificador;

const ALTO_LETRA = 20;
const SEPARACION = 34; // entre renglones de una misma cara
const ANCHO_PALABRA = 70;

const ANVERSO = [
  'DOCUMENTO NACIONAL DE IDENTIDAD',
  'APELLIDOS',
  'PUERTOLLENA ZAMBRANELO',
  'NOMBRE',
  'ANSELMA',
  'SEXO NACIONALIDAD',
  'F ESP',
  'FECHA DE NACIMIENTO',
];
const REVERSO = [
  'DOMICILIO',
  'CALLE DEL EJEMPLO 4',
  'LUGAR DE NACIMIENTO',
  'VILADEMO',
  'HIJO/A DE',
  'ANSELMO Y ROSALINDA',
  'EQUIPO',
  'VILADEMO 00001',
];

/** Las palabras de unas líneas de texto, puestas desde (x, y) con cada línea una fila más abajo. */
function palabrasDe(lineas, x, y, confianza = 90) {
  return lineas.flatMap((linea, fila) =>
    linea.split(' ').map((texto, i) => ({
      texto,
      confianza,
      caja: {
        x0: x + i * (ANCHO_PALABRA + 10),
        y0: y + fila * SEPARACION,
        x1: x + i * (ANCHO_PALABRA + 10) + ANCHO_PALABRA,
        y1: y + fila * SEPARACION + ALTO_LETRA,
      },
    })),
  );
}

const hoja = (palabras, tipo = TIPO.REVERSO) => ({ tipo, ancho: 1400, alto: 900, palabras });

test('Hoja con varios: las dos caras lado a lado se parten en dos zonas, una por cara', () => {
  const palabras = [...palabrasDe(ANVERSO, 60, 80), ...palabrasDe(REVERSO, 760, 80)];
  const zonas = hojaConVarios.proponer(hoja(palabras));
  assert.equal(zonas.length, 2);
  const [izquierda, derecha] = zonas;
  assert.ok(izquierda.x < 60 && izquierda.x + izquierda.ancho < 760, 'la primera trae el anverso');
  assert.ok(derecha.x > izquierda.x + izquierda.ancho - 1, 'la segunda empieza donde acaba la primera');
  assert.ok(derecha.x <= 760 && derecha.x + derecha.ancho >= 760 + ANCHO_PALABRA, 'y trae el reverso');
});

test('Hoja con varios: una cara encima de otra también se parte', () => {
  const palabras = [...palabrasDe(ANVERSO, 100, 40), ...palabrasDe(REVERSO, 100, 500)];
  const zonas = hojaConVarios.proponer(hoja(palabras));
  assert.equal(zonas.length, 2);
  assert.ok(zonas[0].y < zonas[1].y);
  assert.ok(zonas[0].y + zonas[0].alto <= zonas[1].y + 1, 'sin solaparse');
});

test('Hoja con varios: una sola tarjeta, aunque tenga huecos, se queda entera', () => {
  const sola = [
    ...palabrasDe(ANVERSO, 100, 100),
    ...palabrasDe(['FIRMA DEL TITULAR DE LA TARJETA', 'OTRO TEXTO SIN ROTULOS'], 100, 500),
  ];
  assert.equal(hojaConVarios.proponer(hoja(sola)), null, 'un hueco sin dos caras distintas no es prueba');
  assert.equal(hojaConVarios.proponer(hoja(palabrasDe(REVERSO, 100, 100))), null);
});

test('Hoja con varios: sin prueba de que sean dos documentos de identidad no se parte', () => {
  const generico = [
    'PRIMERA LINEA DE TEXTO',
    'OTRA LINEA DE TEXTO',
    'MAS TEXTO AQUI',
    'Y MAS TEXTO',
    'Y OTRO',
    'FIN',
  ];
  const palabras = [...palabrasDe(generico, 60, 80), ...palabrasDe(generico, 760, 80)];
  assert.equal(hojaConVarios.proponer(hoja(palabras)), null);
});

test('Hoja con varios: un papel ancho o de otro tipo no se parte, ni con huecos', () => {
  const palabras = [...palabrasDe(ANVERSO, 60, 80), ...palabrasDe(REVERSO, 760, 80)];
  for (const tipo of [TIPO.NOMINA, TIPO.BANCO, TIPO.SEGURIDAD_SOCIAL, TIPO.EMPADRONAMIENTO, TIPO.OTRO]) {
    assert.equal(hojaConVarios.proponer(hoja(palabras, tipo)), null, tipo);
  }
  const ancha = [
    ...palabrasDe(ANVERSO, 20, 80),
    ...palabrasDe(
      ['ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO ANCHO'],
      20,
      400,
    ),
  ];
  assert.equal(hojaConVarios.proponer(hoja(ancha)), null, 'un bloque más ancho que una tarjeta es un papel');
});

test('Hoja con varios: dos reversos (el mismo rótulo a los dos lados) son dos documentos', () => {
  const palabras = [...palabrasDe(REVERSO, 60, 80), ...palabrasDe(REVERSO, 760, 80)];
  assert.equal(hojaConVarios.proponer(hoja(palabras)).length, 2);
});

test('Hoja con varios: pocas palabras o una imagen sin medida no se parten', () => {
  assert.equal(hojaConVarios.proponer(hoja(palabrasDe(['APELLIDOS', 'NOMBRE'], 60, 80))), null);
  const palabras = [...palabrasDe(ANVERSO, 60, 80), ...palabrasDe(REVERSO, 760, 80)];
  assert.equal(hojaConVarios.proponer({ ...hoja(palabras), ancho: 0 }), null);
});

test('Hoja con varios: se queda la hoja entera si al partir se lee peor', () => {
  const entera = { texto: 'APELLIDOS NOMBRE', palabras: palabrasDe(ANVERSO, 60, 80) };
  const igual = { texto: 'APELLIDOS', palabras: palabrasDe(ANVERSO.slice(0, 4), 60, 80) };
  const resto = { texto: 'NOMBRE', palabras: palabrasDe(ANVERSO.slice(4), 60, 80) };
  assert.equal(hojaConVarios.leeMejorPartida(entera, [igual, resto]), true, 'el mismo texto en dos trozos');
  const pobre = { texto: 'APELLIDOS', palabras: palabrasDe(ANVERSO.slice(0, 2), 60, 80) };
  assert.equal(hojaConVarios.leeMejorPartida(entera, [pobre]), false, 'se pierde mucho texto');
  const dudoso = { texto: 'APELLIDOS', palabras: palabrasDe(ANVERSO, 60, 80, 20) };
  assert.equal(
    hojaConVarios.leeMejorPartida(entera, [dudoso]),
    false,
    'lo que se lee con poca confianza no cuenta',
  );
});
