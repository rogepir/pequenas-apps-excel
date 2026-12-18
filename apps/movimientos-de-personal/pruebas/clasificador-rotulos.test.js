'use strict';

/**
 * El clasificador mira los rótulos que delatan el papel aunque el resto esté mal leído: el volante del padrón en
 * catalán y el papel del banco que dice «extracto de cuenta» o «titularidad de cuenta» sin IBAN legible.
 * Textos de OCR inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha } = require('./ayuda');

const { App } = cargarApp();
const { clasificador, clasificadorRotulos } = App;
const { TIPO } = clasificador;
const HOY = fecha('16/03/2026');
const clasificar = (texto) => clasificador.clasificar(texto, { hoy: HOY });

test('Rótulos: el padrón en catalán se reconoce con o sin acento y con la letra rota', () => {
  assert.ok(clasificadorRotulos.esPadron('Ajuntament de Vilademo\nPadró Municipal d’Habitants'));
  assert.ok(clasificadorRotulos.esPadron('PADRON MUNICIPAL'));
  assert.ok(clasificadorRotulos.esPadron('Padr� Municipal'));
  assert.ok(clasificadorRotulos.esPadron("Dades de l'habitatge\nDades de l'habitant"));
  assert.equal(clasificadorRotulos.esPadron("Dades de l'habitatge"), false, 'una sola cabecera no basta');
  assert.equal(clasificadorRotulos.esPadron('Municipal de deportes\nPadre Ejemplo'), false);
});

test('Rótulos: «extracto de cuenta» y «titularidad de cuenta» son del banco, en las dos lenguas', () => {
  for (const titulo of [
    'Extracto de cuenta',
    'EXTRACTO DE CUENTA',
    'Extracte de compte',
    'Certificado de titularidad de cuenta',
    'Certificat de titularitat de compte',
    'Certificado bancario',
  ]) {
    assert.ok(clasificadorRotulos.esDelBanco(titulo), titulo);
  }
  assert.equal(clasificadorRotulos.esDelBanco('Extracto de la cuota'), false);
});

test('Clasificador: el volante del padrón en catalán es un empadronamiento, no un anverso ni «otro»', () => {
  const volante = clasificar(
    "Ajuntament de Vilademo\nPadró Municipal d'Habitants\nDocument d'identitat: 00002951F\nNom i cognoms",
  );
  assert.equal(volante.tipo, TIPO.EMPADRONAMIENTO);
  assert.ok(volante.evidencias.some((e) => e.id === 'E61'));
});

test('Clasificador: un extracto o una titularidad de cuenta es del banco aunque el IBAN no se lea', () => {
  const extracto = clasificar('Extracto de cuenta\nIBAN ES10 9999 00?1 42\nTitular: Persona Demo');
  assert.equal(extracto.tipo, TIPO.BANCO);
  assert.ok(extracto.evidencias.some((e) => e.id === 'E35'));
  const titularidad = clasificar('Certificat de titularitat de compte\nNom: Persona Demo');
  assert.equal(titularidad.tipo, TIPO.BANCO);
});

test('Clasificador: el título de banco no vale en un volante del padrón ni en una nómina', () => {
  const padron = clasificar('Padró Municipal\nExtracto de cuenta\nIBAN ES10 9999 0001 4214 4683 2553');
  assert.equal(padron.tipo, TIPO.EMPADRONAMIENTO);
  const nomina = clasificar('Recibo de salarios\nDevengos\nDeducciones\nExtracto de cuenta');
  assert.equal(nomina.tipo, TIPO.NOMINA);
});
