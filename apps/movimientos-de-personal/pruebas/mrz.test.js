'use strict';

/**
 * La zona de lectura mecánica (MRZ). Apariencia de línea, elección de las tres
 * líneas por puntos, reparación de lo que el OCR estropea (largos, cifras por letras, separadores), credibilidad,
 * pasaporte (TD3), visado, país, siglos de las fechas, NIE con la X, Y o Z leída como cifra y nombres de la MRZ
 * contrastados con el texto visible. Textos de OCR de ejemplo inventados con los errores típicos.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');
const EJEMPLOS = require('./ocr-ejemplos');

const { App } = cargarApp();
const { mrz, mrzLineas, paises, lecturaPaginas, lecturaCombinada } = App;
const { td1, td3, visado, letraDni } = constructores(App);
const HOY = fecha('16/03/2026');
const leer = (lineas) => plano(mrz.leer(lineas.join('\n'), HOY));

// --- país ----------------------------------------------------------------------------------------

test('MRZ país: una cifra por letra o una letra mal leída se repara si solo hay un código posible', () => {
  assert.deepEqual(plano(paises.reparar('ESP')), { codigo: 'ESP', reparado: false, conocido: true });
  assert.equal(paises.reparar('E5P').codigo, 'ESP', 'el 5 es una S');
  assert.equal(paises.reparar('1TA').codigo, 'ITA', 'el 1 es una I');
  assert.equal(paises.reparar('1TA').reparado, true);
  assert.equal(paises.reparar('XX9').conocido, false, 'un código que no existe no se inventa');
});

test('MRZ país: la nacionalidad reparada se marca para revisar', () => {
  const zona = leer(td1({ nacionalidad: 'E5P' }));
  assert.equal(zona.nacionalidad, 'ESP');
  assert.equal(zona.paisReparado, true);
  assert.equal(leer(td1()).paisReparado, false);
});

// --- apariencia y elección de líneas -----------------------------------------------------------------

test('MRZ apariencia: una línea parece de MRZ si es larga, lleva «<» y casi todo son letras y cifras', () => {
  const [linea1] = td1();
  assert.equal(mrzLineas.parecida(linea1), true);
  assert.equal(mrzLineas.parecida('Calle de la Prueba 12, piso tercero, puerta B'), false, 'sin «<»');
  assert.equal(mrzLineas.parecida('A<B'), false, 'demasiado corta');
  assert.equal(mrzLineas.parecida('x'.repeat(10) + '<' + '!?¿¡·'.repeat(8)), false, 'demasiado ruido');
});

test('MRZ líneas: las tres líneas se eligen por puntos aunque vengan con ruido, de más o en otro orden', () => {
  const [a, b, c] = td1();
  const esperado = leer([a, b, c]);
  assert.equal(esperado.documento.valor, '00002951F');
  assert.deepEqual(leer([c, a, b]).documento, esperado.documento, 'en otro orden');
  assert.deepEqual(
    leer(['Reverso del documento', a, b, c, 'texto sin relación']).documento,
    esperado.documento,
  );
  const conRepetida = leer([a, a, b, c]);
  assert.equal(conRepetida.nacimiento.fecha, '14/03/1991', 'una línea repetida no estorba');
  assert.equal(conRepetida.nacimiento.control, true);
});

test('MRZ reparación: líneas con un carácter de menos o de más, espacios o cifras por letras', () => {
  const [a, b, c] = td1();
  const casos = {
    'una línea 1 de 29': [a.slice(0, 28), b, c],
    'una línea 1 de 33': [`${a}<<<`, b, c],
    'espacios dentro': [a, '910314 4F31O7221ESP<<<<<<<<<<<0', c],
    'I por 1 y O por 0': [a, '9I03144F3I07221ESP<<<<<<<<<<<0', c],
    'ruido delante y detrás': [`«${a} `, `${b}.`, c],
  };
  for (const [caso, lineas] of Object.entries(casos)) {
    const zona = leer(lineas);
    assert.equal(zona.documento.valor, '00002951F', caso);
    assert.equal(zona.nacimiento.fecha, '14/03/1991', caso);
    assert.equal(zona.caducidad.fecha, '22/07/2031', caso);
    assert.equal(zona.caducidad.control, true, caso);
  }
});

test('MRZ credibilidad: sin DNI con su letra ni fechas con su control no se da por buena, pero se enseña en ámbar', () => {
  const [a, b, c] = td1();
  const estropeada = [a.replace('00002951F', '00002951X'), b.replace('3107221', '3107226'), c];
  assert.equal(mrz.estudiar(estropeada.join('\n'), HOY).td1, null, 'no es creíble');
  const zona = leer(estropeada);
  assert.equal(zona.formato, 'TD1', 'pero se devuelve para señalar lo que falla');
  assert.equal(zona.caducidad.control, false);
  assert.equal(zona.documento.valor, '', 'la letra no cuadra: no hay DNI');
});

test('MRZ siglos: el nacimiento es del siglo pasado si saldría en el futuro; la caducidad, hasta 50 años por delante', () => {
  const nuevo = leer(td1({ nacimiento: '260101', caducidad: '760101' }));
  assert.equal(nuevo.nacimiento.fecha, '01/01/2026', 'un 26 con hoy en 2026 es de este año');
  assert.equal(nuevo.caducidad.fecha, '01/01/2076', 'el límite: hoy + 50 años');
  const viejo = leer(td1({ nacimiento: '280101', caducidad: '770101' }));
  assert.equal(viejo.nacimiento.fecha, '01/01/1928');
  assert.equal(viejo.caducidad.fecha, '01/01/1977', 'más allá de 50 años es del siglo pasado');
});

// --- DNI/NIE del campo opcional ---------------------------------------------------------------------

test('MRZ tarjeta: el DNI sale del campo opcional de la primera línea, con su letra', () => {
  const zona = leer(td1({ documento: 'BCD123456', opcional: '00002951F' }));
  assert.equal(zona.numero.valor, 'BCD123456', 'el número de soporte es otro dato');
  assert.deepEqual(zona.documento, { valor: '00002951F', comprobado: true });
});

test('MRZ NIE: una X, Y o Z leída como cifra en un extranjero se vuelve a su letra si la del NIE cuadra', () => {
  const x = `0${1234567}`;
  const zona = leer(td1({ nacionalidad: 'PER', opcional: x + letraDni(x) }));
  assert.equal(zona.documento.valor, `X1234567${letraDni(x)}`, 'el 0 era una X');
  const y = `1${2345678}`;
  assert.equal(
    leer(td1({ nacionalidad: 'PER', opcional: y + letraDni(y) })).documento.valor,
    `Y2345678${letraDni(y)}`,
  );
  // Un español puede tener un DNI que empieza por 0: no se toca.
  assert.equal(
    leer(td1({ nacionalidad: 'ESP', opcional: x + letraDni(x) })).documento.valor,
    x + letraDni(x),
  );
});

// --- pasaporte y visado ----------------------------------------------------------------------------

test('MRZ pasaporte: las dos líneas se leen con sus fechas y el número personal, aunque falle algún carácter', () => {
  const [l1, l2] = td3();
  const casos = {
    limpia: [l1, l2],
    'cifra por letra en el país': [l1, l2.replace('ITA', '1TA')],
    'O por 0 en las fechas': [l1, l2.replace('840909', '84O9O9')],
    'con ruido alrededor': ['PASAPORTE', l1, `${l2} `, 'firma'],
  };
  for (const [caso, lineas] of Object.entries(casos)) {
    const zona = leer(lineas);
    assert.equal(zona.formato, 'TD3', caso);
    assert.equal(zona.nacimiento.fecha, '09/09/1984', caso);
    assert.equal(zona.nacimiento.control, true, caso);
    assert.equal(zona.caducidad.fecha, '30/08/2025', caso);
    assert.equal(zona.documento.valor, 'X0002681J', caso);
    assert.equal(zona.apellidos, 'RUNDELAVO MARCIANO', caso);
  }
});

test('MRZ visado: dos líneas de 36 con nacimiento y validez comprobados; la página es un visado, no un pasaporte', () => {
  const zona = leer(visado());
  assert.equal(zona.formato, 'VISADO');
  assert.equal(zona.nacimiento.fecha, '12/08/1974');
  assert.equal(zona.caducidad.fecha, '04/12/2029');
  assert.equal(zona.caducidad.control, true);
  assert.equal(
    App.clasificador.clasificar(visado().join('\n'), { hoy: HOY }).tipo,
    App.clasificador.TIPO.VISADO,
  );
});

// --- nombres de la MRZ y texto visible ------------------------------------------------------------

const banco = (titular) =>
  `Banco Demo : MUESTRA\nCertificado de titularidad de cuenta\nBanco Demo certifica que ${titular}, con documento 00002951F,\nfigura como titular de la cuenta con el siguiente IBAN:\nES10 9999 0001 4214 4683 2553`;
const combinar = (...textos) =>
  plano(
    lecturaCombinada.combinar(
      textos.map((texto, i) => lecturaPaginas.leer(texto, HOY, { archivo: i + 1 })),
      HOY,
    ),
  );

test('MRZ nombres: una «K» que era el «<» entre apellidos se separa si las dos mitades están en otro papel', () => {
  const reverso = (apellidos) => td1({ apellidos, nombre: 'ELVIRANA' }).join('\n');
  const conTexto = combinar(reverso('VALDERRIELKOSTRAMA'), banco('ELVIRANA VALDERRIEL OSTRAMA'));
  assert.equal(conTexto.valores.apellidos, 'Valderriel Ostrama');
  const sinTexto = combinar(reverso('VALDERRIELKOSTRAMA'));
  assert.equal(sinTexto.valores.apellidos, 'Valderrielkostrama', 'sin corroboración no se toca');
});

test('MRZ nombres: un «K» suelto al final del nombre es el relleno mal leído', () => {
  const resultado = combinar(td1({ nombre: 'ELVIRANA<K' }).join('\n'), banco('ELVIRANA VALDERRIEL OSTRAMA'));
  assert.equal(resultado.valores.nombre, 'Elvirana');
});

test('MRZ nombres: una letra mal leída se corrige con la única palabra visible parecida y otro papel lo confirma', () => {
  const resultado = combinar(
    td1({ apellidos: 'VALDERRIEL<OSTRAMO' }).join('\n'),
    banco('ELVIRANA VALDERRIEL OSTRAMA'),
  );
  assert.equal(resultado.valores.apellidos, 'Valderriel Ostrama');
  assert.equal(resultado.origenes.apellidos.confirmado, true, 'el banco dice lo mismo, con el mismo DNI');
  const sinBanco = combinar(td1({ apellidos: 'VALDERRIEL<OSTRAMO' }).join('\n'));
  assert.equal(sinBanco.valores.apellidos, 'Valderriel Ostramo', 'sin texto visible no hay con qué corregir');
});

test('MRZ casos de demo: los ejemplos de la app siguen dando su misma zona', () => {
  const reverso = leer([EJEMPLOS['caso-1-limpio']['identidad-reverso']]);
  assert.equal(reverso.documento.valor, '00002951F');
  const pasaporte = leer([EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte]);
  assert.equal(pasaporte.documento.valor, 'X0002681J');
});
