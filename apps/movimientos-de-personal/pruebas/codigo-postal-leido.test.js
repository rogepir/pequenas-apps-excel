'use strict';

/**
 * El código postal que el documento de identidad no imprime, leído en otro papel del mismo municipio, y los
 * municipios con artículo («L'Hospitalet de Llobregat» = «Hospitalet de Llobregat, L'»). Papeles y direcciones
 * inventados; las calles son las del callejero de demostración (la Calle de la Prueba solo existe en el 28912).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const { App } = cargarApp();
const { codigoPostalLeido, geografia, lecturaPaginas, lecturaCombinada } = App;
const HOY = fecha('16/03/2026');
const TIPO_BANCO = 'certificado-bancario';

const CALLE = 'Calle de la Prueba 12 P02 0003';
const hoja = (...lineas) => ({ tipo: TIPO_BANCO, codigosPostales: codigoPostalLeido.recoger(lineas) });
const busca = (domicilio, ...paginas) =>
  plano(codigoPostalLeido.buscar(paginas, 'Leganés', 'Madrid', domicilio));

test('la hoja trae la misma calle y el mismo portal con el código: es el de la persona', () => {
  assert.deepEqual(busca(CALLE, hoja('Calle de la Prueba 12, 28912 Leganés')), {
    cp: '28912',
    pagina: 0,
    mismaDireccion: true,
  });
  assert.equal(
    busca(CALLE, hoja('Calle de la Prueba 12', '28912 Leganés')).mismaDireccion,
    true,
    'el código, al principio de la línea siguiente',
  );
  assert.equal(
    busca(CALLE, hoja('CL PRUEBA 12, 28912 LEGANES')).mismaDireccion,
    true,
    'sin artículos ni «de la»',
  );
});

test('la misma calle con otro portal (la oficina del banco) o una calle sin portal: el código sirve pero no es seguro', () => {
  assert.deepEqual(
    busca(CALLE, hoja('OFICINA PRINCIPAL', 'Calle de la Prueba 120, 28912 Leganés')).mismaDireccion,
    false,
  );
  assert.deepEqual(
    busca(CALLE, hoja('Calle de la Prueba 1, 28912 Leganés')).mismaDireccion,
    false,
    'el portal 1 no es el 12',
  );
  const sinPortal = busca(CALLE, hoja('Oficina en la Calle de la Prueba', '28912 Leganés'));
  assert.deepEqual([sinPortal.cp, sinPortal.mismaDireccion], ['28912', false]);
  assert.equal(
    busca('Calle de la Prueba S/N', hoja('Calle de la Prueba S/N, 28912 Leganés')).mismaDireccion,
    false,
  );
});

test('con dos códigos del municipio, vale el único en el que existe la calle', () => {
  const dos = busca(CALLE, hoja('28915 Leganés'), hoja('28912 Leganés'));
  assert.deepEqual([dos.cp, dos.pagina], ['28912', 1]);
  assert.equal(
    busca(CALLE, hoja('Calle de la Prueba 12, 28912 Leganés', 'Avenida del Ejemplo 100, 28915 Leganés')).cp,
    '28912',
  );
  // Sin calle que los distinga, dos códigos distintos no se adivinan.
  assert.equal(busca('Calle Sin Callejero 5', hoja('28915 Leganés'), hoja('28916 Leganés')), null);
});

test('un código de otro municipio, el municipio de otra provincia o los papeles de identidad no valen', () => {
  assert.equal(busca(CALLE, hoja('08001 Barcelona')), null);
  assert.equal(codigoPostalLeido.buscar([hoja('28912 Leganés')], 'Leganés', 'Barcelona', CALLE), null);
  const identidad = { tipo: 'identidad-reverso', codigosPostales: hoja('28912 Leganés').codigosPostales };
  assert.equal(codigoPostalLeido.buscar([identidad], 'Leganés', 'Madrid', CALLE), null);
  assert.equal(codigoPostalLeido.buscar([hoja('28912')], 'Poblacióninventada', 'Madrid', CALLE), null);
});

const REVERSO_SIN_CP = `Reverso del documento : MUESTRA
DOMICILIO
Calle de la Prueba 12 P02 0003
POBLACIÓN
Leganés
PROVINCIA
Madrid
${EJEMPLOS['caso-1-limpio']['identidad-reverso'].split('\n').slice(-3).join('\n')}`;

function combinar(lineaDelBanco) {
  const banco = `${EJEMPLOS['caso-1-limpio']['seguridad-social']}\n${lineaDelBanco}`;
  const paginas = [REVERSO_SIN_CP, banco].map((texto) => lecturaPaginas.leer(texto, HOY));
  return plano(lecturaCombinada.combinar(paginas, HOY));
}

test('el código postal que falta se toma del otro papel: verde con la misma dirección, ámbar si solo es del municipio', () => {
  const seguro = combinar('Calle de la Prueba 12 P02 0003, 28912 Leganés');
  assert.equal(seguro.valores.cp, '28912');
  assert.equal(seguro.notas.cp, undefined);
  assert.match(seguro.origenes.cp.texto, /con la misma calle/);
  const dudoso = combinar('Oficina, 28912 Leganés');
  assert.equal(dudoso.valores.cp, '28912');
  assert.match(dudoso.notas.cp, /sin la misma dirección/);
  assert.equal(combinar('Oficina, 08001 Barcelona').valores.cp, undefined, 'otro municipio: vacío');
});

test('los municipios con artículo se reconocen escritos de las dos formas', () => {
  const nombre = (texto) => geografia.buscarMunicipio(texto)?.nombre;
  assert.equal(nombre("Hospitalet de Llobregat, L'"), nombre("L'Hospitalet de Llobregat"));
  assert.ok(nombre("L'Hospitalet de Llobregat"));
  assert.equal(nombre('Prat de Llobregat, El'), nombre('El Prat de Llobregat'));
  assert.ok(nombre('Prat de Llobregat, El'));
  assert.ok(geografia.cpsDelMunicipio("L'Hospitalet de Llobregat", '08').every((cp) => cp.startsWith('089')));
  assert.deepEqual(plano(geografia.cpsDelMunicipio('La Inventada del Todo', '08')), []);
});

// --- El volante de empadronamiento contra el documento de identidad ------------------------------------

const VOLANTE = (...lineas) => `Volante de empadronamiento\nPadrón municipal\n${lineas.join('\n')}`;

function conVolante(...lineasDelVolante) {
  const paginas = [REVERSO_SIN_CP, VOLANTE(...lineasDelVolante)].map((texto) =>
    lecturaPaginas.leer(texto, HOY),
  );
  return plano(lecturaCombinada.combinar(paginas, HOY));
}

test('el volante de empadronamiento con otra calle u otra población deja el domicilio entero para revisar', () => {
  const otraCalle = conVolante('Municipi: Leganés', 'Avenida del Ejemplo 7');
  for (const dato of ['domicilio', 'poblacion', 'provincia'])
    assert.match(otraCalle.notas[dato], /volante de empadronamiento trae otro domicilio/, dato);
  const otraPoblacion = conVolante('Municipio: Getafe', 'Calle de la Prueba 12');
  assert.match(otraPoblacion.notas.domicilio, /otra población u otra calle/);
});

test('el volante con la misma calle y población, o sin nada que contrastar, no cambia nada', () => {
  assert.equal(conVolante('Municipi: Leganés', 'Calle de la Prueba 12').notas.domicilio, undefined);
  assert.equal(conVolante('Calle Prueba 12').notas.domicilio, undefined);
  assert.equal(
    conVolante('Tipus', 'Nom', 'Número').notas.domicilio,
    undefined,
    'una rejilla sin valores no se lee',
  );
});
