'use strict';
/* global document, window */

/**
 * Rehace captura.png (la del README): la lectura de documentos con los papeles torcidos del caso de demo y el
 * formulario de alta ya rellenado, con las marcas «leído del documento». Reloj simulado a 16/03/2026, igual que
 * las pruebas, para que ningún documento de demo salga caducado. Tarda lo que la lectura (unos segundos).
 *
 *   node apps/movimientos-de-personal/pruebas/hacer-captura.js
 */
const path = require('node:path');
const { RAIZ } = require('./ayuda');
const { abrirNavegador } = require('../../../comun/pruebas/navegador');

const APP = path.join(RAIZ, 'apps/movimientos-de-personal');
const SALIDA = path.join(APP, 'captura.png');
const CASO = 'caso-7-resguardo';
const ANCHO = 1300;
const ALTO_VENTANA = 900;
const ESPERA_LECTURA_MS = 240_000;
const MARGEN_ARRIBA = 8;
const MARGEN_ABAJO = 8;

/** Desde el título de la pantalla de Alta hasta el final del bloque «Datos del trabajador». */
const zonaDeLaCaptura = (pagina) =>
  pagina.evaluate(
    ([arriba, abajo]) => {
      const titulo = document.querySelector('#vista-alta h2').getBoundingClientRect();
      const datos = document.querySelector('#alta-apellidos').closest('fieldset').getBoundingClientRect();
      const y = titulo.top + window.scrollY - arriba;
      return { x: 0, y, width: window.innerWidth, height: datos.bottom + window.scrollY + abajo - y };
    },
    [MARGEN_ARRIBA, MARGEN_ABAJO],
  );

async function main() {
  const navegador = await abrirNavegador();
  try {
    const contexto = await navegador.newContext({ viewport: { width: ANCHO, height: ALTO_VENTANA } });
    const pagina = await contexto.newPage();
    await pagina.clock.install({ time: new Date('2026-03-16T10:00:00') });
    await pagina.goto('file://' + path.join(APP, 'app/index.html'));
    await pagina.selectOption('#lectura-caso', CASO);
    await pagina.click('#lectura-demo');
    await pagina.waitForFunction(
      () => {
        const filas = [...document.querySelectorAll('#lectura-paginas > li')];
        return filas.length > 0 && filas.every((fila) => fila.dataset.estado === 'listo');
      },
      null,
      { timeout: ESPERA_LECTURA_MS },
    );
    await pagina.screenshot({ path: SALIDA, fullPage: true, clip: await zonaDeLaCaptura(pagina) });
    console.log(`Escrito ${SALIDA}`);
  } finally {
    await navegador.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
