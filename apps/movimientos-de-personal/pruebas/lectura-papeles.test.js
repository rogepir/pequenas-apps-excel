'use strict';

/**
 * Pruebas de la lectura completa de papeles (reglas L-07 … L-15 de la ficha y el origen de cada dato, L-19):
 * permiso de conducción, resguardo de extranjería, certificado de la UE, nómina, captura de la app del banco,
 * prioridad de identidad, cotejo, titular de la cuenta, BIC y NUSS. Sobre el núcleo, sin navegador ni motor: textos
 * de OCR de ejemplo (los de ocr-ejemplos.js y variantes con sus errores típicos: letras por cifras, ceros de más,
 * separadores raros) y cajas de palabras inventadas. La lectura real con el motor, en ocr-node.prueba.js.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano, leerRespuestas } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const { App } = cargarApp();
const { clasificador, lecturaPaginas, lecturaCombinada, cotejo, cajas } = App;
const { TIPO } = clasificador;
const HOY = fecha('16/03/2026');

const PERMISO = EJEMPLOS['caso-6-permiso-nomina']['permiso-conduccion'];
const NOMINA = EJEMPLOS['caso-6-permiso-nomina'].nomina;
const BANCO_APP = EJEMPLOS['caso-6-permiso-nomina']['banco-app'];
const RESGUARDO = EJEMPLOS['caso-7-resguardo']['resguardo-extranjeria'];
const BANCO = EJEMPLOS['caso-7-resguardo'].banco;
const SS = EJEMPLOS['caso-7-resguardo']['seguridad-social'];
const UE = EJEMPLOS['caso-8-certificado-ue-pdf']['certificado-ue'];
const SS_CON_TARJETA = EJEMPLOS['caso-8-certificado-ue-pdf']['documentos-p2'];

const leer = (texto, origen) => plano(lecturaPaginas.leer(texto, HOY, origen));
/** Combina los textos como si fueran los archivos 1, 2, 3… de la lista, de una página cada uno. */
const combinar = (...textos) =>
  plano(
    lecturaCombinada.combinar(
      textos.map((texto, i) => lecturaPaginas.leer(texto, HOY, { archivo: i + 1, pagina: 1 })),
      HOY,
    ),
  );
const avisos = (resultado, nivel) => resultado.avisos.filter((aviso) => aviso.nivel === nivel);

// --- L-07 permiso de conducción ------------------------------------------------------------------

test('L-07 el permiso se reconoce por sus campos numerados, aunque el OCR no lea el título', () => {
  assert.equal(leer(PERMISO).tipo, TIPO.PERMISO);
  assert.equal(leer('1) ZAMBRANELO PUERTOLLENA\n2) ANSELMA\n3) 12.06.1986\n5) 00002774Z').tipo, TIPO.PERMISO);
  assert.equal(leer('PERMISO DE CONDUCCION\n1. ZAMBRANELO PUERTOLLENA\n2. ANSELMA').tipo, TIPO.PERMISO);
});

test('L-07 una lista numerada de frases o una página con dos campos no es un permiso', () => {
  assert.equal(leer('1. Primero\n2. Segundo\n3. Tercero\n4. Cuarto').tipo, TIPO.OTRO);
  assert.equal(leer('1. ZAMBRANELO PUERTOLLENA\n2. ANSELMA').tipo, TIPO.OTRO);
});

test('L-07 el permiso da apellidos, nombre, nacimiento y DNI, y nada más', () => {
  const { visual } = leer(PERMISO);
  assert.deepEqual(visual, {
    apellidos: ['ZAMBRANELO', 'PUERTOLLENA'],
    nombre: ['ANSELMA'],
    nacimiento: '12/06/1986',
    dni: '00002774Z',
  });
});

test('L-07 el número del permiso con errores típicos de OCR (cifra por letra, cero de más, O por 0)', () => {
  for (const numero of ['5. 000027747', '5. OOOO2774Z', '5. 0000 2774 Z', '5. 100002774Z']) {
    const { visual } = leer(`1. ZAMBRANELO PUERTOLLENA\n2. ANSELMA\n3. 12.06.1986\n${numero}`);
    assert.equal(visual.dni, '00002774Z', numero);
  }
  const mala = leer('1. ZAMBRANELO PUERTOLLENA\n2. ANSELMA\n3. 12.06.1986\n5. 00002774K');
  assert.equal(mala.visual.dni, undefined, 'una letra que no corresponde al número no se acepta');
  assert.equal(mala.descartados.dni, '00002774K');
});

