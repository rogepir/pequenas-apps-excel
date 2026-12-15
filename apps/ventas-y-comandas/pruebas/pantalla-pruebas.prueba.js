/**
 * Ejecuta pruebas/pruebas.html en un Chrome real (file://) y falla si alguna prueba falla
 * o si la consola da algún error.
 *
 * Uso: NODE_PATH=/ruta/a/node_modules node apps/ventas-y-comandas/pruebas/pantalla-pruebas.prueba.js
 * (necesita playwright-core; Chrome en /usr/bin/google-chrome o en la ruta de CHROME_PATH)
 */
'use strict';
/* global document */

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const PAGINA = path.resolve(__dirname, 'pruebas.html');

async function main() {
  const navegador = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox'],
  });
  const problemas = [];
  try {
    const pagina = await navegador.newPage();
    pagina.on('pageerror', (e) => problemas.push(`error de página: ${e.message}`));
    pagina.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) problemas.push(`consola (${m.type()}): ${m.text()}`);
    });
    pagina.on('request', (r) => {
      if (!r.url().startsWith('file://') && !r.url().startsWith('data:'))
        problemas.push(`petición externa: ${r.url()}`);
    });
    await pagina.goto(pathToFileURL(PAGINA).href);
    await pagina.waitForFunction(() => /^(OK|FALLAN)/.test(document.title), null, { timeout: 60000 });
    const { fallos, total } = await pagina.evaluate(() => ({
      fallos: Array.from(document.querySelectorAll('.br-pruebas tr'))
        .filter((f) => f.textContent.includes('FALLA'))
        .map((f) => Array.from(f.children, (c) => c.textContent.trim()).join(' | ')),
      total: document.querySelectorAll('.br-pruebas tbody tr').length,
    }));
    const resumen = await pagina.textContent('#resultado .br-aviso');
    console.log(resumen.trim());
    fallos.forEach((f) => problemas.push(`prueba fallida: ${f}`));
    if (total === 0) problemas.push('no se ha ejecutado ninguna prueba');
  } finally {
    await navegador.close();
  }
  if (problemas.length) {
    problemas.forEach((p) => console.error(`✗ ${p}`));
    process.exitCode = 1;
  } else {
    console.log('Todas las pruebas de pruebas.html pasan.');
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
