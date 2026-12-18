'use strict';

/**
 * El anverso del DNI o la TIE leído por la posición de sus rótulos (validez, nacimiento, sexo, nacionalidad y el
 * rótulo único «APELLIDOS Nombres» de la TIE), con lo que la banda MRZ confirma y lo que no. Las palabras con sus
 * cajas están inventadas: una fila cada 40 píxeles, de 20 de alto.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { lecturaPaginas, lecturaCombinada } = App;
const { td1 } = constructores(App);
const HOY = fecha('16/03/2026');

/** Palabras con caja: cada fila es una lista de [texto, columna]; la columna se mide en bloques de 100 píxeles. */
function palabrasDe(filas) {
  return filas.flatMap((fila, i) =>
    fila.flatMap(([texto, columna]) =>
      texto.split(' ').map((palabra, k) => ({
        texto: palabra,
        caja: { x0: columna * 100 + k * 70, y0: i * 40, x1: columna * 100 + k * 70 + 60, y1: i * 40 + 20 },
      })),
    ),
  );
}
const textoDe = (filas) => filas.map((fila) => fila.map(([texto]) => texto).join(' ')).join('\n');
const leer = (filas, texto = textoDe(filas)) =>
  plano(lecturaPaginas.leer(texto, HOY, { archivo: 1, palabras: palabrasDe(filas) }));

// El anverso de un DNI: «NACIMIENTO» va en la columna de la derecha, con la fecha de emisión a su izquierda.
const DNI = [
  [['DOCUMENTO NACIONAL DE IDENTIDAD', 0]],
  [['APELLIDOS', 0]],
  [['VALDERRIEL OSTRAMA', 0]],
  [['NOMBRE', 0]],
  [['ELVIRANA', 0]],
  [
    ['SEXO', 0],
    ['NACIONALIDAD', 3],
    ['NACIMIENTO', 7],
  ],
  [
    ['F', 0],
    ['ESP', 3],
    ['14 03 1991', 7],
  ],
  [
    ['EMISION', 0],
    ['VALIDEZ', 3],
    ['NUM SOPORTE', 7],
  ],
  [
    ['22 07 2021', 0],
    ['22 07 2031', 3],
    ['BAB123456', 7],
  ],
  [['DNI 00002951F', 0]],
];

test('anverso por posición: validez, nacimiento, sexo y nacionalidad de debajo de su rótulo', () => {
  const pagina = leer(DNI);
  assert.equal(pagina.visual.nacimiento, '14/03/1991');
  assert.equal(pagina.visual.caducidad, '22/07/2031');
  assert.equal(pagina.visual.sexo, 'F');
  assert.equal(pagina.visual.nacionalidad, 'ESP');
  assert.equal(
    pagina.sinConfirmar.nacimiento,
    undefined,
    'lo que la lectura por etiquetas ya dio no se marca',
  );
  assert.equal(pagina.sinConfirmar.caducidad, true, 'lo tomado de su rótulo sin banda va a revisar');
});

test('anverso: con «NACIMIENTO» en otra columna manda la fecha de debajo de su rótulo, no la primera fecha suelta', () => {
  const filas = DNI.map((fila) => [...fila]);
  filas[5] = [
    ['SEXO', 0],
    ['NACIMIENTO', 7],
  ]; // sin rótulo de nacionalidad
  filas[6] = [
    ['F', 0],
    ['14 03 1991', 7],
  ];
  const texto = [
    'APELLIDOS',
    'VALDERRIEL OSTRAMA',
    'NOMBRE',
    'ELVIRANA',
    'SEXO',
    '22 07 2021 14 03 1991',
    'F',
  ].join('\n');
  const pagina = leer(filas, texto);
  assert.equal(pagina.visual.nacimiento, '14/03/1991');
});