test('L-07 la fecha del permiso con una letra por cifra y la fecha de caducidad del permiso no son del DNI', () => {
  const { visual } = leer(
    '1. ZAMBRANELO PUERTOLLENA\n2. ANSELMA\n3. 12.06.l986 CIUDAD DEMO\n4b. 17.10.2033\n5. 00002774Z',
  );
  assert.equal(visual.nacimiento, '12/06/1986');
  assert.equal(visual.caducidad, undefined, 'el 4b caduca el permiso, no el documento de identidad');
});

// --- L-08 resguardo de extranjería ---------------------------------------------------------------

test('L-08 el resguardo y la resolución de extranjería se reconocen por palabras clave', () => {
  assert.equal(leer(RESGUARDO).tipo, TIPO.EXTRANJERIA);
  assert.equal(
    leer('Resolución de extranjería\nNombre y apellidos: ROSALINDA TORMENIL\nNIE: Y0008603S').tipo,
    TIPO.EXTRANJERIA,
  );
});

test('L-08 el nombre se reparte de izquierda a derecha con las partículas pegadas al apellido', () => {
  const { visual, crudos } = leer(RESGUARDO);
  assert.deepEqual(visual.apellidos, ['DE', 'LA', 'CAÑADILLA', 'MORIQUENDE']);
  assert.deepEqual(visual.nombre, ['ROSALINDA']);
  assert.equal(crudos.apellidos, 'DE LA CAÑADILLA MORIQUENDE', 'la frase se parte en dos líneas y se une');
  const reparto = (frase) =>
    leer(`Resguardo de extranjería\nNombre y apellidos: ${frase}\nNIE: Y0008603S`).visual;
  assert.deepEqual(reparto('IVANDRO OSMUNDO DEL RUNDELAVO VAN DER BRANDELLO').nombre, ['IVANDRO', 'OSMUNDO']);
  assert.deepEqual(reparto('IVANDRO OSMUNDO DEL RUNDELAVO VAN DER BRANDELLO').apellidos, [
    'DEL',
    'RUNDELAVO',
    'VAN',
    'DER',
    'BRANDELLO',
  ]);
  assert.deepEqual(reparto('ROSALINDA TORMENIL'), {
    nombre: ['ROSALINDA'],
    apellidos: ['TORMENIL'],
    dni: 'Y0008603S',
  });
});

test('L-08 con una sola palabra no se reparte: no se rellena nada y se avisa', () => {
  const pagina = leer('Resguardo de extranjería\nNombre y apellidos: ROSALINDA\nNIE: Y0008603S');
  assert.equal(pagina.visual.apellidos, undefined);
  assert.equal(pagina.visual.nombre, undefined);
  assert.equal(pagina.avisos.length, 1);
  const resultado = combinar('Resguardo de extranjería\nNombre y apellidos: ROSALINDA\nNIE: Y0008603S');
  assert.equal(resultado.valores.apellidos, undefined);
  assert.ok(
    avisos(resultado, 'ambar').some((aviso) => /una sola palabra/.test(aviso.texto)),
    'el aviso de la página llega a la pantalla en ámbar',
  );
});

test('L-08 el nombre del resguardo queda siempre «a revisar», aunque otros papeles lo confirmen', () => {
  const resultado = combinar(RESGUARDO, BANCO, SS);
  assert.deepEqual(Object.keys(resultado.notas).sort(), ['apellidos', 'nombre']);
  assert.equal(
    resultado.origenes.apellidos.confirmado,
    true,
    'confirmado, pero el reparto sigue siendo una conjetura',
  );
});

test('L-08 el NIE del resguardo con errores típicos (O por 0)', () => {
  assert.equal(leer(RESGUARDO).visual.dni, 'Y0008603S', 'el ejemplo trae YOO08603S');
  const otro = RESGUARDO.replace('YOO08603S', 'Y0O08603S');
  assert.equal(leer(otro).visual.dni, 'Y0008603S');
});

