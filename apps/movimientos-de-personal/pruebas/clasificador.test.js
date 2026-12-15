'use strict';

/**
 * El clasificador por puntos. Cada señal con su peso (la MRZ con controles, un IBAN
 * o un NUSS válidos, títulos en la cabecera, rótulos, forma de la imagen), los vetos, la confianza y la página doble.
 * Textos de OCR de ejemplo inventados, con los errores típicos del OCR (letras por cifras, palabras pegadas).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha } = require('./ayuda');
const { constructores } = require('./ayuda-mrz');

const { App } = cargarApp();
const { clasificador, clasificadorTexto } = App;
const { TIPO, NIVEL } = clasificador;
const { td1, td3, visado } = constructores(App);
const HOY = fecha('16/03/2026');

const clasificar = (texto, opciones = {}) => clasificador.clasificar(texto, { hoy: HOY, ...opciones });
const peso = (resultado, id) => resultado.evidencias.find((e) => e.id === id)?.peso;

const IBAN_ES = 'ES10 9999 0001 4214 4683 2553';
const IBAN_DE = 'DE89 3704 0044 0532 0130 00';
const NUSS = '24 00002469 25';

// --- confianza ---------------------------------------------------------------------------------

test('Clasificador: confianza = mín(1, P1/10) · mín(1, (P1 − P2)/4) y su nivel', () => {
  const reverso = clasificar(td1().join('\n'));
  assert.equal(reverso.tipo, TIPO.REVERSO);
  assert.equal(peso(reverso, 'E01'), 10, 'una MRZ de tarjeta con controles pesa 10');
  assert.equal(reverso.confianza, 1);
  assert.equal(reverso.nivel, NIVEL.ALTA);
  const dudoso = clasificar('Resolución de afiliación\nNUSS: 24 00002469 26');
  assert.equal(
    dudoso.tipo,
    TIPO.SEGURIDAD_SOCIAL,
    'único tipo claro: se mantiene aunque la confianza sea baja',
  );
  assert.equal(dudoso.nivel, NIVEL.MEDIA, 'P1 = 5,5 sin rival: 0,55 está entre los umbrales 0,30 y 0,60');
  assert.equal(dudoso.confianza, 0.55);
  assert.equal(clasificar('Nómina').nivel, NIVEL.BAJA, 'un solo indicio flojo es confianza baja');
  assert.equal(clasificar('Lista de la compra: pan, leche, huevos').tipo, TIPO.OTRO);
});

test('Clasificador: un empate entre dos tipos que no son anverso y reverso deja la página en «otro»', () => {
  const empate = clasificar('Nómina\nDevengos\nCertificado de titularidad\nBanco\nIBAN');
  assert.equal(empate.tipo, TIPO.OTRO);
  assert.equal(empate.nivel, NIVEL.BAJA);
  assert.match(empate.motivo, /empate|insuficientes/);
});

// --- MRZ -------------------------------------------------------------------------------------------

test('Clasificador MRZ: tarjeta 10 (8 si hubo que repararla), pasaporte 10, visado 10 sin que cuente como pasaporte', () => {
  const [a, b, c] = td1();
  assert.equal(peso(clasificar([a, b, c].join('\n')), 'E01'), 10);
  const reparada = clasificar([a.slice(0, 28), b.replace('3107221', '3107221'), c].join('\n'));
  assert.equal(reparada.tipo, TIPO.REVERSO);
  assert.ok(peso(reparada, 'E01') === 10 || peso(reparada, 'E01') === 8);
  const pasaporte = clasificar(td3().join('\n'));
  assert.equal(pasaporte.tipo, TIPO.PASAPORTE);
  assert.equal(peso(pasaporte, 'E02'), 10);
  const delVisado = clasificar(visado().join('\n'));
  assert.equal(delVisado.tipo, TIPO.VISADO);
  assert.ok(delVisado.vetos.includes('V5'), 'el visado también pasa por una línea de pasaporte: se veta');
});

test('Clasificador MRZ: dos líneas que parecen MRZ pero no cuadran pesan 4 y van al tipo que dice su largo', () => {
  const estropear = (linea) => linea.replace(/[0-9]/g, (d) => String((Number(d) + 3) % 10));
  const [p1, p2] = td3();
  const pasaporte = clasificar([p1, estropear(p2)].join('\n'));
  assert.equal(peso(pasaporte, 'E04'), 4);
  assert.equal(pasaporte.mejor, TIPO.PASAPORTE);
  const [t1, t2, t3] = td1();
  const tarjeta = clasificar([estropear(t1), estropear(t2), t3].join('\n'));
  assert.equal(peso(tarjeta, 'E04'), 4);
  assert.equal(tarjeta.mejor, TIPO.REVERSO);
});

// --- banco -----------------------------------------------------------------------------------------

test('Clasificador banco: un IBAN con su control pesa 5, de cualquier país y escrito con cualquier agrupación', () => {
  assert.equal(peso(clasificar(`Titular de la cuenta\n${IBAN_ES}`), 'E30'), 5);
  assert.equal(peso(clasificar(`IBAN ${IBAN_DE}`), 'E30'), 5, 'un IBAN alemán');
  assert.equal(peso(clasificar(`IBAN ${IBAN_ES.replace(/ /g, '')}`), 'E30'), 5, 'sin espacios');
  const sinControl = clasificar('IBAN ES10 9999 0001 4214 4683 2554');
  assert.equal(peso(sinControl, 'E30'), undefined, 'con el control mal no es un IBAN');
  assert.equal(peso(sinControl, 'E31'), 2, 'pero sí tiene su forma');
});

test('Clasificador banco: el título de certificado pesa más en la cabecera y la captura de la app se distingue', () => {
  const certificado = clasificar(
    `Certificado de titularidad de cuenta\nBanco Demo\n${IBAN_ES}\nBIC: DEMOESMMXXX`,
  );
  assert.equal(certificado.tipo, TIPO.BANCO);
  assert.equal(peso(certificado, 'E33'), 4, 'arriba del todo');
  const cuerpo = clasificar(
    `Banco Demo\nIBAN\n${IBAN_ES}\nOtras líneas de la hoja\nMás texto\nOtro texto\nY otro más\nCertificado de titularidad de cuenta`,
  );
  assert.equal(peso(cuerpo, 'E33'), 2.667, 'en el cuerpo pesa un tercio menos');
  const app = clasificar(`Banco Demo : App\nMis cuentas\nCuenta corriente\nSaldo disponible\n${IBAN_ES}`);
  assert.equal(app.tipo, TIPO.BANCO_APP);
});

// --- vetos ---------------------------------------------------------------------------------------

test('Clasificador vetos: el IBAN de una nómina o de un volante de empadronamiento no hacen un certificado', () => {
  const nomina = clasificar(
    `Recibo de salarios\nPeriodo de liquidación 01/02/2026 a 28/02/2026\nDevengos\nDeducciones\nTransferencia a ${IBAN_ES}`,
  );
  assert.equal(nomina.tipo, TIPO.NOMINA);
  assert.ok(nomina.vetos.includes('V1'));
  const padron = clasificar(`Volante de empadronamiento\nPadrón municipal\nCuenta ${IBAN_ES}`);
  assert.equal(padron.tipo, TIPO.EMPADRONAMIENTO);
  assert.ok(padron.vetos.includes('V2'));
});

test('Clasificador vetos: una MRZ validada de identidad no se descarta aunque hable de solvencia', () => {
  const texto = `Solvencia económica\nAntecedentes penales\n${td1().join('\n')}`;
  const resultado = clasificar(texto);
  assert.ok(resultado.vetos.includes('V4'));
  assert.equal(resultado.tipo, TIPO.REVERSO);
});

test('Clasificador vetos: un SMS con un código de la Seguridad Social no es un papel de la Seguridad Social', () => {
  const sms = clasificar('Seguridad Social: tu código de acceso es 482910.\nNo lo compartas con nadie.');
  assert.equal(peso(sms, 'E81'), 4);
  assert.ok(sms.vetos.includes('V6'));
  assert.notEqual(sms.mejor, TIPO.SEGURIDAD_SOCIAL);
  const largo = clasificar('Resolución de afiliación\nTu código de expediente es 482910.\nSeguridad Social');
  assert.equal(peso(largo, 'E81'), undefined, 'si habla de afiliación no es un SMS');
});

// --- Seguridad Social ---------------------------------------------------------------------------

test('Clasificador Seguridad Social: un NUSS con sus controles pesa 8 con etiqueta y 4 suelto', () => {
  const etiquetado = clasificar(`Seguridad Social\nNúmero de afiliación (NUSS): ${NUSS}`);
  assert.equal(peso(etiquetado, 'E41'), 8);
  const suelto = clasificar(`Hoja de datos\nReferencia ${NUSS}\nOtras líneas`);
  assert.equal(peso(suelto, 'E42'), 4);
  assert.equal(suelto.mejor, TIPO.SEGURIDAD_SOCIAL);
  assert.equal(
    peso(clasificar('Afiliación\nNUSS 24 00002469 26'), 'E41'),
    undefined,
    'con el control mal, nada',
  );
});

test('Clasificador Seguridad Social: la tarjeta sanitaria sola no es un papel de afiliación', () => {
  const tarjeta = clasificar('Tarjeta sanitaria europea\nSeguridad Social\n49 00033240 07');
  assert.ok(tarjeta.vetos.includes('V8'));
  assert.notEqual(tarjeta.tipo, TIPO.SEGURIDAD_SOCIAL);
  const conAfiliacion = clasificar(`Tarjeta sanitaria\nSeguridad Social\nNúmero de afiliación: ${NUSS}`);
  assert.equal(conAfiliacion.tipo, TIPO.SEGURIDAD_SOCIAL);
});

// --- permiso ---------------------------------------------------------------------------------------

test('Clasificador permiso: el título cuenta en una línea corta y no dentro de una frase larga', () => {
  const tarjeta = clasificar('PERMISO DE CONDUCCIÓN\nREINO DE ESPAÑA\n1. ZAMBRANELO\n2. ANSELMA');
  assert.equal(peso(tarjeta, 'E20'), 5, 'en la cabecera');
  const frase = clasificar(
    'El trabajador aportará copia del permiso de conducción en vigor junto con el resto de la documentación solicitada',
  );
  assert.equal(peso(frase, 'E20'), 1, 'una frase que lo menciona apenas suma');
});

test('Clasificador permiso: los campos 4a, 4b y 4c con fechas y otros cuatro marcadores pesan 6, y el reverso por su leyenda', () => {
  const anverso = clasificar(
    '1. ZAMBRANELO PUERTOLLENA\n2. ANSELMA\n3. 12.06.1986\n4a. 17.10.2018\n4b. 17.10.2033\n5. 00002774Z',
  );
  assert.equal(anverso.tipo, TIPO.PERMISO);
  assert.equal(peso(anverso, 'E21'), 6);
  assert.equal(peso(anverso, 'E22'), 2, 'el campo 5 es un DNI con su letra');
  const reverso = clasificar(
    'Fecha de expedición\nFecha de expiración\nExpedido por\n9. AM A1 B1 BE C1\n10. 12\n11. 14\n12. 16',
  );
  assert.equal(peso(reverso, 'E25'), 4);
  assert.equal(peso(reverso, 'E26'), 2, 'cinco categorías');
  assert.equal(peso(reverso, 'E27'), 1, 'columnas 9 a 12');
  assert.equal(reverso.tipo, TIPO.PERMISO);
  const lista = clasificar('1. Primero\n2. Segundo\n3. Tercero\n4. Cuarto');
  assert.equal(lista.tipo, TIPO.OTRO, 'una lista numerada de frases no es un permiso');
});

// --- empadronamiento, no útil, extranjería ---------------------------------------------------------

test('Clasificador: empadronamiento, papeles que no hacen falta y resguardos de extranjería', () => {
  assert.equal(
    clasificar('Volante de empadronamiento\nPadrón municipal de habitantes').tipo,
    TIPO.EMPADRONAMIENTO,
  );
  const solicitud = clasificar(
    'Solicitud de trámite\nEXPONE que necesita un certificado\nSOLICITA: que se le conceda',
  );
  assert.equal(solicitud.tipo, TIPO.DESCARTABLE);
  assert.ok(peso(solicitud, 'E80') >= 5, 'cabecera 5 o tres pistas distintas');
  const resguardo = clasificar(
    'Oficina de Extranjería\nResguardo de extranjería\nSolicitante: ROSALINDA\nNIE: Y0008603S\nExpediente 0000',
  );
  assert.equal(resguardo.tipo, TIPO.EXTRANJERIA);
  assert.equal(peso(resguardo, 'E70'), 3);
  assert.equal(peso(resguardo, 'E70b'), 3, 'solicitante o NIE con etiqueta');
  assert.equal(peso(resguardo, 'E70c'), 2, 'NIE con su letra bien');
});

test('Clasificador nómina: dos pistas ya son una nómina y cada una más suma un punto', () => {
  assert.equal(peso(clasificar('Periodo de liquidación\nDevengos'), 'E50'), 5);
  assert.equal(
    peso(clasificar('Periodo de liquidación\nDevengos\nDeducciones\nLíquido a percibir'), 'E50'),
    7,
  );
  assert.equal(peso(clasificar('Antigüedad'), 'E50'), 1, 'una sola pista no es nada');
});

// --- DNI y rótulos --------------------------------------------------------------------------------------

test('Clasificador DNI: rótulos hasta 4, título 3 (4,5 arriba), letra válida 2 y el reverso por su domicilio', () => {
  const anverso = clasificar(
    'DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL OSTRAMA\nNOMBRE\nELVIRANA\nSEXO F\n00002951F',
  );
  assert.equal(anverso.tipo, TIPO.ANVERSO);
  assert.equal(peso(anverso, 'E05'), 2, 'apellidos, nombre y sexo: 1 + 0,5 + 0,5');
  assert.equal(peso(anverso, 'E07'), 4.5, 'título en la cabecera');
  assert.equal(peso(anverso, 'E08'), 2);
  const reverso = clasificar('DOMICILIO\nCalle de la Prueba 12\nPOBLACIÓN\nVillademo\nPROVINCIA\nMadrid');
  assert.equal(reverso.tipo, TIPO.REVERSO);
  const largo = clasificar(`Solicitud con muchos datos\n${'línea de relleno\n'.repeat(40)}DNI 00002951F`);
  assert.equal(peso(largo, 'E08'), undefined, 'en una página larga un DNI escrito no hace un documento');
});

test('Clasificador página doble: anverso y reverso a la vez, cada lado con sus propias pruebas', () => {
  const [a, b, c] = td1();
  const doble = clasificar(
    `DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL\nNOMBRE\nELVIRANA\nSEXO F\nNACIONALIDAD ESP\n00002951F\nDOMICILIO\nCalle de la Prueba 12\nPOBLACIÓN\nVillademo\nPROVINCIA\nMadrid\nHIJO/A DE\nAna\n${[a, b, c].join('\n')}`,
  );
  assert.equal(doble.doble, true);
  assert.match(doble.motivo, /página doble/);
  const lectura = App.lecturaPaginas.leer(
    `DOCUMENTO NACIONAL DE IDENTIDAD\nAPELLIDOS\nVALDERRIEL OSTRAMA\nNOMBRE\nELVIRANA\nSEXO F\nNACIONALIDAD ESP\n00002951F\nDOMICILIO\nCalle de la Prueba 12\nPOBLACIÓN\nVillademo\nPROVINCIA\nMadrid\nHIJO/A DE\nAna\n${[a, b, c].join('\n')}`,
    HOY,
  );
  assert.equal(lectura.clasificacion.doble, true);
  assert.deepEqual([...lectura.visual.apellidos], ['VALDERRIEL', 'OSTRAMA']);
  assert.ok(lectura.visual.domicilio, 'se leen los dos lados');
});

// --- geometría y cabecera ----------------------------------------------------------------------------

const palabra = (texto, x0, y0, x1, y1) => ({ texto, caja: { x0, y0, x1, y1 } });

test('Clasificador geometría: el aspecto de tarjeta suma 1 y la captura vertical de un banco se reconoce', () => {
  const texto = 'APELLIDOS\nVALDERRIEL\nNOMBRE\nELVIRANA\nSEXO F';
  const tarjeta = clasificar(texto, { ancho: 1600, alto: 1000 });
  assert.equal(tarjeta.geometriaUsada, true);
  assert.equal(peso(tarjeta, 'E09'), 1);
  const folio = clasificar(texto, { ancho: 1000, alto: 1400 });
  assert.equal(peso(folio, 'E09'), undefined, 'un folio no es una tarjeta');
  const sinMedida = clasificar(texto);
  assert.equal(sinMedida.geometriaUsada, false, 'sin tamaño no se puntúa la geometría');
  const captura = clasificar('Saldo\nMovimientos\nBanco', { ancho: 900, alto: 1800 });
  assert.equal(peso(captura, 'E34'), 1);
  const noCuadra = clasificar(texto, { ancho: 100, alto: 60, palabras: [palabra('A', 0, 0, 900, 50)] });
  assert.equal(noCuadra.geometriaUsada, false, 'unas cajas que se salen de la imagen no son de fiar');
});

test('Clasificador cabecera: se toma por la posición de las cajas, no por el orden de las líneas', () => {
  const palabras = [
    palabra('PERMISO', 100, 20, 300, 60),
    palabra('DE', 310, 20, 350, 60),
    palabra('CONDUCCION', 360, 20, 600, 60),
    ...['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'].map((t, i) =>
      palabra(t, 100, 200 + i * 100, 300, 240 + i * 100),
    ),
  ];
  // El texto llega con el título al final (el motor lo dio fuera de orden): por las cajas, sigue siendo cabecera.
  const texto = 'uno\ndos\ntres\ncuatro\ncinco\nseis\nsiete\nPERMISO DE CONDUCCION';
  assert.equal(peso(clasificar(texto, { palabras }), 'E20'), 5);
  assert.equal(peso(clasificar(texto), 'E20'), 3.333, 'sin cajas es el cuerpo');
});

// --- familias de palabras -----------------------------------------------------------------------------

test('Familias: prefijo con «*», palabra entera con «!», frases largas en texto plano y tolerancia a erratas', () => {
  const casa = (terminos, texto) =>
    clasificadorTexto.familia(...terminos).hay(clasificadorTexto.normal(texto));
  assert.equal(casa(['afiliaci*'], 'Resolución de afiliación'), true);
  assert.equal(casa(['afiliaci*'], 'desafiliación'), false, 'el prefijo es de palabra');
  assert.equal(casa(['solicita!'], 'el solicitante pide'), false);
  assert.equal(casa(['solicita!'], 'Solicita: que se le conceda'), true);
  assert.equal(casa(['documento nacional'], 'DOCUMENTONACIONAL DE IDENTIDAD'), true, 'palabras pegadas');
  assert.equal(casa(['ing'], 'trabajando en una empresa'), false, 'una palabra corta no casa dentro de otra');
  assert.equal(casa(['afiliacion'], 'afi1iacion'), true, 'erratas del OCR');
  const grado = clasificadorTexto
    .familia('apellidos', 'nombre', 'sexo')
    .grado(clasificadorTexto.normal('Apellidos Nombre Sexo'));
  assert.equal(grado, 2, '1 el primero y 0,5 por cada otro');
});