test('anverso: una fecha pegada al número de soporte no se pierde', () => {
  const filas = DNI.map((fila) => [...fila]);
  filas[8] = [
    ['22 07 2021', 0],
    ['22 07 2031', 3],
    ['BAB123456', 7],
  ];
  filas[7] = [
    ['EMISION', 0],
    ['VALIDEZ', 3],
  ];
  const pagina = leer(
    filas,
    'DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL OSTRAMA\nNOMBRE\nELVIRANA',
  );
  assert.equal(pagina.visual.caducidad, '22/07/2031');
  assert.equal(pagina.sinConfirmar.caducidad, true, 'sin banda que la confirme');
});

test('anverso: dos fechas distintas bajo el mismo rótulo no se toman ninguna', () => {
  const filas = [
    [['DOCUMENTO NACIONAL DE IDENTIDAD', 0]],
    [['EMISION VALIDEZ', 0]],
    [
      ['22 07 2021', 0],
      ['22 07 2031', 0.5],
    ],
  ];
  const pagina = leer(filas, 'DOCUMENTO NACIONAL DE IDENTIDAD');
  assert.equal(pagina.visual.caducidad, undefined);
});

test('TIE: el rótulo único «APELLIDOS Nombres» deja el último renglón como nombre', () => {
  const filas = [
    [['TARJETA DE IDENTIDAD DE EXTRANJERO', 0]],
    [['APELLIDOS Nombres', 0]],
    [['ZARBELONI TRUMPALDE', 0]],
    [['LUNARIA', 0]],
    [
      ['SEXO', 0],
      ['NACIONALIDAD', 3],
    ],
    [
      ['F', 0],
      ['MAR', 3],
    ],
  ];
  const texto = 'TARJETA DE IDENTIDAD DE EXTRANJERO\nAPELLIDOS Nombres\nZARBELONI TRUMPALDE\nLUNARIA';
  const pagina = leer(filas, texto);
  assert.deepEqual(pagina.visual.apellidos, ['ZARBELONI', 'TRUMPALDE']);
  assert.deepEqual(pagina.visual.nombre, ['LUNARIA']);
  assert.equal(pagina.visual.nacionalidad, 'MAR');
});

test('TIE: con un solo apellido y el rótulo único tampoco se toma el nombre por un apellido', () => {
  const filas = [
    [['TARJETA DE IDENTIDAD DE EXTRANJERO', 0]],
    [['APELLIDOS Nombres', 0]],
    [['ZARBELONI', 0]],
    [['LUNARIA BELDA', 0]],
    [
      ['SEXO', 0],
      ['NACIONALIDAD', 3],
    ],
    [
      ['F', 0],
      ['MAR', 3],
    ],
  ];
  const pagina = leer(filas);
  assert.deepEqual(pagina.visual.apellidos, ['ZARBELONI']);
  assert.deepEqual(pagina.visual.nombre, ['LUNARIA', 'BELDA']);
});

test('nacimiento de hace menos de 16 años: no es creíble y se descarta si no lo respalda la banda', () => {
  const filas = DNI.map((fila) => [...fila]);
  filas[6] = [
    ['F', 0],
    ['ESP', 3],
    ['14 03 2015', 7],
  ];
  const pagina = leer(filas);
  assert.equal(pagina.visual.nacimiento, undefined);
  assert.equal(pagina.descartados.nacimiento, '14/03/2015');
});

test('lo leído bajo su rótulo sin banda va a revisar, y con la banda que dice lo mismo queda en verde', () => {
  const sinBanda = plano(
    lecturaCombinada.combinar(
      [lecturaPaginas.leer(textoDe(DNI), HOY, { archivo: 1, palabras: palabrasDe(DNI) })],
      HOY,
    ),
  );
  assert.equal(sinBanda.valores.nacimiento, '14/03/1991');
  const [l1, l2, l3] = td1();
  const reverso = lecturaPaginas.leer(`${l1}\n${l2}\n${l3}`, HOY);
  const anverso = lecturaPaginas.leer(textoDe(DNI), HOY, { archivo: 1, palabras: palabrasDe(DNI) });
  const conBanda = plano(lecturaCombinada.combinar([anverso, reverso], HOY));
  assert.equal(conBanda.valores.nacimiento, '14/03/1991');
  assert.equal(conBanda.notas.nacimiento, undefined);
  assert.equal(conBanda.notas.caducidad, undefined);
});