test('L-08 el permiso manda sobre el resguardo: su reparto del nombre no deja nota', () => {
  const permiso = '1. DEL MONTEFRADO PERDOMERA\n2. DORISELDA\n3. 01.02.1980\n5. Y0008603S';
  const resguardo =
    'Resguardo de extranjería\nNombre y apellidos: DORISELDA DEL MONTEFRADO PERDOMERA\nNIE: Y0008603S';
  const resultado = combinar(resguardo, permiso);
  assert.equal(resultado.valores.apellidos, 'Del Montefrado Perdomera');
  assert.equal(resultado.valores.nombre, 'Doriselda');
  assert.deepEqual(resultado.notas, {});
  assert.equal(resultado.origenes.apellidos.fuentes[0].tipo, TIPO.PERMISO);
});

// --- L-09 certificado de ciudadano de la UE ------------------------------------------------------

test('L-09 el certificado de la UE da la identidad con su NIE y nunca el domicilio', () => {
  const pagina = leer(UE);
  assert.equal(pagina.tipo, TIPO.CERTIFICADO_UE);
  assert.deepEqual(pagina.visual, {
    apellidos: ['MONTEFRADO', 'ALCOVENDA'],
    nombre: ['TEODORINO'],
    dni: 'X0002303A',
    nacionalidad: 'PORTUGUESA',
    nacimiento: '21/04/1983',
  });
  const resultado = combinar(UE);
  assert.equal(resultado.valores.domicilio, undefined);
  assert.match(avisos(resultado, 'info')[0].texto, /domicilio no se lee del certificado de la UE/);
});

test('L-09 el NIE del certificado con una cifra por la letra o ceros leídos como O', () => {
  assert.equal(leer(UE.replace('X0002303A', 'XOOO2303A')).visual.dni, 'X0002303A');
  assert.equal(
    leer(UE.replace('X0002303A', 'X00023034')).visual.dni,
    'X0002303A',
    'la letra final leída como 4',
  );
});

// --- L-10 nómina ---------------------------------------------------------------------------------

test('L-10 la nómina no da ningún dato: solo cita a quién pertenece', () => {
  const pagina = leer(NOMINA);
  assert.equal(pagina.tipo, TIPO.NOMINA);
  assert.deepEqual(pagina.visual, { referencia: '00002774Z' });
  const sola = combinar(NOMINA);
  assert.deepEqual(sola.valores, {}, 'ni el DNI que cita se rellena');
  assert.deepEqual(sola.avisos, []);
});

test('L-10 la nómina confirma la identidad de otro papel (L-13) si lleva el mismo DNI y todo el nombre', () => {
  const resultado = combinar(PERMISO, NOMINA);
  assert.equal(resultado.origenes.apellidos.confirmado, true);
  assert.equal(resultado.origenes.apellidos.confirmadoPor[0].tipo, TIPO.NOMINA);
  assert.equal(resultado.origenes.nacimiento.confirmado, false, 'la nómina no trae la fecha de nacimiento');
  assert.match(resultado.origenes.dni.texto, /confirmado por 2 documentos/);
});

// --- L-11 captura de la app del banco ------------------------------------------------------------

test('L-11 la captura de la app del banco se reconoce sin título y da IBAN, BIC y titular', () => {
  const pagina = leer(BANCO_APP);
  assert.equal(pagina.tipo, TIPO.BANCO_APP);
  assert.equal(pagina.visual.iban, 'ES58 9999 0001 4056 2625 9244');
  assert.equal(pagina.visual.bic, 'DEMOESMMXXX');
  assert.equal(pagina.visual.titular, 'ANSELMA ZAMBRANELO PUERTOLLENA');
});

test('L-11 el IBAN de la captura se corrige con la misma norma de control que el del certificado', () => {
  const mala = BANCO_APP.replace('9244', '9245');
  const pagina = leer(mala);
  assert.equal(pagina.visual.iban, undefined, 'un IBAN cuyo control no cuadra no se rellena');
  assert.ok(pagina.descartados.iban);
  assert.equal(
    leer(BANCO_APP.replace('ES58 9999', 'ES58 9999').replace('0001', 'OOO1')).visual.iban,
    'ES58 9999 0001 4056 2625 9244',
  );
});

