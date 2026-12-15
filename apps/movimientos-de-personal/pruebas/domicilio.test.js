'use strict';

/**
 * Una o más pruebas con nombre por cada regla de la lectura del domicilio (L-16 geometría, L-17 geografía,
 * L-18 callejero), sobre el núcleo (sin navegador y sin motor): textos y cajas de palabras de ejemplo con los
 * errores típicos del OCR. Todos los nombres, calles y números son inventados. La última prueba comprueba que
 * ninguna regla se queda sin prueba. La lectura real, con el motor, se prueba en pantalla-documentos.prueba.js.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { cargarApp, fecha, plano } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const { App } = cargarApp();
const { domicilio, geografia, callejero, parecido, lecturaPaginas, lecturaCombinada } = App;
const HOY = fecha('16/03/2026');
const REGLAS = ['L-16', 'L-17', 'L-18'];

const leer = (texto) => plano(domicilio.extraer(texto.split('\n')));
const revisar = (datos, contexto = App) => plano(contexto.geografia.revisar(datos));
const corregir = (calle, cps, contexto = App) => plano(contexto.callejero.corregir(calle, cps));

/** Las palabras de unas filas de texto con su caja, a la altura de la fila (y un pequeño desnivel por palabra). */
function cajasDe(filas, { desnivel = 3 } = {}) {
  const palabras = [];
  filas.forEach((fila, numero) => {
    let x0 = 10;
    fila.forEach((texto, posicion) => {
      const y0 = 100 + numero * 40 + (posicion % 2) * desnivel;
      palabras.push({ text: texto, bbox: { x0, y0, x1: x0 + texto.length * 12, y1: y0 + 20 } });
      x0 += texto.length * 12 + 8;
    });
  });
  return palabras;
}

/** Un reverso de identidad con el texto dado y la zona de lectura de ejemplo (para que se reconozca el papel). */
function reversoCon(lineas, palabras) {
  const mrz = EJEMPLOS['caso-1-limpio']['identidad-reverso'].split('\n').slice(-3).join('\n');
  return plano(lecturaPaginas.leer(`${lineas}\n${mrz}`, HOY, { archivo: 'prueba.png', pagina: 1, palabras }));
}

// --- parecido (la base de L-16, L-17 y L-18) -----------------------------------------------------

test('L-18 el parecido da lo mismo que el de Ratcliff/Obershelp de difflib', () => {
  const { ratio } = parecido;
  assert.equal(ratio('tide', 'diet'), 0.25);
  assert.equal(ratio('abcde', 'bcdef'), 0.8);
  assert.equal(ratio('de la prueba', 'de la pradera'), 0.8);
  assert.equal(ratio('de la prueba', 'de la pruba').toFixed(4), '0.9565');
  assert.equal(ratio('', ''), 1);
  assert.equal(ratio('a', 'b'), 0);
  assert.equal(parecido.forma('  Plaça, DEL-Sol  '), 'placa del sol');
  assert.equal(parecido.mejorParecida('pruba', ['prueba', 'puerta'], 0.8), 'prueba');
  assert.equal(parecido.mejorParecida('xyz', ['prueba', 'puerta'], 0.8), null);
});

// --- L-16 domicilio por geometría ----------------------------------------------------------------

test('L-16 la etiqueta se reconoce por parecido: mayúsculas, M leída como W, ceros, pegada a otra palabra', () => {
  const esperado = { poblacion: 'LEGANES', provincia: 'MADRID', domicilio: 'C/ DEL SOL 4' };
  for (const etiqueta of ['DOMICILIO', 'Domicili', 'D0MICILIO', 'DOWICILIO', 'DOMlCILIO', 'ADDRESS']) {
    assert.deepEqual(leer(`${etiqueta}\nC/ DEL SOL 4\nLEGANES\nMADRID`), esperado, etiqueta);
  }
  assert.deepEqual(
    leer('DOWICILIO C/ DEL SOL 4\nLEGANES\nMADRID'),
    esperado,
    'con la calle en la misma línea',
  );
});

