'use strict';

/**
 * La zona de lectura del pasaporte (TD3) a la que el OCR le ha comido el relleno, el principio o el «P<PAÍS», los
 * controles que no son cifra y los nombres de la banda con cifras por letras. Textos inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { mrz } = App;
const { td1, td3 } = constructores(App);
const HOY = fecha('16/03/2026');
const leer = (lineas) => plano(mrz.leer(lineas.join('\n'), HOY));
const PASAPORTE = { pais: 'COL', apellidos: 'QUISPEROMERO<LAVADO', nombre: 'JORGELINO', numero: 'AB1234567' };

test('pasaporte con el relleno de la línea 2 comido: se reconstruye y mandan los controles de las fechas', () => {
  const [nombres, datos] = td3(PASAPORTE);
  const sinRelleno = datos.slice(0, 29); // hasta la caducidad y su control, más un par de «<»
  const zona = leer([nombres, sinRelleno]);
  assert.equal(zona.formato, 'TD3');
  assert.deepEqual(zona.nacimiento, { fecha: '09/09/1984', control: true });
  assert.deepEqual(zona.caducidad, { fecha: '30/08/2025', control: true });
  assert.equal(zona.nacionalidad, 'COL');
  assert.equal(zona.apellidos, 'QUISPEROMERO LAVADO');
  assert.equal(zona.nombre, 'JORGELINO');
});

test('pasaporte con el país de dos letras: se rellena y, si no se entiende, se toma el código impreso suelto', () => {
  const [nombres, datos] = td3(PASAPORTE);
  const dosLetras = datos.slice(0, 10) + 'OL' + datos.slice(13, 30);
  const sinSuelto = leer([nombres, dosLetras]);
  assert.equal(sinSuelto.nacionalidad, 'OL', 'con dos letras hay varios países posibles: no se adivina');
  assert.equal(sinSuelto.paisReparado, true);
  const conSuelto = leer(['COL', nombres, dosLetras]);
  assert.equal(conSuelto.nacionalidad, 'COL');
  assert.equal(conSuelto.paisReparado, true, 'el país de la banda no se pudo comprobar');
  assert.deepEqual(conSuelto.caducidad, { fecha: '30/08/2025', control: true });
});

test('la línea 2 de un pasaporte cuyo número empieza por P no se toma por la de nombres', () => {
  const zona = leer(td3({ ...PASAPORTE, numero: 'PA1234567' }));
  assert.equal(zona.apellidos, 'QUISPEROMERO LAVADO');
  assert.equal(zona.nombre, 'JORGELINO');
});

test('pasaporte sin el principio de la línea 2: se ancla en las fechas, sin número ni país', () => {
  const [nombres, datos] = td3(PASAPORTE);
  const sinPrincipio = datos.slice(4, 44); // sin el principio del número
  const zona = leer([nombres, sinPrincipio]);
  assert.equal(zona.formato, 'TD3');
  assert.deepEqual(zona.nacimiento, { fecha: '09/09/1984', control: true });
  assert.equal(zona.numero.valor, '', 'el número no se puede leer de lo que queda');
  assert.equal(zona.paisReparado, true);
  assert.equal(zona.sexo, 'M');
});

test('pasaporte con las fechas que no cuadran: no se inventa nada', () => {
  const [nombres, datos] = td3(PASAPORTE);
  const mala = datos.slice(0, 13) + '840910' + datos.slice(19, 30);
  assert.equal(mrz.leer([nombres, mala].join('\n'), HOY)?.formato === 'TD3', false);
});

test('nombres de la banda con el «P<PAÍS» comido: solo valen si cada palabra está impresa en la página', () => {
  const [, datos] = td3(PASAPORTE);
  const sinCabecera = 'LQUISPEROMERO<LAVADO<<J0RGELINO<<<<<<<<<<<<<'; // resto del país pegado y un 0 por una O
  const impreso = 'Apellidos / Surname\nQUISPEROMERO LAVADO\nNombre / Given names\nJORGELINO';
  const conImpreso = leer([impreso, sinCabecera, datos]);
  assert.equal(conImpreso.apellidos, 'QUISPEROMERO LAVADO');
  assert.equal(conImpreso.nombre, 'JORGELINO');
  const sinImpreso = leer(['Passport', sinCabecera, datos]);
  assert.equal(sinImpreso.apellidos, '', 'sin lo impreso no se aceptan unos nombres sin controles');
});

test('un control que no es cifra no comprueba nada: el dato queda sin comprobar', () => {
  const [l1, l2, l3] = td1();
  const corrida = l2.slice(0, 6) + 'K' + l2.slice(7); // una letra donde va el control del nacimiento
  const zona = leer([l1, corrida, l3]);
  assert.equal(zona.nacimiento.control, false);
  assert.equal(zona.caducidad.control, true, 'las demás fechas siguen comprobadas');
});

test('una O en la casilla de control se lee como 0; un «<» no comprueba nada', () => {
  const [l1, l2, l3] = td1();
  const ultima = l2.length - 1;
  assert.equal(l2[ultima], '0', 'el ejemplo acaba en un control 0');
  const conOtra = (caracter) => l2.slice(0, ultima) + caracter;
  assert.equal(leer([l1, conOtra('O'), l3]).controlGlobal, true);
  assert.equal(leer([l1, conOtra('<'), l3]).controlGlobal, false);
});

// --- Pasaporte leído por sus rótulos --------------------------------------------------------------

const { lecturaPaginas, lecturaCombinada, pasaporteRotulos } = App;
const IMPRESO = `PASAPORTE / PASSPORT
Tipo / Type  Código / Code  Pasaporte No. / Passport No.
P  COL  AB1234567
Apellidos / Surname
QUISPEROMERO LAVADO
Nombres / Given names
JORGELINO
Nacionalidad / Nationality
COLOMBIANA
Fecha de nacimiento / Date of birth
09 SEP / SEP 1984
Sexo / Sex  Lugar de nacimiento / Place of birth
M  BOGOTA
Fecha de expedición / Date of issue
30 AGO / AUG 2015
Fecha de vencimiento / Date of expiry
30 AGO / AUG 2025`;
const combinar = (...textos) =>
  plano(
    lecturaCombinada.combinar(
      textos.map((texto) => lecturaPaginas.leer(texto, HOY)),
      HOY,
    ),
  );

test('rótulos de pasaporte: bilingües, con un vencimiento que no se confunde con una expedición', () => {
  const tipo = (texto) => pasaporteRotulos.rotulo(texto).tipo;
  assert.equal(tipo('Apellidos / Surname'), 'apellidos');
  assert.equal(tipo('Fecha de vencimiento / Date of expiry'), 'vencimiento');
  assert.equal(tipo('Fecha de expedición / Date of issue'), 'expedicion');
  assert.equal(tipo('Fecha de nacimiento / Date of birth'), 'nacimiento');
  assert.equal(tipo('Lugar de nacimiento / Place of birth'), 'lugar');
  assert.equal(tipo('Fecha de'), '', 'media palabra no es ningún rótulo');
});

test('pasaporte sin banda legible: se lee por sus rótulos, todo a revisar', () => {
  const resultado = combinar(IMPRESO);
  assert.equal(resultado.valores.apellidos, 'Quisperomero Lavado');
  assert.equal(resultado.valores.nombre, 'Jorgelino');
  assert.equal(resultado.valores.nacimiento, '09/09/1984');
  assert.equal(resultado.valores.caducidad, '30/08/2025');
  assert.equal(resultado.valores.nacionalidad, 'Colombiana');
  for (const dato of ['apellidos', 'nombre', 'nacimiento', 'caducidad', 'nacionalidad', 'sexo'])
    assert.ok(resultado.notas[dato], `${dato} va a revisar: no hay banda que lo confirme`);
});

test('pasaporte con banda: lo impreso que dice lo mismo que la banda queda en verde', () => {
  const resultado = combinar([IMPRESO, ...td3(PASAPORTE)].join('\n'));
  for (const dato of ['apellidos', 'nombre', 'nacimiento', 'caducidad', 'nacionalidad', 'sexo'])
    assert.equal(resultado.notas[dato], undefined, `${dato} confirmado por la banda`);
});

test('pasaporte con la banda muy estropeada: la fecha impresa que la banda no confirma sigue en ámbar', () => {
  const mala = td3({ ...PASAPORTE, nacimiento: '840910' });
  const resultado = combinar([IMPRESO, ...mala].join('\n'));
  assert.equal(resultado.valores.nacimiento, '10/09/1984', 'con control bueno manda la banda');
  assert.ok(resultado.notas.nacimiento, 'el texto decía otra fecha: se avisa');
});

test('una tarjeta de identidad de la UE con rótulos en inglés no es un pasaporte', () => {
  const tarjeta = IMPRESO.replace('PASAPORTE / PASSPORT', 'IDENTITY CARD').replace(
    'Passport No.',
    'Card No.',
  );
  const cajas = App.rotuloValor.cajasDe(tarjeta, []);
  assert.equal(pasaporteRotulos.esPasaporte(cajas), false);
});
