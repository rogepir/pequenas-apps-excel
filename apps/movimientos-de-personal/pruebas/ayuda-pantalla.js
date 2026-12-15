'use strict';
/* global document */

/**
 * Piezas comunes de las pruebas de pantalla de la lectura de documentos (pantalla-documentos.prueba.js y
 * pantalla-pdf.prueba.js): una página de Chrome con el reloj simulado (16/03/2026) y vigilada (consola,
 * excepciones y red), y esperar a que termine la lectura.
 */
const path = require('node:path');
const { RAIZ } = require('./ayuda');

const PAGINA = 'file://' + path.join(RAIZ, 'apps/movimientos-de-personal/app/index.html');
const HOY = new Date('2026-03-16T10:00:00');
const ESPERA_LECTURA_MS = 240_000;

/**
 * Las páginas de la prueba se abren con `nuevaPagina`; todo lo raro que pase (un error o aviso de consola, una
 * excepción o una petición que no sea file:/data:/blob: ni del servidor local) se apunta en `problemas`.
 */
function vigilancia() {
  const problemas = [];

  async function nuevaPagina(navegador, etiqueta, { direccion = PAGINA, origen = null, antes } = {}) {
    const contexto = await navegador.newContext({ acceptDownloads: true });
    const pagina = await contexto.newPage();
    pagina.on('console', (mensaje) => {
      if (['error', 'warning'].includes(mensaje.type()))
        problemas.push(`[${etiqueta}] ${mensaje.type()}: ${mensaje.text()}`);
    });
    pagina.on('pageerror', (error) => problemas.push(`[${etiqueta}] excepción: ${error.message}`));
    pagina.on('request', (peticion) => {
      const url = peticion.url();
      if (!/^(file|data|blob):/.test(url) && !(origen && url.startsWith(origen)))
        problemas.push(`[${etiqueta}] petición a la red: ${url}`);
    });
    await pagina.clock.install({ time: HOY });
    // Con un servidor local el navegador pide el icono de la pestaña; la app no lo tiene y no hace falta.
    await pagina.route('**/favicon.ico', (ruta) => ruta.fulfill({ status: 204 }));
    if (antes) await antes(pagina);
    await pagina.goto(direccion);
    return pagina;
  }

  return { problemas, nuevaPagina };
}

/** Espera a que haya `cuantas` filas en la lista de fotos y ninguna siga leyéndose. */
async function esperarLectura(pagina, cuantas) {
  await pagina.waitForFunction(
    (n) => {
      const filas = [...document.querySelectorAll('#lectura-paginas > li')];
      return filas.length === n && filas.every((fila) => fila.dataset.estado !== 'leyendo');
    },
    cuantas,
    { timeout: ESPERA_LECTURA_MS },
  );
}

const valorDe = (pagina, clave) => pagina.locator(`#alta-${clave}`).inputValue();

module.exports = { PAGINA, vigilancia, esperarLectura, valorDe, ESPERA_LECTURA_MS };
