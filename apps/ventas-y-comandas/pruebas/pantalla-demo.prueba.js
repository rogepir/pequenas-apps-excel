/**
 * Abre las pantallas en un Chrome real (file://), carga los archivos de demo/ y comprueba que salen las cifras
 * de demo/esperado.json (calculadas al generar los archivos, no leídas de la app). Falla ante cualquier error
 * o aviso de consola o petición que no sea local.
 *
 * Uso: NODE_PATH=/ruta/a/node_modules node apps/ventas-y-comandas/pruebas/pantalla-demo.prueba.js
 * Con CAPTURA=ruta.png guarda además una captura del cierre de ventas con los datos de demo.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const APP = path.resolve(__dirname, '..');
const DEMO = path.join(APP, 'demo');
const esperado = JSON.parse(fs.readFileSync(path.join(DEMO, 'esperado.json'), 'utf8'));
const fallos = [];

function eur(x) {
  const [ent, dec] = x.toFixed(2).split('.');
  return `${ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec}`;
}
function comprueba(nombre, condicion, detalle) {
  if (condicion) console.log(`✓ ${nombre}`);
  else {
    console.error(`✗ ${nombre}${detalle ? ' · ' + detalle : ''}`);
    fallos.push(nombre);
  }
}
const sinEspacios = (t) => t.replace(/\s+/g, ' ');

async function abre(navegador, pagina, problemas) {
  const p = await navegador.newPage({ viewport: { width: 1300, height: 900 } });
  p.on('pageerror', (e) => problemas.push(`${pagina}: error de página: ${e.message}`));
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()))
      problemas.push(`${pagina}: consola (${m.type()}): ${m.text()}`);
  });
  p.on('request', (r) => {
    if (!/^(file|data|blob):/.test(r.url())) problemas.push(`${pagina}: petición externa ${r.url()}`);
  });
  await p.goto(pathToFileURL(path.join(APP, pagina)).href);
  return p;
}

async function carga(p, archivos) {
  const [selector] = await Promise.all([p.waitForEvent('filechooser'), p.click('#drop')]);
  await selector.setFiles(archivos.map((a) => path.join(DEMO, a)));
}

async function ventas(navegador, problemas) {
  const p = await abre(navegador, 'modulos/vendes.html', problemas);
  await carga(p, ['V1_Ventas_noviembre_2026.xlsx', 'C1_Calcul_2026_hasta_octubre.xlsx']);
  await p.waitForSelector('#contracte table');
  const texto = sinEspacios(await p.innerText('#contenido'));
  const e = esperado.ventas_nov;
  const fila = `Novembre 2026 · any 2026 ${e.desglose.join(' ')}`;
  comprueba('ventas: desglose de noviembre', texto.includes(fila), `esperado «${fila}»`);
  comprueba('ventas: dinero neto', texto.includes(`${eur(e.dinero)} €`), eur(e.dinero));
  comprueba(
    'ventas: comensales por origen',
    texto.includes(`${e.pax_resi} `) && texto.includes(`${e.pax_cole} `),
  );
  comprueba('ventas: correo desconocido avisado', texto.includes('persona009@extern.demo.example'));
  if (process.env.CAPTURA)
    await p.screenshot({ path: process.env.CAPTURA, clip: { x: 0, y: 0, width: 1300, height: 900 } });
  await p.close();

  const q = await abre(navegador, 'modulos/vendes.html', problemas);
  await carga(q, ['V2_Ventas_enero_2027_con_2_dias_de_diciembre.xlsx', 'C2_Calcul_2027_vacio.xlsx']);
  await q.waitForSelector('#contracte table');
  const ene = sinEspacios(await q.innerText('#contenido'));
  const s = esperado.ventas_ene;
  comprueba('ventas: enero, año 2027', ene.includes(`Gener 2027 · any 2027 ${s.gener.join(' ')}`));
  comprueba('ventas: diciembre, año 2026', ene.includes(`Desembre 2026 · any 2026 ${s.desembre.join(' ')}`));
  await q.close();
}

async function menjador(navegador, problemas) {
  const casos = [
    ['P1_Pedidos_miercoles_normal.xlsx', esperado.pedidos.mie],
    ['P2_Pedidos_viernes_con_bistec.xlsx', esperado.pedidos.vie],
    ['P3_Pedidos_dia_grande_90_por_turno.xlsx', esperado.pedidos.gran],
  ];
  for (const [archivo, e] of casos) {
    const p = await abre(navegador, 'modulos/menjador.html', problemas);
    await carga(p, [archivo]);
    await p.waitForSelector('#btn-previa');
    const texto = sinEspacios(await p.innerText('#contenido'));
    comprueba(`menjador ${archivo}: ${e.total} comensales`, texto.includes(`${e.total} comensals`));
    await p.close();
  }
}

async function esmorzar(navegador, problemas) {
  const g = esperado.guia;
  for (const [archivo, e] of [
    ['G1_Guia_de_servir_noviembre_2026.xlsx', g.g1],
    ['G2_Guia_de_servir_con_FILLA.xlsx', g.g2],
  ]) {
    const p = await abre(navegador, 'modulos/esmorzar.html', problemas);
    await p.selectOption('#in-mes', String(g.mes));
    await p.fill('#in-any', String(g.any));
    await carga(p, [archivo]);
    await p.waitForSelector('#kpis .br-kpi, #kpis > *');
    const texto = sinEspacios(await p.innerText('#contenido'));
    comprueba(`esmorzar ${archivo}: total ${eur(e.total)} €`, texto.includes(`${eur(e.total)} €`));
    comprueba(`esmorzar ${archivo}: ${e.residents} residents`, texto.includes(String(e.residents)));
    if (e.filla) comprueba(`esmorzar ${archivo}: avisa de FILLA`, /FILLA/i.test(texto));
    await p.close();
  }
}

async function main() {
  const navegador = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox'],
  });
  const problemas = [];
  try {
    await ventas(navegador, problemas);
    await menjador(navegador, problemas);
    await esmorzar(navegador, problemas);
  } finally {
    await navegador.close();
  }
  problemas.forEach((m) => console.error(`✗ ${m}`));
  if (problemas.length || fallos.length) {
    process.exitCode = 1;
    console.error(
      `${fallos.length} comprobación(es) fallida(s), ${problemas.length} problema(s) de consola o red.`,
    );
  } else console.log('Todas las pruebas con los archivos de demo pasan.');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