test('L-16 el bloque acaba en la siguiente etiqueta o a las 4 líneas, y reparte calle, población, provincia y código', () => {
  const lugar =
    'DOMICILIO\nC/ DEL SOL 4 2ºB\nVILLADEMO DEL VALLE\nMADRID\nLUGAR DE NACIMIENTO\nCIUDAD EJEMPLO';
  assert.deepEqual(leer(lugar), {
    poblacion: 'VILLADEMO DEL VALLE',
    provincia: 'MADRID',
    domicilio: 'C/ DEL SOL 4 2ºB',
  });
  for (const cierre of ['HIJO/A DE', 'EQUIPO 28123X4', 'OBSERVACIONES', 'PADRES']) {
    const sin = leer(`DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\n${cierre}\nOTRA CALLE 9\nBARCELONA`);
    assert.equal(sin.provincia, 'MADRID', cierre);
  }
  const largo = leer('DOMICILIO\nC/ DEL SOL 4\nESCALERA B\nBLOQUE 2\nLEGANES\nMADRID');
  assert.equal(
    largo.provincia,
    'LEGANES',
    'el bloque se corta a las 4 líneas: lo de después no es del domicilio',
  );
  assert.deepEqual(leer('DOMICILIO\nC/ DEL SOL 4\n28912 LEGANES\nMADRID'), {
    cp: '28912',
    poblacion: 'LEGANES',
    provincia: 'MADRID',
    domicilio: 'C/ DEL SOL 4',
  });
  assert.equal(leer('DOMICILIO\nC/ DEL SOL 4\n28912\nLEGANES\nMADRID').cp, '28912');
  assert.equal(
    leer('DOMICILIO\nC/ DEL SOL 4\n99912 LEGANES\nMADRID').cp,
    undefined,
    'la provincia 99 no existe',
  );
});

