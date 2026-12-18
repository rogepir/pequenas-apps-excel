'use strict';

/**
 * ¿DNI o NIE? La letra de control no distingue la inicial X/Y/Z de la cifra 0/1/2: lo decide la nacionalidad en
 * firme y, si no se sabe, el número se deja como está y va a revisar. Números inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { lecturaPaginas, lecturaCombinada, dniONie } = App;
const { td1, letraDni } = constructores(App);
const HOY = fecha('16/03/2026');

const COLA = 'Z9362511';
const CON_Z = `${COLA}${letraDni(`2${COLA.slice(1)}`)}`;
const CON_2 = `2${CON_Z.slice(1)}`;

const anverso = (documento, nacionalidad) =>
  `APELLIDOS\nQUISPEROMERO LAVADO\nNOMBRE\nJORGELINO\nSEXO\nM\nNACIONALIDAD\n${nacionalidad}\nFECHA DE NACIMIENTO\n14 03 1991\nNUMERO\n${documento}`;
const banda = (opciones) =>
  td1({ apellidos: 'QUISPEROMERO<LAVADO', nombre: 'JORGELINO', sexo: 'M', ...opciones }).join('\n');
const combinar = (...textos) =>
  plano(
    lecturaCombinada.combinar(
      textos.map((texto) => lecturaPaginas.leer(texto, HOY)),
      HOY,
    ),
  );

test('mismo número con la inicial de NIE o con su cifra: es el mismo', () => {
  assert.equal(dniONie.mismoNumero(CON_Z, CON_2), true);
  assert.equal(dniONie.mismoNumero('X1234567L', '01234567L'), true);
  assert.equal(dniONie.mismoNumero('Y1234567L', 'Z1234567L'), false);
  assert.equal(dniONie.mismoNumero('', CON_2), false);
});

test('un «DNI» que empieza por 2 en un extranjero en firme es un NIE con Z, en verde si otra lectura vio la Z', () => {
  const resultado = combinar(anverso(CON_Z, 'MAR'), banda({ nacionalidad: 'MAR', opcional: CON_2 }));
  assert.equal(resultado.valores.dni, CON_Z);
  assert.equal(resultado.notas.dni, undefined);
});

test('un extranjero en firme con un «DNI» que empieza por 2 y nadie vio la Z: se cambia a NIE pero a revisar', () => {
  const resultado = combinar(anverso('', 'MAR'), banda({ nacionalidad: 'MAR', opcional: CON_2 }));
  assert.equal(resultado.valores.dni, CON_Z);
  assert.match(resultado.notas.dni, /NIE con la inicial mal leída/);
});

test('un español en firme con un número que empieza por 2 sigue siendo un DNI', () => {
  const resultado = combinar(anverso(CON_2, 'ESP'), banda({ nacionalidad: 'ESP', opcional: CON_2 }));
  assert.equal(resultado.valores.dni, CON_2);
  assert.equal(resultado.notas.dni, undefined);
});

test('sin nacionalidad en firme, el número que empieza por 2 no se toca y va a revisar', () => {
  const resultado = combinar(banda({ nacionalidad: 'MAR', opcional: CON_2 }));
  assert.equal(resultado.valores.dni, CON_2);
  assert.match(resultado.notas.dni, /podría ser un NIE/);
});

test('inicial confundible: un español con una X, o un extranjero con un 0 o un 1, van a revisar sin cambiar el número', () => {
  const nie = `X1234567${letraDni('01234567')}`;
  const espanol = combinar(anverso(nie, 'ESP'), banda({ nacionalidad: 'ESP', opcional: nie }));
  assert.equal(espanol.valores.dni, nie);
  assert.match(espanol.notas.dni, /inicial del número/);
  const cero = `01234567${letraDni('01234567')}`;
  const extranjero = combinar(anverso(cero, 'MAR'), banda({ nacionalidad: 'MAR', opcional: cero }));
  assert.equal(extranjero.valores.dni, cero);
  assert.match(extranjero.notas.dni, /inicial del número/);
});

test('el anverso con la Z y la banda con el 2 son la misma persona: no se toman por dos', () => {
  const resultado = combinar(anverso(CON_Z, 'MAR'), banda({ nacionalidad: 'MAR', opcional: CON_2 }));
  assert.equal(resultado.mezcla, false);
});

test('un DNI de la línea de la banda no cuenta como leído del texto: solo lo da la banda', () => {
  const pagina = plano(lecturaPaginas.leer(banda({ nacionalidad: 'ESP', opcional: CON_2 }), HOY));
  assert.equal(pagina.visual.dni, undefined);
  assert.equal(pagina.mrz.documento.valor, CON_2);
});
