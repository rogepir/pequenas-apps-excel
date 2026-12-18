'use strict';

/**
 * Qué páginas de un PDF se leen: todas hasta 20, y solo se salta la digital cuyo propio texto demuestra que no
 * aporta nada (un papel sin datos que interesen, o la continuación de una vida laboral o de una nómina).
 * Textos inventados.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { cargarApp, plano, RAIZ } = require('./ayuda');

const contexto = cargarApp();
const archivo = path.join(RAIZ, 'apps/movimientos-de-personal/app/js/nucleo/paginas-pdf.js');
vm.runInContext(fs.readFileSync(archivo, 'utf8'), contexto, { filename: archivo });
const { App } = contexto;
const { paginasPdf, clasificador } = App;
const { TIPO } = clasificador;

const RELLENO =
  'Estimado cliente: le informamos de las condiciones generales del servicio contratado, de la forma de ' +
  'presentar reclamaciones y de los plazos de respuesta que se aplican en cada caso, sin que esta ' +
  'comunicación suponga ninguna obligación adicional para las partes ni modifique lo ya pactado entre ellas.';
const IBAN = 'ES66 0019 0020 9612 3456 7890';
const NUSS = '24 00002469 25';
const CONTINUACION_VIDA_LABORAL =
  `Vida laboral. Seguridad Social. Tesorería General. Situaciones de alta en el sistema de la Seguridad Social ` +
  `durante el periodo consultado, con la fecha de cada alta y de cada baja y los días cotizados en cada una ` +
  `de ellas, ordenados por empresa y por régimen. ${RELLENO}`;

test('PDF: se leen hasta 20 páginas y se avisa de las que quedan fuera', () => {
  assert.equal(paginasPdf.MAX_PAGINAS, 20);
  assert.deepEqual(plano(paginasPdf.plan(20)), { leer: 20, omitidas: 0 });
  assert.deepEqual(plano(paginasPdf.plan(23)), { leer: 20, omitidas: 3 });
  assert.match(paginasPdf.avisoDeOmitidas('lote.pdf', 23, 20), /solo se leen 20 páginas.*20 primeras/);
});

test('PDF: la primera página y la escaneada (sin texto) se leen siempre', () => {
  assert.equal(paginasPdf.sePuedeSaltar(0, RELLENO, ''), false, 'la primera nunca se salta');
  assert.equal(paginasPdf.sePuedeSaltar(3, '', ''), false, 'una página escaneada no trae texto');
  assert.equal(paginasPdf.sePuedeSaltar(3, 'Página 4 de 9', ''), false, 'con tan pocas letras no se juzga');
});

test('PDF: una página digital que su texto demuestra sin datos que interesen se salta', () => {
  assert.equal(clasificador.clasificar(RELLENO).tipo, TIPO.OTRO);
  assert.equal(paginasPdf.sePuedeSaltar(2, RELLENO, TIPO.ANVERSO), true);
});

test('PDF: un IBAN o un NUSS en el texto impide saltarse la página', () => {
  assert.equal(paginasPdf.sePuedeSaltar(2, `${RELLENO}\nIBAN ${IBAN}`, ''), false);
  assert.equal(paginasPdf.sePuedeSaltar(2, `${RELLENO}\nSeguridad Social ${NUSS}`, ''), false);
});

test('PDF: la continuación de una vida laboral o de una nómina se salta solo si sigue a una igual', () => {
  assert.equal(clasificador.clasificar(CONTINUACION_VIDA_LABORAL).tipo, TIPO.SEGURIDAD_SOCIAL);
  assert.equal(paginasPdf.sePuedeSaltar(2, CONTINUACION_VIDA_LABORAL, TIPO.SEGURIDAD_SOCIAL), true);
  assert.equal(
    paginasPdf.sePuedeSaltar(2, CONTINUACION_VIDA_LABORAL, TIPO.BANCO),
    false,
    'si lo anterior era otra cosa, esta página puede traer lo que falta',
  );
  const nomina = `Recibo de salarios. Periodo de liquidación. Devengos y deducciones del mes. ${RELLENO}`;
  assert.equal(clasificador.clasificar(nomina).tipo, TIPO.NOMINA);
  assert.equal(paginasPdf.sePuedeSaltar(1, nomina, TIPO.NOMINA), true);
  assert.equal(paginasPdf.sePuedeSaltar(1, nomina, ''), false);
});