// --- L-12 prioridad de identidad -----------------------------------------------------------------

test('L-12 la MRZ con sus controles manda sobre el permiso y el texto, y se avisa de lo que el permiso dice', () => {
  const caso = Object.values(EJEMPLOS['caso-1-limpio']);
  const base = combinar(...caso);
  const permiso = `1. OTRO APELLIDO\n2. ${base.valores.nombre.toUpperCase()}\n3. 12.06.1986\n5. ${base.valores.dni}`;
  const resultado = combinar(...caso, permiso);
  assert.equal(resultado.valores.apellidos, base.valores.apellidos);
  assert.equal(resultado.valores.nacimiento, base.valores.nacimiento);
  assert.match(resultado.notas.nacimiento, /El papel «Permiso de conducción» dice «12\/06\/1986»/);
  assert.match(
    resultado.notas.apellidos,
    /El papel «Permiso de conducción» dice «Otro Apellido»/,
    'sigue aunque otros papeles confirmen',
  );
  assert.equal(resultado.origenes.dni.fuentes[0].via, 'mrz');
});

test('L-12 el permiso manda sobre el resguardo, y los dos sobre el DNI que solo cita el banco', () => {
  const sinPermiso = combinar(BANCO);
  assert.equal(sinPermiso.valores.dni, 'Y0008603S');
  assert.match(sinPermiso.notas.dni, /Solo aparece citado en otro papel/);
  assert.equal(sinPermiso.origenes.dni.fuentes[0].via, 'referencia');
  assert.equal(combinar(BANCO, SS).notas.dni, undefined, 'citado por dos papeles distintos: sin nota');
  const conResguardo = combinar(BANCO, SS, RESGUARDO);
  assert.equal(conResguardo.notas.dni, undefined);
  assert.equal(conResguardo.origenes.dni.fuentes[0].tipo, TIPO.EXTRANJERIA);
});

test('L-12 papeles con DNI distintos son de personas distintas: no se mezcla nada', () => {
  const resultado = combinar(PERMISO, RESGUARDO);
  assert.equal(resultado.mezcla, true);
  assert.deepEqual(resultado.valores, {});
  assert.deepEqual(resultado.origenes, {});
});

// --- L-13 cotejo ---------------------------------------------------------------------------------

test('L-13 piezas del nombre: sin partículas, sin acentos ni confusiones del OCR, y las de 2 letras o más', () => {
  assert.deepEqual(plano(cotejo.piezasDeNombre('De la Cañadilla', 'Moriquende Ana')), [
    'CANADILLA',
    'MORIQUENDE',
    'ANA',
  ]);
  assert.deepEqual(
    plano(cotejo.piezasDeNombre('Li Wu', 'N')),
    ['LI', 'WU'],
    'las cortas cuentan, pero una letra suelta no',
  );
});

test('L-13 un papel confirma solo con el mismo DNI y todas las piezas del nombre', () => {
  const piezas = cotejo.piezasDeNombre('Zambranelo Puertollena', 'Anselma');
  const nomina = (texto) => cotejo.huella(texto, leer(texto));
  assert.equal(cotejo.confirma(nomina(NOMINA), '00002774Z', piezas), true);
  assert.equal(cotejo.confirma(nomina(NOMINA), '00002951F', piezas), false, 'otro DNI');
  assert.equal(
    cotejo.confirma(nomina(NOMINA.replace('PUERTOLLENA, ', '')), '00002774Z', piezas),
    false,
    'falta una pieza',
  );
  assert.equal(
    cotejo.confirma(nomina(NOMINA.replace('PUERTOLLENA', 'PUERT0LLENA')), '00002774Z', piezas),
    true,
    'un error de lectura del OCR no quita la confirmación',
  );
  assert.equal(cotejo.confirma(nomina(NOMINA), '', piezas), false, 'sin DNI no se confirma');
});

