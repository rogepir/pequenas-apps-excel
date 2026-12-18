'use strict';

/**
 * El IBAN y el NUSS solo salen en verde si no hay nada que los desmienta: país que no es el final de otra
 * palabra, IBAN extranjero en un renglón y a revisar, dos cuentas distintas a revisar, «ES» leído «E5» a revisar,
 * NUSS sin fechas pegadas y de exactamente 12 cifras. Textos de OCR inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');

const { App } = cargarApp();
const { buscadores, textoOcr, lecturaPaginas, lecturaCombinada } = App;
const HOY = fecha('16/03/2026');

const IBAN_ES = 'ES66 0019 0020 9612 3456 7890';
const OTRO_IBAN_ES = 'ES91 2100 0418 4502 0005 1332';
const IBAN_DE = 'DE89 3704 0044 0532 0130 00';
const IBAN_AD = 'AD12 0001 2030 2003 5910 0100';
const NUSS = '24 00002469 25';
const lineasDe = (texto) => textoOcr.preparar(texto);

test('IBAN: un español limpio queda sin duda', () => {
  const hallado = buscadores.iban(lineasDe(`Cuenta\n${IBAN_ES}`));
  assert.equal(hallado.valor, IBAN_ES);
  assert.equal(hallado.dudoso, '');
});

test('IBAN: el código de país que es el final de otra palabra no hace un IBAN', () => {
  // «ENTIDAD» + «12 0001 2030 2003 5910 0100» cuadra el control de Andorra, pero «AD» cierra la palabra.
  const falso = buscadores.iban(lineasDe('Entidad 12 0001 2030 2003 5910 0100'));
  assert.equal(falso.valor, '');
  assert.equal(buscadores.iban(lineasDe(`IBAN ${IBAN_AD}`)).valor, IBAN_AD, 'tras la palabra IBAN sí vale');
});

test('IBAN: uno de otro país va en un renglón y siempre a revisar', () => {
  const hallado = buscadores.iban(lineasDe(`Cuenta de nómina\n${IBAN_DE}`));
  assert.equal(hallado.valor, IBAN_DE);
  assert.ok(hallado.dudoso);
  const partido = buscadores.iban(lineasDe('DE89 3704 0044\n0532 0130 00'));
  assert.equal(partido.valor, '', 'un IBAN extranjero partido en dos renglones no se monta');
});

test('IBAN: dos cuentas distintas en el mismo papel quedan a revisar; la misma repetida, no', () => {
  const dos = buscadores.iban(lineasDe(`Titular ${IBAN_ES}\nTransferencia ${OTRO_IBAN_ES}`));
  assert.equal(dos.valor, IBAN_ES);
  assert.ok(dos.dudoso);
  const repetida = buscadores.iban(lineasDe(`${IBAN_ES}\nIBAN ${IBAN_ES}`));
  assert.equal(repetida.dudoso, '');
  const conExtranjero = buscadores.iban(lineasDe(`${IBAN_ES}\n${IBAN_DE}`));
  assert.equal(conExtranjero.valor, IBAN_ES, 'el español primero');
  assert.ok(conExtranjero.dudoso);
});

test('IBAN: «E5» por «ES» solo se acepta si cuadra el control, es la única cuenta y siempre es ámbar', () => {
  const conCinco = buscadores.iban(lineasDe(`IBAN ${IBAN_ES.replace('ES', 'E5')}`));
  assert.equal(conCinco.valor, IBAN_ES);
  assert.ok(conCinco.dudoso);
  assert.equal(
    buscadores.iban(lineasDe(`IBAN ${IBAN_ES.replace('ES', 'E5').replace('90', '91')}`)).valor,
    '',
  );
  const conOtra = buscadores.iban(lineasDe(`${IBAN_ES.replace('ES', 'E5')}\n${OTRO_IBAN_ES}`));
  assert.equal(conOtra.valor, OTRO_IBAN_ES, 'con una cuenta buena en el papel no se usa la reparada');
});

test('IBAN en la página del banco: lo dudoso lleva su nota para quedar en ámbar', () => {
  const sano = lecturaPaginas.leer(`Certificado de titularidad de cuenta\nBanco Demo\nIBAN ${IBAN_ES}`, HOY);
  assert.equal(sano.visual.iban, IBAN_ES);
  assert.equal(sano.notas.iban, undefined);
  const extranjero = lecturaPaginas.leer(
    `Certificado de titularidad de cuenta\nBanco Demo\nIBAN ${IBAN_DE}`,
    HOY,
  );
  assert.equal(extranjero.visual.iban, IBAN_DE);
  assert.ok(extranjero.notas.iban);
});

test('IBAN: dos papeles del banco con cuentas distintas dejan el IBAN con nota en la lectura combinada', () => {
  const banco = (iban, archivo) =>
    lecturaPaginas.leer(`Certificado de titularidad de cuenta\nBanco Demo\nIBAN ${iban}`, HOY, {
      archivo,
      pagina: 1,
    });
  const unico = plano(lecturaCombinada.combinar([banco(IBAN_ES, 1)], HOY));
  assert.equal(unico.notas.iban, undefined);
  const dos = plano(lecturaCombinada.combinar([banco(IBAN_ES, 1), banco(OTRO_IBAN_ES, 2)], HOY));
  assert.equal(dos.valores.iban, IBAN_ES);
  assert.ok(dos.notas.iban);
});

test('NUSS: una fecha pegada al número no entra en las ventanas de 12 cifras', () => {
  // Con la fecha, «09/05/1969 24 00002469 25» daría ventanas de 12 cifras que mezclan fecha y número.
  const hallado = buscadores.nussEtiquetado(
    lineasDe(`Nº afiliación a la Seguridad Social\n09/05/1969 ${NUSS}`),
  );
  assert.equal(hallado.valor, NUSS);
  assert.equal(hallado.dudoso, '');
});

test('NUSS: solo una racha de exactamente 12 cifras queda sin duda', () => {
  const exacto = buscadores.nussEtiquetado(lineasDe(`Afiliación a la Seguridad Social ${NUSS}`));
  assert.equal(exacto.dudoso, '');
  const largo = buscadores.nussEtiquetado(lineasDe(`Afiliación a la Seguridad Social 7${NUSS}`));
  assert.equal(largo.valor, NUSS, 'la ventana que cuadra se propone');
  assert.ok(largo.dudoso, 'pero con cifras de más va a revisar');
});

test('NUSS: otro número válido distinto, o una provincia que no existe, lo dejan a revisar', () => {
  const dos = buscadores.nussEtiquetado(
    lineasDe(`Seguridad Social del titular ${NUSS}\nSeguridad Social del cónyuge 28 00001234 64`),
  );
  assert.equal(dos.valor, NUSS);
  assert.ok(dos.dudoso);
  const exterior = buscadores.nussEtiquetado(lineasDe('Seguridad Social 66 00001234 42'));
  assert.equal(exterior.valor, '66 00001234 42');
  assert.ok(exterior.dudoso, 'la provincia 66 vale como dato, no como número seguro');
});

test('NUSS en la página de la Seguridad Social: lo dudoso lleva su nota', () => {
  const limpio = lecturaPaginas.leer(`Seguridad Social\nNúmero de afiliación ${NUSS}`, HOY);
  assert.equal(limpio.visual.nuss, NUSS);
  assert.equal(limpio.notas.nuss, undefined);
  const dudoso = lecturaPaginas.leer(`Seguridad Social\nNúmero de afiliación 7${NUSS}`, HOY);
  assert.equal(dudoso.visual.nuss, NUSS);
  assert.ok(dudoso.notas.nuss);
});
