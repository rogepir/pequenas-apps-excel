'use strict';

/**
 * Qué líneas del reverso son el domicilio y cuáles no: la banda de lectura no es la etiqueta «address», un DNI/NIE
 * o la oficina que expide el documento no son calle, la etiqueta vacía no vale, la tarjeta de residencia lleva la
 * dirección debajo del lugar de nacimiento (que puede ocupar dos líneas), el reverso sin rótulo se lee por su
 * orden y el domicilio social de una empresa no es el de la persona. Calles y datos inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, plano } = require('./ayuda');

const { App } = cargarApp();
const { domicilio, textoOcr, identificadores } = App;

const leer = (texto) => plano(domicilio.extraer(texto.split('\n')));
const CALLE = { poblacion: 'LEGANES', provincia: 'MADRID', domicilio: 'C/ DEL SOL 4' };
const BANDA =
  'IDESPO00002951F8<<<<<<<<<<<<<<<\n9103144F3107221ESP<<<<<<<<<<<0\nVALDERRIEL<OSTRAMA<<ELVIRANA<<';

/** La página con el domicilio leído de un texto (como lo deja App.lecturaPaginas), sin pasar por el clasificador. */
function pagina(texto) {
  const resultado = { visual: {}, notas: {}, crudos: {}, descartados: {}, comprobado: {} };
  domicilio.leer(resultado, textoOcr.preparar(texto));
  return plano(resultado);
}

test('«ANDRES<FELIPE» de la banda de lectura no se toma por la etiqueta «address»', () => {
  const texto = `C/ DEL SOL 4\nLEGANES\nMADRID\nLUGAR DE NACIMIENTO\nCIUDAD EJEMPLO\n${BANDA.replace('VALDERRIEL<OSTRAMA<<ELVIRANA', 'ANDRES<FELIPE<<ELVIRANA')}`;
  assert.deepEqual(leer(texto), CALLE);
});

test('una etiqueta de domicilio sin nada debajo no era la etiqueta: ni ella ni lo de encima son su dirección', () => {
  assert.deepEqual(leer('DOMICILIO\nLUGAR DE NACIMIENTO\nCIUDAD EJEMPLO'), {});
  // Si la dirección está encima de la etiqueta, solo vale como dirección sin rótulo: se lee, pero a revisar.
  const encima = 'C/ DEL SOL 4\nLEGANES\nMADRID\nDOMICILIO\nLUGAR DE NACIMIENTO\nCIUDAD EJEMPLO';
  assert.deepEqual(leer(encima), CALLE);
  assert.match(pagina(encima).notas.domicilio, /sin el rótulo/);
});

test('un DNI o NIE con su letra buena, pegado a la etiqueta o debajo de ella, no es calle', () => {
  const nie = `X1234567${identificadores.LETRAS_DNI[1234567 % identificadores.LETRAS_DNI.length]}`;
  assert.deepEqual(leer(`DOMICILIO N.I.E.: ${nie}\nC/ DEL SOL 4\nLEGANES\nMADRID`), CALLE);
  assert.deepEqual(
    leer(`DOMICILIO\n${nie}\nC/ DEL SOL 4\nLEGANES\nMADRID`),
    {},
    'un NIE debajo cierra el bloque',
  );
  assert.deepEqual(leer(`DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\n${nie}`), CALLE, 'ni como cuarta línea');
});