test('L-13 un papel no se confirma a sí mismo: con un solo documento no hay confirmación', () => {
  const resultado = combinar(PERMISO);
  for (const dato of ['apellidos', 'nombre', 'dni']) {
    assert.equal(resultado.origenes[dato].confirmado, false, dato);
    assert.deepEqual(resultado.origenes[dato].confirmadoPor, [], dato);
  }
  const anverso = combinar(...Object.values(EJEMPLOS['caso-1-limpio']).slice(1, 3));
  assert.equal(
    anverso.origenes.apellidos.confirmado,
    false,
    'el anverso y el reverso cuentan como un solo documento',
  );
});

test('L-13 la nómina con otro DNI o con otro nombre no confirma, y el otro DNI se avisa', () => {
  const otroDni = combinar(PERMISO, NOMINA.replace('000027747', '00002951F'));
  assert.equal(otroDni.origenes.dni.confirmado, false);
  assert.match(avisos(otroDni, 'ambar')[0].texto, /cita el documento «00002951F», no «00002774Z»/);
  const otroNombre = combinar(
    PERMISO,
    NOMINA.replace('ZAMBRANELO PUERTOLLENA, ANSELMA', 'TORMENIL SAGÚNTEZ, DORISELDA'),
  );
  assert.equal(otroNombre.origenes.apellidos.confirmado, false);
});

test('L-13 dos documentos que dicen lo mismo quitan la duda de uno solo; una duda fija se queda', () => {
  const dudoso =
    'Seguridad Social (MUESTRA)\nResolución de afiliación\nDocumento: Y0008603S\nNúmero de afiliación (NUSS): 20 00008670 05';
  assert.equal(combinar(dudoso).notas.dni.length > 0, true, 'solo citado: nota');
  assert.equal(combinar(dudoso, BANCO).notas.dni, undefined, 'citado por dos papeles: confirmado, sin nota');
  assert.ok(combinar(RESGUARDO, BANCO, SS).notas.apellidos, 'el reparto del resguardo es una nota fija');
});

// --- L-14 titular de la cuenta -------------------------------------------------------------------

test('L-14 el titular de la cuenta que coincide con la persona se apunta sin avisar de nada', () => {
  const resultado = combinar(RESGUARDO, BANCO);
  assert.deepEqual(resultado.origenes.iban.titular, {
    texto: 'ROSALINDA DE LA CAÑADILLA MORIQUENDE',
    coincide: true,
  });
  assert.deepEqual(avisos(resultado, 'ambar'), []);
  const app = combinar(PERMISO, BANCO_APP);
  assert.equal(
    app.origenes.iban.titular.coincide,
    true,
    'el titular de la app va en otro orden: apellidos al final',
  );
});

test('L-14 el titular se encuentra en su cuenta aunque no sea la primera página', () => {
  const resultado = combinar(NOMINA, PERMISO, BANCO_APP);
  assert.equal(resultado.origenes.iban.titular?.coincide, true);
  assert.equal(resultado.origenes.iban.bic, 'DEMOESMMXXX');
});

test('L-14 un titular distinto avisa en ámbar y no impide rellenar el IBAN', () => {
  const otro = BANCO.replace('ROSALINDA DE LA CAÑADILLA\nMORIQUENDE', 'FERMINIO CALISTENA');
  const resultado = combinar(RESGUARDO, otro);
  assert.equal(resultado.origenes.iban.titular.coincide, false);
  assert.equal(resultado.valores.iban, 'ES10 9999 0001 4214 4683 2553');
  assert.match(
    avisos(resultado, 'ambar')[0].texto,
    /El titular de la cuenta \(«FERMINIO CALISTENA»\) no coincide/,
  );
});

test('L-14 sin titular legible o sin persona conocida no se afirma nada', () => {
  assert.equal(cotejo.titularCoincide('', ['MORIQUENDE']), null);
  assert.equal(cotejo.titularCoincide('FERMINIO CALISTENA', []), null);
  const soloBanco = combinar(BANCO).origenes.iban.titular;
  assert.equal(soloBanco.coincide, null, 'si el nombre sale del propio banco, no hay con qué compararlo');
});

// --- L-15 BIC y NUSS -----------------------------------------------------------------------------

