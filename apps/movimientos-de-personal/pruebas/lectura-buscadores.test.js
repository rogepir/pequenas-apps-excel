'use strict';

/**
 * Lo que rodea al clasificador. Buscadores (IBAN de cualquier país, NUSS suelto,
 * DNI con guiones, validez plausible), renglones por geometría, caducidad, orientación, rescates, cotejo con nombre
 * truncado, titular del banco, papeles que se echan en falta y NUSS de una nómina o de una página corta. Textos de OCR
 * de ejemplo inventados, con los errores típicos del OCR.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { cargarApp, fecha, RAIZ } = require('./ayuda');

const contexto = cargarApp();
const archivoRescates = path.join(RAIZ, 'apps/movimientos-de-personal/app/js/nucleo/rescates.js');
vm.runInContext(fs.readFileSync(archivoRescates, 'utf8'), contexto, { filename: archivoRescates });
const { App } = contexto;
const {
  buscadores,
  renglones,
  caducidad,
  orientacion,
  rescates,
  cotejo,
  lecturaPaginas,
  lecturaCombinada,
  textoOcr,
} = App;
const { ESTADO } = App.constantes;
const HOY = fecha('16/03/2026');

const lineasDe = (texto) => textoOcr.preparar(texto);
const palabra = (texto, x0, y0, x1, y1) => ({ texto, caja: { x0, y0, x1, y1 } });
const IBAN_ES = 'ES10 9999 0001 4214 4683 2553';
const NUSS = '24 00002469 25';

// --- buscadores -----------------------------------------------------------------------------------------

test('Buscador de IBAN: el español con erratas de letras por cifras y el de cualquier otro país con su largo', () => {
  const conErratas = buscadores.iban(lineasDe('IBAN ES1O 9999 OOO1 4214 4683 2553'));
  assert.equal(conErratas.valor, IBAN_ES);
  const aleman = buscadores.iban(lineasDe('Cuenta de nómina\nDE89 3704 0044 0532 0130 00\nOtro dato'));
  assert.equal(aleman.valor, 'DE89 3704 0044 0532 0130 00');
  const roto = buscadores.iban(lineasDe('IBAN ES10 9999 0001 4214 4683 2554'));
  assert.equal(roto.valor, '', 'con el control mal no se da por bueno');
  assert.equal(buscadores.LARGO_IBAN.ES, 24);
  assert.equal(buscadores.LARGO_IBAN.DE, 22);
});

test('NUSS suelto: solo si el papel habla de la Seguridad Social y hay uno solo válido', () => {
  const conContexto = lineasDe(`Recibo de salarios\nCotización a la Seguridad Social\nAfiliado\n${NUSS}`);
  assert.equal(buscadores.nussSuelto(conContexto), '240000246925');
  assert.equal(
    buscadores.nussSuelto(lineasDe(`Hoja de pedido\nReferencia ${NUSS}`)),
    '',
    'sin contexto no se toma',
  );
  const dos = lineasDe(`Seguridad Social\n${NUSS}\n49 00033240 07`);
  assert.equal(buscadores.nussSuelto(dos), '', 'con dos candidatos válidos no se elige ninguno');
  assert.equal(
    buscadores.nussSuelto(lineasDe('Seguridad Social\n24 00002469 26')),
    '',
    'con el control mal, nada',
  );
});

test('DNI en el texto: con guiones, puntos o espacios, con su letra, y no dentro de la MRZ', () => {
  assert.equal(buscadores.dniEnTexto(lineasDe('Trabajador\nDNI 0000-2951-F')), '00002951F');
  assert.equal(buscadores.dniEnTexto(lineasDe('Trabajador\nNIF 00.002.951-F')), '00002951F');
  assert.equal(
    buscadores.dniEnTexto(lineasDe('Trabajador\nDNI 00002951G')),
    '',
    'con la letra mal no es un DNI',
  );
  assert.equal(
    buscadores.dniEnTexto(lineasDe('IDESPAAA000111100002951F<<<<<<')),
    '',
    'la MRZ tiene su propia lectura',
  );
  assert.equal(buscadores.documentoValido('X0002681J'), true);
});

test('Validez plausible: a menos de 15 años de hoy y un año después del nacimiento como pronto', () => {
  const nacimiento = fecha('14/03/1991');
  assert.equal(buscadores.validezPlausible(fecha('22/07/2031'), nacimiento, HOY), true);
  assert.equal(
    buscadores.validezPlausible(fecha('22/07/2045'), nacimiento, HOY),
    false,
    'más de 15 años por delante',
  );
  assert.equal(
    buscadores.validezPlausible(fecha('22/07/2005'), nacimiento, HOY),
    false,
    'más de 15 años atrás',
  );
  assert.equal(
    buscadores.validezPlausible(fecha('14/03/1991'), nacimiento, fecha('14/03/2000')),
    false,
    'su propio nacimiento',
  );
  assert.equal(
    buscadores.validezPlausible(fecha('22/07/2031'), null, HOY),
    true,
    'sin nacimiento solo cuenta la ventana',
  );
});

test('Anverso: una validez imposible se descarta y la plausible se queda', () => {
  const base =
    'DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL OSTRAMA\nNOMBRE\nELVIRANA\nSEXO F\n00002951F\nFECHA DE NACIMIENTO\n14 03 1991';
  const buena = lecturaPaginas.leer(`${base}\nVÁLIDO HASTA\n22 07 2031`, HOY);
  assert.equal(buena.visual.caducidad, '22/07/2031');
  const enIngles = lecturaPaginas.leer(`${base}\nVALID UNTIL 22 07 2031`, HOY);
  assert.equal(
    enIngles.visual.caducidad,
    '22/07/2031',
    'el buscador por rótulos rellena lo que la etiqueta no dio',
  );
  const sinEtiqueta = lecturaPaginas.leer(
    'DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL\nNOMBRE\nELVIRANA\n00002951F\nSEX/SEXE: F',
    HOY,
  );
  assert.equal(sinEtiqueta.visual.sexo, 'F', 'el sexo con rótulo doble se lee por su buscador');
  const mala = lecturaPaginas.leer(`${base}\nVÁLIDO HASTA\n22 07 2075`, HOY);
  assert.ok(!mala.visual.caducidad, 'una validez a 49 años no es de un documento');
  assert.ok(mala.descartados.caducidad, 'se guarda lo leído para avisar');
});

test('Buscador de la validez: rótulos de varios idiomas, cifras mal leídas, fecha abajo y solo una candidata', () => {
  const buscar = (texto, nacimiento = '14/03/1991') =>
    App.buscadoresAnverso.validez(lineasDe(texto), nacimiento, HOY);
  assert.equal(buscar('VALIDEZ 22 07 2031'), '22/07/2031');
  assert.equal(buscar('Valid until: 22-07-2031'), '22/07/2031');
  assert.equal(buscar('EXPIRY\n22.07.2031'), '22/07/2031', 'la fecha abre la línea siguiente');
  assert.equal(buscar('VALIDEZ 2O 07 2O31'), '20/07/2031', 'O leída por 0');
  assert.equal(buscar('VALIDEZ OI 0S 2O3I'), '', 'con menos de 4 cifras de verdad es casualidad');
  assert.equal(buscar('VALIDEZ 22 07 2075'), '', 'a más de 15 años de hoy');
  assert.equal(buscar('VALIDEZ 14 03 1991'), '', 'es el nacimiento mal asignado');
  assert.equal(buscar('VALIDEZ 22 07 2031\nCADUCIDAD 22 07 2033'), '', 'dos candidatas distintas: ninguna');
  assert.equal(
    buscar('VALIDEZ 22 07 2031\nCADUCIDAD 22/07/2031'),
    '22/07/2031',
    'la misma fecha dos veces es una',
  );
  assert.equal(
    buscar('VALIDEZ NACIMIENTO\n22 07 2031 14 03 1991'),
    '',
    'varias fechas abajo: no se sabe cuál',
  );
  assert.equal(buscar('VALIDEZ 31 02 2031'), '', 'una fecha que no existe');
  assert.equal(buscar('FECHA DE CADUCIDAD\n22 07 2031'), '22/07/2031', '«fecha de» no es otro campo');
  assert.equal(buscar('VALIDEZ / VALIDITY 22 07 2031'), '22/07/2031', 'dos rótulos seguidos');
});

test('Buscador del sexo: tras SEXO / SEX, pegado o abajo, solo una M o una F y sin ambigüedad', () => {
  const buscar = (texto) => App.buscadoresAnverso.sexo(lineasDe(texto));
  assert.equal(buscar('APELLIDOS\nSEXO F'), 'F');
  assert.equal(buscar('SEX/SEXE: M'), 'M');
  assert.equal(buscar('SEXO NACIONALIDAD\nM ESP'), 'M', 'fila de rótulos sobre fila de valores');
  assert.equal(buscar('SEXO FECHA DE NACIMIENTO\n14 03 1991'), '', 'lo de abajo no es una M o F');
  assert.equal(buscar('SEXO M\nSEXO F'), '', 'dos valores distintos: ambiguo');
  assert.equal(buscar('NOMBRE\nELVIRANA'), '', 'sin rótulo no hay dato');
  assert.equal(buscar('SEXO MUJER'), '', 'solo una M o F sola');
});

test('NUSS en una página corta sin reconocer, y en una nómina', () => {
  const corta = lecturaPaginas.leer(`Tarjeta\nN.º afiliación ${NUSS}`, HOY);
  assert.equal(corta.visual.nuss, NUSS);
  const nomina = lecturaPaginas.leer(
    `Recibo de salarios\nPeriodo de liquidación 01/02/2026 a 28/02/2026\nDevengos\nDeducciones\nSeguridad Social\n${NUSS}`,
    HOY,
  );
  assert.equal(nomina.visual.nuss, NUSS);
});

// --- renglones por geometría ----------------------------------------------------------------------------

test('Renglones: las palabras sueltas y desordenadas se juntan en filas por la posición de su caja', () => {
  const palabras = [
    palabra('NOMBRE', 10, 100, 100, 130),
    palabra('APELLIDOS', 10, 20, 150, 50),
    palabra('ELVIRANA', 160, 102, 300, 132),
    palabra('VALDERRIEL', 160, 21, 320, 51),
  ];
  assert.deepEqual([...renglones.lineasVisuales(palabras)], ['APELLIDOS VALDERRIEL', 'NOMBRE ELVIRANA']);
  assert.deepEqual([...renglones.lineasVisuales([])], []);
  assert.deepEqual({ ...renglones.extension(palabras) }, { ancho: 320, alto: 132 });
});

test('Renglones: la cabecera es el 30 % superior o lo que tiene la letra grande; con pocas cajas no hay', () => {
  const cuerpo = Array.from({ length: 8 }, (_, i) =>
    palabra(`dato${i}`, 10, 300 + i * 80, 200, 330 + i * 80),
  );
  const titulo = palabra('TITULO', 10, 10, 300, 70);
  const abajoGrande = palabra('SELLO', 10, 1000, 300, 1100);
  const cabecera = renglones.cabecera([titulo, ...cuerpo, abajoGrande]);
  assert.ok(cabecera.includes('TITULO'));
  assert.ok(cabecera.includes('SELLO'), 'una letra mucho más alta es título aunque esté abajo');
  assert.ok(!cabecera.includes('dato5'));
  assert.equal(renglones.cabecera([titulo]), null);
});

// --- caducidad --------------------------------------------------------------------------------------------

test('Caducidad: caducado, a punto de caducar (30 días), vigente y fechas que hay que revisar', () => {
  const evaluar = (texto) => caducidad.evaluar(texto, HOY);
  assert.equal(evaluar('01/03/2026').estado, ESTADO.CADUCADO);
  assert.match(evaluar('01/03/2026').mensaje, /caducó el 01\/03\/2026 \(hace 15 días\)/);
  assert.equal(evaluar('16/04/2026').estado, ESTADO.VIGENTE, 'a 31 días aún no es pronto');
  assert.equal(evaluar('15/04/2026').estado, ESTADO.PRONTO);
  assert.equal(evaluar('16/03/2026').estado, ESTADO.PRONTO);
  assert.match(evaluar('16/03/2026').mensaje, /caduca hoy/);
  assert.equal(evaluar('01/01/2030').estado, ESTADO.VIGENTE);
  assert.equal(evaluar('31/12/1999').estado, ESTADO.REVISAR, 'la fecha de los permanentes');
  assert.equal(evaluar('01/01/9999').estado, ESTADO.REVISAR);
  assert.equal(evaluar('01/01/2005').estado, ESTADO.REVISAR, 'anterior a 2006: lectura equivocada');
  assert.equal(evaluar('').estado, ESTADO.VACIO);
  assert.equal(evaluar('basura').estado, ESTADO.VACIO);
});

// --- orientación ------------------------------------------------------------------------------------------

test('Orientación: el texto de lado se prueba de lado, la MRZ arriba del todo, del revés', () => {
  const tumbadas = Array.from({ length: 6 }, (_, i) => palabra(`P${i}`, 10, 10 + i * 100, 40, 90 + i * 100));
  assert.equal(orientacion.textoTumbado(tumbadas), true);
  assert.equal(orientacion.textoTumbado(tumbadas.slice(0, 3)), false, 'con menos de 4 cajas no se decide');
  const derechas = Array.from({ length: 6 }, (_, i) => palabra(`P${i}`, 10, 10 + i * 30, 200, 35 + i * 30));
  assert.equal(orientacion.textoTumbado(derechas), false);
  const mrzArriba = [
    palabra('IDESPAAA000111100002951F<<<<<<', 10, 10, 600, 40),
    palabra('9103144F3107221ESP<<<<<<<<<<<0', 10, 50, 600, 80),
    palabra('Texto', 10, 400, 200, 430),
    palabra('otro', 10, 500, 200, 530),
  ];
  assert.equal(orientacion.mrzBocaAbajo(mrzArriba), true);
  const girosTumbado = orientacion.siguienteGiro([
    { angulo: 0, texto: '', confianza: 0, palabras: tumbadas },
  ]);
  assert.equal(girosTumbado, 270);
  const girosMrz = orientacion.siguienteGiro([{ angulo: 0, texto: '', confianza: 0, palabras: mrzArriba }]);
  assert.equal(girosMrz, 180);
  const sinPistas = [{ angulo: 0, texto: '', confianza: 0, palabras: derechas }];
  assert.equal(orientacion.siguienteGiro(sinPistas), 180);
  assert.equal(
    orientacion.siguienteGiro([
      ...sinPistas,
      { angulo: 180, palabras: derechas },
      { angulo: 90, palabras: derechas },
    ]),
    270,
  );
  assert.equal(
    orientacion.siguienteGiro([
      ...sinPistas,
      ...[180, 90, 270].map((angulo) => ({ angulo, palabras: derechas })),
    ]),
    null,
  );
});

test('Orientación: una lectura bien orientada con indicios de documento gana a otra con más confianza', () => {
  const palabras = Array.from({ length: 6 }, (_, i) => palabra(`P${i}`, 10, 10 + i * 30, 200, 35 + i * 30));
  const documento = 'DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL\nNOMBRE\nELVIRANA\nSEXO F';
  const ruido = { angulo: 0, texto: 'asdf qwer zxcv uiop', confianza: 90, palabras };
  const bueno = { angulo: 180, texto: documento, confianza: 60, palabras };
  assert.equal(orientacion.elegir([ruido, bueno]), bueno);
  assert.equal(orientacion.esSuficiente(bueno), true);
  assert.equal(orientacion.esSuficiente(ruido), false);
});

// --- rescates -----------------------------------------------------------------------------------------------

test('Rescates: la banda de la MRZ se recorta por sus cajas con margen; sin ellas, el 40 % de abajo', () => {
  const palabras = [
    palabra('IDESPAAA000111100002951F<<<<<<', 10, 700, 600, 740),
    palabra('9103144F3107221ESP<<<<<<<<<<<0', 10, 750, 600, 790),
    palabra('Texto', 10, 100, 200, 130),
  ];
  const banda = rescates.bandaDeMrz(1000, 1000, palabras);
  assert.equal(banda.y, 659, 'el alto de una línea es 45 px: margen de 40,5 por arriba');
  assert.equal(banda.y + banda.alto, 831, 'y otros 40,5 por abajo');
  const porDefecto = rescates.bandaDeMrz(1000, 1000, [palabras[2]]);
  assert.deepEqual({ ...porDefecto }, { x: 0, y: 600, ancho: 1000, alto: 400 });
});

test('Rescates: cuatro franjas con un 15 % de solape, y ninguna si la página es muy baja', () => {
  const franjas = rescates.franjasDe(1000, 1000);
  assert.equal(franjas.length, 4);
  assert.equal(franjas[0].y, 0);
  assert.equal(franjas[1].y, 213, 'el comienzo de la segunda, menos el 15 % del alto de una franja');
  assert.equal(franjas[3].y + franjas[3].alto, 1000);
  assert.deepEqual([...rescates.franjasDe(1000, 30)], []);
});

// --- cotejo ----------------------------------------------------------------------------------------------------

test('Cotejo: una pieza del nombre truncada en el otro papel no lo confirma', () => {
  const pagina = { visual: { dni: '00002951F' }, mrz: null };
  const piezas = cotejo.piezasDeNombre('ELVIRANA', 'VALDERRIEL OSTRAMA');
  const entero = cotejo.huella('Titular ELVIRANA VALDERRIEL OSTRAMA\nDNI 00002951F', pagina);
  assert.equal(cotejo.confirma(entero, '00002951F', piezas), true);
  const truncado = cotejo.huella('Titular ELVIRAN VALDERRIEL OSTRAMA\nDNI 00002951F', pagina);
  assert.equal(cotejo.confirma(truncado, '00002951F', piezas), false, 'falta una letra');
  const pegado = cotejo.huella('Titular ELVIRANAS VALDERRIEL OSTRAMA\nDNI 00002951F', pagina);
  assert.equal(cotejo.confirma(pegado, '00002951F', piezas), false, 'una letra de más: otra palabra');
});

// --- banco ------------------------------------------------------------------------------------------------------

test('Titular del banco: «titularidad de … con NIF …» da el nombre y sirve de fuente de menor rango', () => {
  const banco = lecturaPaginas.leer(
    `Certificado de titularidad de cuenta\nCertificamos la titularidad de ELVIRANA VALDERRIEL OSTRAMA, con NIF 00002951F\nIBAN ${IBAN_ES}`,
    HOY,
  );
  assert.equal(banco.visual.titular, 'ELVIRANA VALDERRIEL OSTRAMA');
  assert.equal(banco.visual.iban, IBAN_ES);
});

// --- faltantes --------------------------------------------------------------------------------------------------

test('Faltantes: los papeles que no están y los que están pero no se leen, aparte de los avisos', () => {
  const soloBanco = lecturaCombinada.combinar(
    [lecturaPaginas.leer(`Certificado de titularidad de cuenta\nIBAN ${IBAN_ES}`, HOY)],
    HOY,
  );
  const claves = soloBanco.faltantes.map((f) => f.clave);
  assert.ok(claves.length >= 2, 'sin identidad ni Seguridad Social');
  assert.ok(soloBanco.faltantes.every((f) => f.texto.length > 10));
  const ilegible = lecturaCombinada.combinar(
    [lecturaPaginas.leer('Certificado de titularidad de cuenta\nBanco Demo\nIBAN ES10 9999 0001', HOY)],
    HOY,
  );
  assert.ok(
    ilegible.faltantes.some((f) =>
      /IBAN \(hay un papel del banco, pero no se ha podido leer\)/.test(f.texto),
    ),
  );
  assert.deepEqual(
    [...lecturaCombinada.combinar([lecturaPaginas.leer('texto sin nada', HOY)], HOY).faltantes],
    [],
  );
});
