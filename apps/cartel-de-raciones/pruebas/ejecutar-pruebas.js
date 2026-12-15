'use strict';
/* global document */
/*
 * Ejecuta las pruebas en un Chrome sin ventana y falla (código 1) si algo no cuadra.
 *   1. Abre pruebas/pruebas.html y exige que todos los casos salgan en verde.
 *   2. Abre modulos/cartel.html, carga los Excels de demo/ y compara los platos del formulario
 *      con demo/RESULTADOS_ESPERADOS.md (los valores están copiados de ese archivo).
 * Uso, desde la carpeta de la app:
 *   NODE_PATH=/ruta/a/node_modules node pruebas/ejecutar-pruebas.js
 * Variables: CHROME_PATH (por defecto /usr/bin/google-chrome), CAPTURAS=1 guarda capturas en pruebas/capturas/.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright-core');

const RAIZ = path.resolve(__dirname, '..');
const CAPTURAS = path.join(__dirname, 'capturas');
let fallos = 0;

function comprueba(ok, mensaje) {
  console.log((ok ? 'OK    ' : 'FALLA ') + mensaje);
  if (!ok) fallos++;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function abrir(browser, ancho, alto) {
  const pagina = await (await browser.newContext({ viewport: { width: ancho, height: alto } })).newPage();
  const errores = [];
  pagina.on('console', (m) => ['error', 'warning'].includes(m.type()) && errores.push(m.text()));
  pagina.on('pageerror', (e) => errores.push(e.message));
  return { pagina, errores };
}

async function pruebasUnitarias(browser) {
  const { pagina, errores } = await abrir(browser, 1200, 900);
  await pagina.goto('file://' + RAIZ + '/pruebas/pruebas.html');
  await pagina.waitForSelector('#resultado .br-aviso');
  const resumen = await pagina.innerText('#resultado .br-aviso');
  const falla = await pagina.locator('#resultado .ko').count();
  comprueba(/^✓ \d+ pruebas correctas/.test(resumen) && falla === 0, 'pruebas.html: ' + resumen);
  comprueba(errores.length === 0, 'pruebas.html sin errores de consola ' + errores.join(' | '));
  await pagina.close();
}

async function cargaExcel(pagina, archivo) {
  const [selector] = await Promise.all([pagina.waitForEvent('filechooser'), pagina.click('#drop')]);
  await selector.setFiles(path.join(RAIZ, 'demo', archivo));
  await pagina.waitForTimeout(300);
  await pagina.waitForFunction(() => document.querySelector('#drop').getAttribute('aria-busy') === 'false');
}

async function platosDe(pagina, setmana, dia) {
  await pagina.selectOption('#sel-setmana', String(setmana));
  await pagina.selectOption('#sel-dia', dia);
  const valores = await pagina.locator('.fila-plat input').evaluateAll((el) => el.map((i) => i.value));
  const col = (desde) => [0, 2, 4].map((i) => valores[desde + i]).filter(Boolean);
  return { primers: col(0), segons: col(6) };
}

async function avisosDe(pagina) {
  return pagina.innerText('#avisos');
}

async function pruebasConDemo(browser) {
  const { pagina, errores } = await abrir(browser, 1300, 900);
  await pagina.goto('file://' + RAIZ + '/modulos/cartel.html');
  await cargaExcel(pagina, 'rotacio_5_setmanes.xlsx');
  let p = await platosDe(pagina, 1, 'DILLUNS');
  comprueba(
    igual(p, {
      primers: ['Arròs a la cubana', 'Espinacs saltats'],
      segons: ['Lluç arrebossat', 'Empanadilles de tonyina'],
    }),
    'rotacio_5_setmanes: setmana 1, dilluns',
  );
  p = await platosDe(pagina, 5, 'DIVENDRES');
  comprueba(
    igual(p, { primers: ['Amanida variada', 'Cigrons amb espinacs'], segons: ['Bacallà amb tomàquet'] }),
    'rotacio_5_setmanes: setmana 5, divendres',
  );
  comprueba((await pagina.locator('.cartel-svg').count()) === 1, 'se dibuja el cartell');
  if (process.env.CAPTURAS) {
    fs.mkdirSync(CAPTURAS, { recursive: true });
    await pagina.screenshot({ path: path.join(CAPTURAS, 'cartel-escritorio.png'), fullPage: true });
  }

  await cargaExcel(pagina, 'rotacio_casos_rars.xlsx');
  p = await platosDe(pagina, 1, 'DIMECRES');
  comprueba(
    igual(p.primers, ['Sopa de pasta', 'Llenties estofades', 'Amanida variada']),
    'casos rars: setmana 1, dimecres (3 de 4 primers)',
  );
  comprueba(/més de 3 plats/.test(await avisosDe(pagina)), 'casos rars: avís de plats que no hi caben');
  p = await platosDe(pagina, 2, 'DIVENDRES');
  comprueba(igual(p, { primers: [], segons: [] }), 'casos rars: setmana 2, divendres sense plats');
  p = await platosDe(pagina, 3, 'DILLUNS');
  comprueba(
    p.primers.length === 1 && p.segons[0] === 'Pollastre al forn amb patates',
    'casos rars: setmana 3, dilluns (error #N/A i POSTRES descartats)',
  );
  const av = await avisosDe(pagina);
  comprueba(
    /#N\/A/.test(av) && /POSTRES/.test(av) && /fila de la rotació|files de la rotació/.test(av),
    'casos rars: avisos de #N/A i servei desconegut',
  );
  p = await platosDe(pagina, 4, 'DIJOUS');
  comprueba(
    igual(p, { primers: ['Arròs tres delícies'], segons: ['Lluç arrebossat', 'Estofat de vedella'] }),
    'casos rars: setmana 4, dijous (celdas vacías ignoradas)',
  );
  comprueba(errores.length === 0, 'cartel.html sin errores de consola ' + errores.join(' | '));
  await pagina.close();
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox'],
  });
  try {
    await pruebasUnitarias(browser);
    await pruebasConDemo(browser);
  } finally {
    await browser.close();
  }
  console.log(fallos ? `\n${fallos} comprobaciones fallan` : '\nTodo en verde');
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