test('L-15 el BIC se lee por su patrón en el banco y se ofrece aparte: la ficha no tiene casilla', () => {
  assert.equal(leer(BANCO).visual.bic, 'DEMOESMMXXX');
  const resultado = combinar(RESGUARDO, BANCO);
  assert.equal(resultado.valores.bic, undefined);
  assert.equal(resultado.extras.bic, 'DEMOESMMXXX');
  assert.equal(resultado.origenes.iban.bic, 'DEMOESMMXXX');
  assert.equal(leer(BANCO.replace('DEMOESMMXXX', 'DEM0ESMMXXX')).visual.bic, 'DEMOESMMXXX', 'cero por la O');
  assert.equal(leer(BANCO.replace('BIC: DEMOESMMXXX\n', '')).visual.bic, undefined, 'sin BIC no se inventa');
});

test('L-15 el NUSS se lee con cualquier separador y con letras por cifras', () => {
  const nuss = (texto) => leer(`Resolución de afiliación\n${texto}`).visual.nuss;
  assert.equal(nuss('Número de afiliación (NUSS): 24 00002469 25'), '24 00002469 25');
  for (const escrito of [
    '24/00002469/25',
    '24-00002469-25',
    '24.00002469.25',
    '24 0000 2469 25',
    '240000246925',
    '24 OOOO2469 25',
  ]) {
    assert.equal(nuss(`Número de afiliación: ${escrito}`), '24 00002469 25', escrito);
  }
});

test('L-15 con más de 12 dígitos se toma la ventana de 12 cuyo control cuadra', () => {
  const nuss = (texto) => leer(`Resolución de afiliación\n${texto}`).visual.nuss;
  assert.equal(nuss('NUSS: 2400002469251'), '24 00002469 25', 'un dígito de más al final');
  assert.equal(nuss('NUSS: 1124 00002469 25'), '24 00002469 25', 'dos dígitos de más al principio');
  const dudoso = leer('Resolución de afiliación\nNUSS: 24 00002469 26');
  assert.equal(dudoso.visual.nuss, undefined, 'un control que no cuadra no se rellena');
  assert.equal(dudoso.descartados.nuss, '240000246926');
});

test('L-15 la tarjeta sanitaria no es un NUSS, esté antes o después del número de afiliación', () => {
  const pagina = leer(SS_CON_TARJETA);
  assert.equal(pagina.tipo, TIPO.SEGURIDAD_SOCIAL);
  assert.equal(pagina.visual.nuss, '24 00002469 25');
  const sola = leer(
    'Seguridad Social\nTarjeta sanitaria: 49 00033240 07\nNúmero de afiliación: 24-00002469-25',
  );
  assert.equal(sola.visual.nuss, '24 00002469 25');
  assert.notEqual(
    leer('Tarjeta sanitaria europea\nSeguridad Social\n49 00033240 07').tipo,
    TIPO.SEGURIDAD_SOCIAL,
  );
});

// --- Origen de cada dato y cajas -----------------------------------------------------------------

test('Origen: cada dato dice de qué documento, archivo y página sale y quién más lo confirma', () => {
  const resultado = plano(
    lecturaCombinada.combinar(
      [
        lecturaPaginas.leer(UE, HOY, { archivo: 1, pagina: 1 }),
        lecturaPaginas.leer(EJEMPLOS['caso-8-certificado-ue-pdf']['documentos-p1'], HOY, {
          archivo: 2,
          pagina: 1,
        }),
        lecturaPaginas.leer(SS_CON_TARJETA, HOY, { archivo: 2, pagina: 2 }),
      ],
      HOY,
    ),
  );
  const { apellidos, iban, nuss } = resultado.origenes;
  assert.deepEqual(apellidos.fuentes, [
    {
      tipo: TIPO.CERTIFICADO_UE,
      rotulo: 'Certificado de la UE',
      archivo: 1,
      pagina: 1,
      via: 'texto',
      caja: null,
    },
  ]);
  assert.deepEqual(
    apellidos.confirmadoPor.map(({ tipo, archivo, pagina }) => [tipo, archivo, pagina]),
    [
      [TIPO.BANCO, 2, 1],
      [TIPO.SEGURIDAD_SOCIAL, 2, 2],
    ],
  );
  assert.equal(apellidos.confirmado, true);
  assert.equal(apellidos.texto, 'Certificado de la UE (archivo 1) · confirmado por 3 documentos');
  assert.equal(iban.fuentes[0].archivo, 2);
  assert.equal(nuss.fuentes[0].pagina, 2);
});

