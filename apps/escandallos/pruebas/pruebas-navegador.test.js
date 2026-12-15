'use strict';

/**
 * Abre pruebas/pruebas.html en Chrome (sin pantalla) y falla si algún caso falla,
 * si una página da un error de script o si un archivo no carga.
 *
 *   NODE_PATH=<carpeta con node_modules de playwright-core> node --test pruebas/pruebas-navegador.test.js
 *
 * Variables opcionales: CHROME (ruta de Chrome; por defecto /usr/bin/google-chrome).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const PAGINA = pathToFileURL(path.join(__dirname, 'pruebas.html')).href;

test('pruebas.html: todos los casos pasan', async () => {
  const navegador = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  try {
    const pagina = await navegador.newPage();
    const problemas = [];
    pagina.on('pageerror', (e) => problemas.push(`error de script: ${e.message}`));
    pagina.on('requestfailed', (r) => problemas.push(`no carga: ${r.url()}`));
    pagina.on('console', (m) => m.type() === 'error' && problemas.push(`consola: ${m.text()}`));
    await pagina.goto(PAGINA);
    await pagina.waitForFunction('/^(OK|FALLAN)/.test(document.title)', null, { timeout: 120000 });

    const casos = await pagina.evaluate(
      "[...document.querySelectorAll('.br-pruebas tbody tr')].map((f) => [...f.cells].map((c) => c.textContent.trim()))",
    );
    const fallos = casos
      .filter(([estado]) => !estado.includes('OK'))
      .map(([, caso, detalle]) => `${caso}: ${detalle}`);
    console.log(`${casos.length} casos, ${fallos.length} fallos`);
    assert.ok(casos.length > 100, `se esperaban más de 100 casos y hay ${casos.length}`);
    assert.deepEqual(fallos, []);
    assert.deepEqual(problemas, []);
  } finally {
    await navegador.close();
  }
});