test('la oficina que expide el documento («issuing authority») no es domicilio', () => {
  assert.deepEqual(
    leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\nISSUING AUTHORITY\nCOMISARIA EJEMPLO'),
    CALLE,
  );
  assert.deepEqual(leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\nAUTORIDAD EXPEDIDORA\nOFICINA 3'), CALLE);
});

test('la etiqueta de otro bloque con letras mal leídas también cierra el bloque', () => {
  assert.deepEqual(
    leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\nLUDAR DE MACIMIENTO / LLOC DE NAKEME'),
    CALLE,
  );
});

test('la mitad rota de la etiqueta bilingüe «DOMICILIO / DOMICILI» no se queda pegada a la calle', () => {
  assert.deepEqual(leer('DOMICILIO DOAUCILID C/ DEL SOL 4\nLEGANES\nMADRID'), CALLE);
});

const TIE = 'LUGAR DE NACIMIENTO / LLOC DE NAIXEMENT';

test('tarjeta de residencia: la dirección va debajo del lugar de nacimiento, que puede ocupar dos líneas', () => {
  assert.deepEqual(
    leer(`23072024BARCELONA\n${TIE}\nVILLA EJEMPLO - ESP\nC/ DEL SOL 4\nLEGANES\nMADRID`),
    CALLE,
  );
  const dosLineas = `23072024BARCELONA\n${TIE}\nVILLA DE EJEMPLO ALTO\nISLA UNO - ESP\nC/ DEL SOL 4\nLEGANES\nMADRID`;
  assert.deepEqual(leer(dosLineas), CALLE);
});

test('tarjeta de residencia con la etiqueta del lugar de nacimiento mal leída: la fecha y el lugar pegados la delatan', () => {
  assert.deepEqual(
    leer('23072024BARCELONA\nLUGAR DE NAC1M1ENTO\nVILLA EJEMPLO - ESP\nC/ DEL SOL 4\nLEGANES\nMADRID'),
    CALLE,
  );
  assert.deepEqual(
    leer('31022024BARCELONA\nVILLA EJEMPLO - ESP\nC/ DEL SOL 4\nLEGANES\nMADRID'),
    {},
    'el 31 de febrero no existe',
  );
});

test('reverso sin ningún rótulo: la primera terna calle, población y provincia con el lugar de nacimiento debajo', () => {
  const sinRotulo = 'C/ DEL SOL 4 P02 0003\nLEGANES\nMADRID\nHIJO/A DE ANA / LUIS';
  assert.deepEqual(leer(sinRotulo), { ...CALLE, domicilio: 'C/ DEL SOL 4 P02 0003' });
  const conLugar = 'C/ DEL SOL 4\nLEGANES\nMADRID\nSEVILLA\nSEVILLA';
  assert.deepEqual(leer(conLugar), CALLE, 'población y provincia debajo: es el lugar de nacimiento');
  assert.deepEqual(leer('C/ DEL SOL 4\nLEGANES\nMADRID'), {}, 'sin nada debajo no se sabe dónde acaba');
  assert.deepEqual(leer('LEGANES\nMADRID\nSEVILLA\nSEVILLA'), {}, 'el lugar de nacimiento no hace de calle');
});

test('lo leído sin rótulo queda en ámbar en los cuatro datos y lo dice', () => {
  const leida = pagina(`C/ DEL SOL 4\nLEGANES\nMADRID\nHIJO/A DE ANA / LUIS\n${BANDA}`);
  assert.equal(leida.visual.poblacion, 'Leganés');
  for (const dato of ['domicilio', 'poblacion', 'provincia'])
    assert.match(leida.notas[dato], /sin el rótulo «DOMICILIO»/, dato);
  const conRotulo = pagina(`DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\nLUGAR DE NACIMIENTO\n${BANDA}`);
  assert.equal(conRotulo.notas.poblacion, undefined);
});

test('el «domicilio social» de una empresa no es el domicilio de la persona', () => {
  const empresa = pagina('DOMICILIO SOCIAL: C/ DEL SOL 4\nLEGANES\nMADRID\nLUGAR DE NACIMIENTO');
  assert.deepEqual(empresa.visual, {});
  const fiscal = pagina('Domicilio fiscal\nC/ DEL SOL 4\nLEGANES\nMADRID');
  assert.deepEqual(fiscal.visual, {});
});

test('una página que dice «domicilio» pero no parece el reverso de un documento de identidad va a revisar', () => {
  const carta = pagina('DOMICILIO\nCalle de la Prueba 12 P02 0003\nLeganés\nMadrid');
  assert.equal(carta.visual.domicilio, 'Calle de la Prueba 12 P02 0003');
  for (const dato of ['domicilio', 'poblacion', 'provincia'])
    assert.match(carta.notas[dato], /no parece el reverso/, dato);
  const reverso = pagina(`DOMICILIO\nCalle de la Prueba 12 P02 0003\nLeganés\nMadrid\n${BANDA}`);
  assert.equal(reverso.notas.domicilio, undefined);
});