test('Origen: si la página trae las palabras con sus cajas, el dato lleva la caja de donde sale', () => {
  const palabras = [];
  PERMISO.split('\n').forEach((linea, fila) => {
    linea
      .split(/\s+/)
      .filter(Boolean)
      .forEach((texto, columna) => {
        palabras.push({
          text: texto,
          bbox: { x0: 100 + columna * 200, y0: 50 + fila * 40, x1: 280 + columna * 200, y1: 80 + fila * 40 },
        });
      });
  });
  const pagina = leer(PERMISO, { archivo: 1, pagina: 1, palabras });
  assert.deepEqual(pagina.cajas.apellidos, { x0: 300, y0: 50, x1: 680, y1: 80 }, 'ZAMBRANELO y PUERTOLLENA');
  assert.deepEqual(pagina.cajas.nombre, { x0: 300, y0: 90, x1: 480, y1: 120 });
  assert.equal(pagina.cajas.dni.y0 > pagina.cajas.nacimiento.y0, true);
  assert.equal(
    leer(PERMISO).cajas && Object.keys(leer(PERMISO).cajas).length,
    0,
    'sin palabras no hay cajas',
  );
  assert.equal(cajas.buscar(palabras, 'ANSELMA').x0, 300);
  assert.equal(cajas.buscar(palabras, 'NADA DE ESTO'), null);
  // También vale el formato { texto, caja } y las confusiones del OCR no impiden encontrar el dato.
  const otras = palabras.map(({ text, bbox }) => ({ texto: text, caja: bbox }));
  assert.deepEqual(cajas.buscar(otras, 'ANSELMA'), cajas.buscar(palabras, 'ANSELMA'));
  assert.deepEqual(cajas.buscar(otras, 'ANSELMA').y1, 120);
});

test('Origen: las cajas llegan al origen combinado cuando el papel las trae', () => {
  const palabras = [{ text: 'ANSELMA', bbox: { x0: 1, y0: 2, x1: 3, y1: 4 } }];
  const resultado = plano(
    lecturaCombinada.combinar([lecturaPaginas.leer(PERMISO, HOY, { archivo: 1, pagina: 1, palabras })], HOY),
  );
  assert.deepEqual(resultado.origenes.nombre.fuentes[0].caja, { x0: 1, y0: 2, x1: 3, y1: 4 });
  assert.equal(resultado.origenes.apellidos.fuentes[0].caja, null, 'sin palabras de esa parte, sin caja');
});

test('Origen: cada tipo de documento tiene un rótulo para enseñarlo en la pantalla', () => {
  for (const tipo of Object.values(TIPO).filter((t) => t !== TIPO.OTRO)) {
    assert.ok(clasificador.ROTULO[tipo], tipo);
  }
});

// --- Los casos de demo nuevos con textos de OCR --------------------------------------------------

test('Los casos de demo 6, 7 y 8 dan lo que dice RESPUESTAS.md y solo dejan en ámbar lo que dice allí', () => {
  const respuestas = leerRespuestas();
  for (const caso of ['caso-6-permiso-nomina', 'caso-7-resguardo', 'caso-8-certificado-ue-pdf']) {
    const { campos, ambar } = respuestas[caso];
    const resultado = combinar(...Object.values(EJEMPLOS[caso]));
    for (const [campo, valor] of Object.entries(campos))
      assert.equal(resultado.valores[campo], valor, `${caso}: ${campo}`);
    assert.deepEqual(Object.keys(resultado.notas).sort(), [...ambar].sort(), `${caso}: en ámbar`);
    assert.equal(resultado.mezcla, false);
  }
  assert.deepEqual(respuestas['caso-7-resguardo'].ambar, ['apellidos', 'nombre']);
});

test('Los casos de demo 6 y 7 se leen igual con una lista en otro orden', () => {
  const caso = Object.values(EJEMPLOS['caso-7-resguardo']);
  const derecho = combinar(...caso);
  const alReves = combinar(...[...caso].reverse());
  assert.deepEqual(alReves.valores, derecho.valores);
  assert.deepEqual(alReves.notas, derecho.notas);
});
