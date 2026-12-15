'use strict';

/**
 * Prueba de pantalla de los papeles nuevos de la lectura completa (permiso de conducción, nómina, captura de la
 * app del banco, resguardo y certificado de la UE; casos 6 y 7 de demo/documentos/RESPUESTAS.md) con Chrome real:
 * sube las fotos, mira que los campos del formulario queden como dice RESPUESTAS.md, que lo dudoso quede en ámbar
 * y lo demás en verde, que se enseñen los papeles que faltan («Falta: …») y, junto al IBAN, el BIC y si el titular
 * de la cuenta coincide, y que el selector de demo ofrezca los casos nuevos, también el 8 (con un PDF). El reloj
 * del navegador está simulado (16/03/2026).
 *
 *   node apps/movimientos-de-personal/pruebas/pantalla-papeles.prueba.js      (desde la raíz del repositorio)
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const { DOCUMENTOS, leerRespuestas } = require('./ayuda');
const { abrirNavegador } = require('../../../comun/pruebas/navegador');
const { vigilancia, esperarLectura, valorDe } = require('./ayuda-pantalla');

const CASOS_DE_FOTOS = ['caso-6-permiso-nomina', 'caso-7-resguardo'];
const CASO_PDF = 'caso-8-certificado-ue-pdf';
const { problemas, nuevaPagina } = vigilancia();

const semaforo = (pagina, clave) =>
  pagina.locator(`.campo:has(#alta-${clave})`).getAttribute('data-semaforo');

async function comprobarCaso(pagina, caso, respuestas) {
  for (const [clave, esperado] of Object.entries(respuestas.campos)) {
    const leido = await valorDe(pagina, clave);
    assert.equal(leido.replace(/\s/g, ''), esperado.replace(/\s/g, ''), `${caso}: «${clave}»`);
  }
  for (const clave of respuestas.vacios) {
    assert.equal(await valorDe(pagina, clave), '', `${caso}: «${clave}» debe quedar vacío`);
  }
  for (const clave of respuestas.ambar) {
    assert.equal(await semaforo(pagina, clave), 'ambar', `${caso}: «${clave}» en ámbar`);
  }
  const dudosos = new Set(respuestas.ambar);
  for (const clave of Object.keys(respuestas.campos).filter((c) => !dudosos.has(c))) {
    assert.notEqual(await semaforo(pagina, clave), 'ambar', `${caso}: «${clave}» no debe quedar en ámbar`);
  }
}

const textosDeOrigen = (pagina, clave) =>
  pagina.locator(`.campo:has(#alta-${clave}) .campo-origen-texto`).allInnerTexts();

/** Lo que se enseña además de los datos: los papeles que faltan y, junto al IBAN, el BIC y el titular. */
async function comprobarInformacion(pagina, caso, { faltan, iban }) {
  const faltantes = await pagina.locator('#lectura-faltan li').allInnerTexts();
  for (const trozo of faltan) {
    assert.ok(
      faltantes.some((texto) => texto.startsWith('Falta: ') && texto.includes(trozo)),
      `${caso}: debe decir «Falta: …${trozo}…» (hay: ${faltantes.join(' | ')})`,
    );
  }
  const lineas = (await textosDeOrigen(pagina, 'iban')).join('\n');
  for (const trozo of iban)
    assert.ok(lineas.includes(trozo), `${caso}: junto al IBAN «${trozo}» (hay: ${lineas})`);
}

async function pruebaFotos(navegador, caso, respuestas, informacion) {
  const pagina = await nuevaPagina(navegador, caso);
  const fotos = respuestas.archivos.map((archivo) => path.join(DOCUMENTOS, caso, archivo));
  await pagina.setInputFiles('#lectura-archivos', fotos);
  await esperarLectura(pagina, fotos.length);
  await comprobarCaso(pagina, caso, respuestas);
  await comprobarInformacion(pagina, caso, informacion);
  await pagina.close();
}

/** Lo que cada caso de fotos debe enseñar además de los datos. */
const INFORMACION = {
  'caso-6-permiso-nomina': {
    faltan: ['documento de identidad', 'Seguridad Social'],
    iban: ['Titular de la cuenta', 'coincide con la persona'],
  },
  'caso-7-resguardo': { faltan: ['documento de identidad'], iban: ['BIC: '] },
};

async function pruebaSelectorDeDemo(navegador, todas) {
  const pagina = await nuevaPagina(navegador, 'demo-papeles');
  const casos = await pagina
    .locator('#lectura-caso option')
    .evaluateAll((opciones) => opciones.map((o) => o.value));
  for (const caso of CASOS_DE_FOTOS) assert.ok(casos.includes(caso), `el selector de demo ofrece ${caso}`);
  await pagina.selectOption('#lectura-caso', 'caso-7-resguardo');
  await pagina.click('#lectura-demo');
  await esperarLectura(pagina, todas['caso-7-resguardo'].archivos.length);
  await comprobarCaso(pagina, 'caso-7-resguardo (demo)', todas['caso-7-resguardo']);
  await pagina.close();
}

/** El caso 8 del selector es un PDF (data:application/pdf): se lee igual que las fotos. */
async function pruebaDemoConPdf(navegador, todas) {
  const pagina = await nuevaPagina(navegador, 'demo-pdf');
  const casos = await pagina
    .locator('#lectura-caso option')
    .evaluateAll((opciones) => opciones.map((o) => o.value));
  assert.ok(casos.includes(CASO_PDF), `el selector de demo ofrece ${CASO_PDF}`);
  await pagina.selectOption('#lectura-caso', CASO_PDF);
  await pagina.click('#lectura-demo');
  await esperarLectura(pagina, 3); // el certificado y las dos páginas del PDF
  await comprobarCaso(pagina, `${CASO_PDF} (demo)`, todas[CASO_PDF]);
  await comprobarInformacion(pagina, CASO_PDF, { faltan: ['documento de identidad'], iban: ['Origen: '] });
  await pagina.close();
}

async function main() {
  const todas = leerRespuestas();
  const navegador = await abrirNavegador();
  try {
    for (const caso of CASOS_DE_FOTOS) {
      console.log(`· ${caso}`);
      await pruebaFotos(navegador, caso, todas[caso], INFORMACION[caso]);
    }
    console.log('· selector de demo');
    await pruebaSelectorDeDemo(navegador, todas);
    console.log('· demo con PDF');
    await pruebaDemoConPdf(navegador, todas);
  } finally {
    await navegador.close();
  }
  assert.deepEqual(problemas, [], `Problemas en consola o red:\n${problemas.join('\n')}`);
  console.log('Papeles nuevos en la pantalla de lectura: todo correcto.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