test('L-16 descartes: un país suelto, una hora, el código del equipo, la zona de lectura y las cifras de la provincia', () => {
  const esperado = { poblacion: 'LEGANES', provincia: 'MADRID', domicilio: 'C/ DEL SOL 4' };
  assert.deepEqual(leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\nESP'), esperado, 'país suelto');
  assert.deepEqual(leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID ESP'), esperado, 'país tras la provincia');
  assert.deepEqual(leer('DOMICILIO\n12:34\nC/ DEL SOL 4\nLEGANES\nMADRID'), esperado, 'hora');
  assert.deepEqual(
    leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\nEQUIPO 28123X4\n12:34'),
    esperado,
    'equipo',
  );
  assert.deepEqual(
    leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\n28123X4Z'),
    esperado,
    'código de equipo suelto',
  );
  const mrz = 'IDESPAAA000589599999999R<<<<<<\n6512310F3203309ESP<<<<<<<<<<<6';
  assert.deepEqual(leer(`DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID\n${mrz}`), esperado, 'zona de lectura');
  assert.deepEqual(leer('DOMICILIO\nC/ DEL SOL 4\nLEGANES\nMADRID 28'), esperado, 'la provincia sin cifras');
});

test('L-16 hacia abajo: en la tarjeta de residencia, sin etiqueta, el domicilio va debajo del lugar de nacimiento', () => {
  const tarjeta = 'LUGAR DE NACIMIENTO\nCIUDAD EJEMPLO\nC/ DEL SOL 4\nLEGANES\nMADRID\nEQUIPO 28123X4';
  assert.deepEqual(leer(tarjeta), { poblacion: 'LEGANES', provincia: 'MADRID', domicilio: 'C/ DEL SOL 4' });
  // Sin una provincia al final del bloque no se acepta lo de abajo (no se inventa).
  assert.deepEqual(leer('LUGAR DE NACIMIENTO\nCIUDAD EJEMPLO\nRUIDO UNO\nRUIDO DOS\nRUIDO TRES'), {});
});

test('L-16 sin etiqueta, el bloque puede estar encima del lugar de nacimiento; si arriba hay filiación, no se lee', () => {
  const encima = 'C/ DEL SOL 4\nLEGANES\nMADRID\nLUGAR DE NACIMIENTO\nCIUDAD EJEMPLO';
  assert.deepEqual(leer(encima), { poblacion: 'LEGANES', provincia: 'MADRID', domicilio: 'C/ DEL SOL 4' });
  const filiacion = 'HIJO/A DE\nPEPE\nLUGAR DE NACIMIENTO\nCIUDAD EJEMPLO\nC/ A 1\nX\nMADRID';
  assert.deepEqual(leer(filiacion), {}, 'los nombres de los padres no son domicilio');
});

test('L-16 si el papel trae los campos con su etiqueta («población», «provincia», «código postal»), mandan esos', () => {
  const texto =
    'DOMICILIO\nCalle del Ejemplo 3\nPOBLACIÓN\nVillademo\nPROVINCIA\nMadrid\nCÓDIGO POSTAL\n28912';
  assert.deepEqual(leer(texto), {
    domicilio: 'Calle del Ejemplo 3',
    poblacion: 'Villademo',
    provincia: 'Madrid',
    cp: '28912',
  });
});

test('L-16 con las cajas de palabras se rehacen las líneas aunque lleguen desordenadas y algo torcidas', () => {
  const filas = [
    ['DOMICILIO'],
    ['Calle', 'de', 'la', 'Prueba', '12,', 'piso', 'tercero'],
    ['Leganés'],
    ['Madrid'],
  ];
  const palabras = cajasDe(filas);
  assert.deepEqual(plano(App.renglones.lineasVisuales(palabras.toReversed())), [
    'DOMICILIO',
    'Calle de la Prueba 12, piso tercero',
    'Leganés',
    'Madrid',
  ]);
  // El texto del OCR lo trae todo en una línea (no hay por dónde repartirlo); las cajas, no.
  const pegado = 'DOMICILIO Calle de la Prueba 12, piso tercero Leganés Madrid';
  const pagina = reversoCon(pegado, palabras.toReversed());
  assert.equal(pagina.tipo, 'identidad-reverso');
  assert.equal(pagina.visual.domicilio, 'Calle de la Prueba 12, piso tercero');
  assert.equal(pagina.visual.poblacion, 'Leganés');
  assert.equal(pagina.visual.provincia, 'Madrid');
  // Sin cajas se usan las líneas del texto, como siempre.
  const sinCajas = reversoCon('DOMICILIO\nCalle de la Prueba 12, piso tercero\nLeganés\nMadrid');
  assert.equal(sinCajas.visual.domicilio, 'Calle de la Prueba 12, piso tercero');
  assert.equal(sinCajas.visual.provincia, 'Madrid');
});

// --- L-17 geografía CP ↔ población ↔ provincia --------------------------------------------------

test('L-17 lo que cuadra (código postal, población y provincia) pasa sin notas y queda como comprobado', () => {
  const dato = revisar({ cp: '28912', poblacion: 'Leganés', provincia: 'Madrid' });
  assert.deepEqual(dato.valores, { provincia: 'Madrid', cp: '28912', poblacion: 'Leganés' });
  assert.deepEqual(dato.notas, {});
  assert.deepEqual(Object.keys(dato.comprobado).sort(), ['cp', 'poblacion', 'provincia']);
});

test('L-17 una población con una errata se corrige con la tabla y se dice en ámbar', () => {
  const dato = revisar({ cp: '28940', poblacion: 'Fuenlabrda', provincia: 'Madrid' });
  assert.equal(dato.valores.poblacion, 'Fuenlabrada');
  assert.match(dato.notas.poblacion, /corregido.*«Fuenlabrda»/);
  assert.equal(revisar({ poblacion: 'Xyz' }).valores.poblacion, 'Xyz', 'sin parecido no se toca');
  assert.equal(revisar({ poblacion: 'Gestafe' }).valores.poblacion, 'Getafe');
});

test('L-17 un código postal de otra provincia se descarta (no se inventa) y uno que no es del municipio, ámbar en los dos', () => {
  const otro = revisar({ cp: '08912', poblacion: 'Leganés', provincia: 'Madrid' });
  assert.equal(otro.valores.cp, undefined);
  assert.equal(otro.descartados.cp, '08912');
  assert.deepEqual(otro.notas, {});
  const ajeno = revisar({ cp: '28912', poblacion: 'Getafe', provincia: 'Madrid' });
  assert.equal(ajeno.valores.cp, '28912', 'se deja como se leyó…');
  assert.match(ajeno.notas.cp, /28912 no es de Getafe/);
  assert.equal(ajeno.notas.cp, ajeno.notas.poblacion, '…y se avisa en los dos datos');
  const sinCifras = revisar({ cp: '2891', poblacion: 'Getafe', provincia: 'Madrid' });
  assert.equal(sinCifras.descartados.cp, '2891');
});

test('L-17 un municipio de otra provincia que la leída da ámbar en la población y en la provincia', () => {
  const dato = revisar({ poblacion: 'Leganés', provincia: 'Barcelona' });
  assert.match(dato.notas.provincia, /Leganés es de Madrid, no de Barcelona/);
  assert.equal(dato.notas.provincia, dato.notas.poblacion);
  const parecida = revisar({ poblacion: 'Leganés', provincia: 'Madrd' });
  assert.equal(parecida.valores.provincia, 'Madrid', 'la provincia con una errata se reconoce');
});

test('L-17 se deduce lo que falta si solo hay una posibilidad, siempre con su nota ámbar', () => {
  const delMunicipio = revisar({ poblacion: 'Algete' });
  assert.equal(delMunicipio.valores.cp, '28110', 'Algete tiene un único código postal');
  assert.match(delMunicipio.notas.cp, /deducido: es el único de Algete/);
  assert.equal(delMunicipio.valores.provincia, 'Madrid');
  assert.match(delMunicipio.notas.provincia, /deducida/);
  const delCodigo = revisar({ cp: '28110' });
  assert.equal(delCodigo.valores.poblacion, 'Algete');
  assert.match(delCodigo.notas.poblacion, /única con el código postal 28110/);
  const variosCodigos = revisar({ poblacion: 'Getafe' });
  assert.equal(variosCodigos.valores.cp, undefined, 'con varios códigos no se escoge ninguno');
  assert.equal(variosCodigos.valores.provincia, 'Madrid');
});

test('L-17 lo desconocido se deja como se leyó; la basura (cifras, etiquetas) se descarta', () => {
  const inventado = revisar({ cp: '28912', poblacion: 'Villademo del Valle', provincia: 'Madrid' });
  assert.equal(inventado.valores.poblacion, 'Villademo del Valle');
  assert.deepEqual(inventado.notas, {}, 'una población que la tabla no conoce no es motivo de ámbar');
  assert.equal(
    revisar({ cp: '28912', poblacion: 'Calle 12:30', provincia: 'Madrid' }).descartados.poblacion,
    'Calle 12:30',
  );
  assert.equal(revisar({ poblacion: 'PROVINCIA', provincia: 'Madrid' }).descartados.poblacion, 'PROVINCIA');
  assert.deepEqual(revisar({}).valores, {});
});

test('L-17 un código de otra provincia que la del código (enclave) vale si la tabla lo trae así', () => {
  const dato = revisar({ cp: '28190', provincia: 'Guadalajara' });
  assert.equal(dato.valores.cp, '28190');
  assert.deepEqual(dato.notas, {});
  const conPoblacion = revisar({ cp: '28190', poblacion: 'Cardoso de la Sierra', provincia: 'Guadalajara' });
  assert.equal(
    conPoblacion.valores.poblacion,
    'El Cardoso de la Sierra',
    'el artículo que la tabla pone detrás',
  );
});

test('L-17 sin tabla cargada no se comprueba ni se inventa nada', () => {
  const contexto = cargarApp();
  contexto.GeoCodigos = undefined;
  const dato = revisar({ cp: '28912', poblacion: 'Villademo', provincia: 'Madrid' }, contexto.App);
  assert.equal(dato.valores.poblacion, 'Villademo');
  assert.equal(dato.valores.cp, '28912');
  assert.deepEqual(dato.notas, {});
  assert.equal(contexto.App.geografia.existeCp('28912'), false);
});

test('L-17 la tabla trae varias formas de un mismo municipio (artículo detrás, dos lenguas)', () => {
  for (const [escrito, oficial] of [
    ['La Algaba', 'La Algaba'],
    ['Sevilla', 'Sevilla'],
  ]) {
    assert.equal(geografia.buscarMunicipio(escrito)?.nombre, oficial, escrito);
  }
  const enCastellano = geografia.buscarMunicipio('Castellón de la Plana').municipio;
  assert.deepEqual(plano(geografia.buscarMunicipio('Castelló de la Plana').municipio), plano(enCastellano));
  assert.equal(geografia.provinciasDeCp('28190').includes('28'), true);
  assert.equal(geografia.existeCp('00000'), false);
});

// --- L-18 callejero ------------------------------------------------------------------------------

test('L-18 una calle que está en el callejero del código postal se da por buena y no se toca', () => {
  const dato = corregir('Calle de la Prueba 12, piso tercero', ['28912']);
  assert.equal(dato.validada, true);
  assert.equal(dato.cambiada, false);
  assert.equal(dato.texto, 'Calle de la Prueba 12, piso tercero');
  assert.equal(dato.resto, '12, piso tercero');
});

test('L-18 con una errata y un parecido de 0,86 o más se corrige, conservando el tipo, el número, el piso y la puerta', () => {
  const dato = corregir('Calle de la Pruba 12, piso tercero', ['28912']);
  assert.equal(dato.texto, 'Calle de la Prueba 12, piso tercero');
  assert.equal(dato.cambiada, true);
  assert.ok(dato.parecido >= callejero.UMBRAL);
  assert.equal(corregir('C/ Pruba nº 3 2ºB', ['28912']).texto, 'C/ de la Prueba nº 3 2ºB');
  assert.equal(corregir('Calle de la Pruba S/N', ['28912']).texto, 'Calle de la Prueba S/N');
});

test('L-18 por debajo del umbral nunca se cambia nada: se deja como se leyó y se dice cuál era la más parecida', () => {
  assert.equal(callejero.UMBRAL, 0.86);
  const dato = corregir('Avenida del Ensallo 7', ['46934']);
  assert.equal(dato.cambiada, false);
  assert.equal(dato.validada, false);
  assert.equal(dato.texto, 'Avenida del Ensallo 7');
  assert.ok(dato.parecido < callejero.UMBRAL);
  assert.equal(dato.masParecida, 'del Ensayo');
  // Una calle parecida pero distinta (otra vía real del mismo código) no se confunde con la leída.
  assert.equal(corregir('Calle de la Pradera 5', ['28912']).texto, 'Calle de la Pradera 5');
  const lejos = corregir('Calle Totalmente Otra 5', ['28912']);
  assert.equal(lejos.cambiada, false);
  assert.equal(lejos.texto, 'Calle Totalmente Otra 5');
});

test('L-18 un nombre pegado con una cifra en medio se arregla si, sin espacios, se parece 0,92 o más', () => {
  const dato = corregir('Calle PINAR1SECO 4', ['08917']);
  assert.equal(dato.texto, 'Calle del Pinar Seco 4');
  assert.ok(dato.parecido >= callejero.UMBRAL_GARABATO);
  assert.equal(corregir('Calle PINAR1XXXX 4', ['08917']).cambiada, false);
});

test('L-18 sin callejero para ese código postal no se comprueba nada (ni se avisa)', () => {
  const dato = corregir('Calle Cualquiera 7', ['99999']);
  assert.equal(dato.hayVias, false);
  assert.equal(dato.validada, false);
  assert.equal(dato.texto, 'Calle Cualquiera 7');
  assert.equal(callejero.hayVias(['28912']), true);
  assert.equal(callejero.hayVias([]), false);
  const pagina = reversoCon('DOMICILIO\nCalle Cualquiera 7\nBilbao\nVizcaya');
  assert.equal(pagina.notas.domicilio, undefined);
  assert.equal(pagina.comprobado.domicilio, undefined);
});

test('L-18 se parte la vía en tipo, nombre y resto (número, S/N, piso), con el tipo escrito de cualquier forma', () => {
  const partir = (texto) => plano(callejero.partir(texto));
  assert.deepEqual(partir('C/ Mayor, 4 2ºB'), { tipo: 'C/', leido: 'C/', nombre: 'Mayor', resto: '4 2ºB' });
  assert.deepEqual(partir('Av. Ensayo Nº 7 piso 1'), {
    tipo: 'AV',
    leido: 'Av.',
    nombre: 'Ensayo',
    resto: 'Nº 7 piso 1',
  });
  assert.deepEqual(partir('Carrer Gran S/N'), { tipo: 'C/', leido: 'Carrer', nombre: 'Gran', resto: 'S/N' });
  assert.equal(partir('Calle de la Prueba 12').nombre, 'de la Prueba', '«Calle de» no es un tipo de vía');
});

test('L-18 se puede cargar otro callejero con el mismo formato (vias por código postal, «TIPO|Nombre (artículo)»)', () => {
  const contexto = cargarApp();
  contexto.CallejeroDatos = { vias: { '01001': ['CL|Alta (de la)', 'AV|Gasteiz'] } };
  assert.equal(corregir('Calle Alta 5', ['01001'], contexto.App).texto, 'Calle de la Alta 5');
  assert.equal(corregir('Avda Gasteiz 5', ['01001'], contexto.App).validada, true);
  assert.equal(contexto.App.callejero.hayVias(['28912']), false, 'el de demostración ya no está');
  // Los datos de demostración documentan el formato y solo traen calles inventadas.
  const texto = fs.readFileSync(`${__dirname}/../app/lib/geo/callejero-demo.js`, 'utf8');
  assert.match(texto, /<TIPO>\|<Nombre>/);
});

// --- Integración: el domicilio que sale de los papeles --------------------------------------------

test('L-16 el domicilio de cada caso de demostración sale bien, con su origen, y los casos sin reverso no lo rellenan', () => {
  const esperados = {
    'caso-1-limpio': ['Calle de la Prueba 12, piso tercero', '28912', 'Villademo del Valle', 'Madrid'],
    'caso-2-torcido': ['Avenida del Ensayo 7, piso primero', '46934', 'Campollano', 'Valencia'],
    'caso-3-reves': ['Plaza del Simulacro 3, bajo', '41905', 'Rioprueba', 'Sevilla'],
  };
  for (const [caso, [calle, cp, poblacion, provincia]] of Object.entries(esperados)) {
    const paginas = Object.values(EJEMPLOS[caso]).map((texto) => lecturaPaginas.leer(texto, HOY));
    const junto = plano(lecturaCombinada.combinar(paginas, HOY));
    assert.deepEqual(
      [junto.valores.domicilio, junto.valores.cp, junto.valores.poblacion, junto.valores.provincia],
      [calle, cp, poblacion, provincia],
      caso,
    );
    assert.deepEqual(junto.notas.domicilio, undefined, `${caso}: la calle del callejero no da ámbar`);
    assert.match(junto.origenes.domicilio.texto, /calle comprobada con el callejero/);
    assert.match(junto.origenes.provincia.texto, /provincia comprobada con el código postal/);
  }
  for (const caso of Object.keys(EJEMPLOS).filter((nombre) => !(nombre in esperados))) {
    const paginas = Object.values(EJEMPLOS[caso]).map((texto) => lecturaPaginas.leer(texto, HOY));
    const junto = plano(lecturaCombinada.combinar(paginas, HOY));
    for (const dato of ['domicilio', 'cp', 'poblacion', 'provincia']) {
      if (!Object.keys(EJEMPLOS[caso]).some((pagina) => pagina.includes('reverso'))) {
        assert.equal(junto.valores[dato], undefined, `${caso}: ${dato}`);
      }
    }
  }
});

test('L-18 una calle leída con una errata sale corregida en la página, con su nota ámbar y su origen', () => {
  const texto = EJEMPLOS['caso-1-limpio']['identidad-reverso'].replace(
    'Calle de la Prueba',
    'Calle de la Pruba',
  );
  const pagina = plano(lecturaPaginas.leer(texto, HOY));
  assert.equal(pagina.visual.domicilio, 'Calle de la Prueba 12, piso tercero');
  assert.equal(pagina.crudos.domicilio, 'Calle de la Pruba 12, piso tercero', 'lo leído queda guardado');
  assert.match(
    pagina.notas.domicilio,
    /Calle corregida con el callejero \(se leyó «Calle de la Pruba 12, piso tercero»; parecido 0\.9\d\)/,
  );
  const junto = plano(lecturaCombinada.combinar([lecturaPaginas.leer(texto, HOY)], HOY));
  assert.match(junto.notas.domicilio, /Calle corregida/);
});

test('L-18 una calle que no está en un código postal con callejero deja la calle como se leyó y avisa', () => {
  const texto = EJEMPLOS['caso-1-limpio']['identidad-reverso'].replace(
    'Calle de la Prueba',
    'Calle del Cerro Alto',
  );
  const pagina = plano(lecturaPaginas.leer(texto, HOY));
  assert.equal(pagina.visual.domicilio, 'Calle del Cerro Alto 12, piso tercero');
  assert.match(
    pagina.notas.domicilio,
    /No se ha encontrado esa calle en el callejero del código postal 28912/,
  );
  assert.equal(pagina.comprobado.domicilio, undefined);
});

test('L-17 un código postal que no cuadra con la provincia sale sin código y con el leído guardado como descartado', () => {
  const texto = EJEMPLOS['caso-1-limpio']['identidad-reverso'].replace('28912', '08912');
  const pagina = plano(lecturaPaginas.leer(texto, HOY));
  assert.equal(pagina.visual.cp, undefined);
  assert.equal(pagina.descartados.cp, '08912');
  assert.equal(pagina.visual.poblacion, 'Villademo del Valle');
});

// --- Cobertura de las reglas ----------------------------------------------------------------------

test('cada regla L-16, L-17 y L-18 de la ficha tiene su prueba con nombre', () => {
  const origen = fs.readFileSync(__filename, 'utf8');
  for (const regla of REGLAS) {
    assert.ok(new RegExp(`^test\\('${regla} `, 'm').test(origen), `falta una prueba «${regla} …»`);
  }
});
