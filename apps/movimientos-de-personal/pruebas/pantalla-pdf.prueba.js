'use strict';

/**
 * Prueba de pantalla de la lectura completa con Chrome real y la página abierta desde el disco (file://, como
 * con doble clic): PDF de varias páginas (con pdf.js local), más de 20 páginas, un PDF roto, el recorte de la
 * foto junto a cada campo con su origen, los rescates (banda de la MRZ), cancelar la lectura a medias y que la
 * pantalla siga usable, y que al quitar las fotos se tiren los recortes. Los PDF de prueba se crean al
 * empezar con Pillow a partir de las fotos de demo/documentos/ (no se escribe nada en demo/).
 *
 *   node apps/movimientos-de-personal/pruebas/pantalla-pdf.prueba.js      (desde la raíz del repositorio)
 */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DOCUMENTOS, leerRespuestas } = require('./ayuda');
const { abrirNavegador } = require('../../../comun/pruebas/navegador');
const { vigilancia, esperarLectura, valorDe, ESPERA_LECTURA_MS } = require('./ayuda-pantalla');

const CREAR_PDF = path.join(__dirname, 'crear_pdf_de_prueba.py');
const MAX_PAGINAS_PDF = 20;
const PAGINAS_DEL_PDF_LARGO = 22;
const IBAN_DEMO = 'ES43 9999 0001 4199 8698 7973';
const NUSS_DEMO = '15 00005706 56';
const PIXEL_CLARO = 200; // un canal por debajo de esto es «tinta»

const { problemas, nuevaPagina } = vigilancia();
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-prueba-'));
const foto = (caso, nombre) => path.join(DOCUMENTOS, caso, nombre);

/** Crea un PDF de prueba con una página por imagen (repetidas hasta `paginas`, si se da). */
function crearPdf(nombre, imagenes, paginas) {
  const salida = path.join(carpeta, nombre);
  const extra = paginas ? ['--paginas', String(paginas)] : [];
  const resultado = spawnSync('python3', [CREAR_PDF, salida, ...imagenes, ...extra], { encoding: 'utf8' });
  assert.equal(resultado.status, 0, `no se pudo crear ${nombre}: ${resultado.stderr}`);
  return salida;
}

const estados = (pagina) =>
  pagina.evaluate(() => [...document.querySelectorAll('#lectura-paginas > li')].map((f) => f.dataset.estado));

const recorteDe = (pagina, clave) => pagina.locator(`.campo:has(#alta-${clave}) canvas.campo-recorte`);
const origenDe = (pagina, clave) => pagina.locator(`.campo:has(#alta-${clave}) .campo-origen-texto`).first(); // la primera frase es el origen

/** Un recorte visible, con tamaño y con tinta (no un lienzo en blanco). */
async function comprobarRecorte(pagina, clave, etiqueta) {
  const recorte = recorteDe(pagina, clave);
  assert.equal(await recorte.count(), 1, `${etiqueta}: «${clave}» lleva un recorte`);
  assert.equal(await recorte.isVisible(), true, `${etiqueta}: el recorte de «${clave}» se ve`);
  const { ancho, alto, tinta } = await recorte.evaluate((lienzo, claro) => {
    const { data } = lienzo.getContext('2d').getImageData(0, 0, lienzo.width, lienzo.height);
    let oscuros = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < claro) oscuros++;
    return { ancho: lienzo.width, alto: lienzo.height, tinta: oscuros };
  }, PIXEL_CLARO);
  assert.ok(ancho > 20 && alto > 10, `${etiqueta}: el recorte de «${clave}» tiene tamaño (${ancho}×${alto})`);
  assert.ok(tinta > 20, `${etiqueta}: el recorte de «${clave}» tiene texto, no está en blanco`);
  assert.match(
    (await recorte.getAttribute('aria-label')) ?? '',
    /Recorte de la foto de donde se leyó/,
    `${etiqueta}: el recorte tiene nombre accesible`,
  );
}

// --- PDF ----------------------------------------------------------------------------------------

/** L-01 y L-19: un PDF de 2 páginas se lee por doble clic y cada dato lleva su recorte y su origen. */
async function pruebaPdfDeDosPaginas(navegador) {
  const pdf = crearPdf('banco-ss.pdf', [
    foto('caso-1-limpio', 'banco.png'),
    foto('caso-1-limpio', 'seguridad-social.png'),
  ]);
  const pagina = await nuevaPagina(navegador, 'pdf-2');
  assert.match(pagina.url(), /^file:/, 'la prueba abre la página desde el disco');
  await pagina.setInputFiles('#lectura-archivos', pdf);
  await esperarLectura(pagina, 2);
  assert.deepEqual(await estados(pagina), ['listo', 'listo']);
  const filas = await pagina.locator('#lectura-paginas > li').allTextContents();
  assert.match(filas[0], /banco-ss\.pdf · página 1 de 2.*Certificado del banco/);
  assert.match(filas[1], /banco-ss\.pdf · página 2 de 2.*Seguridad Social/);
  assert.equal(
    await pagina.locator('#lectura-paginas img.miniatura:visible').count(),
    2,
    'miniatura por página',
  );
  assert.equal(await valorDe(pagina, 'iban'), IBAN_DEMO);
  assert.equal(await valorDe(pagina, 'nuss'), NUSS_DEMO);

  await pagina.locator('.campo-origen-texto').first().waitFor();
  await comprobarRecorte(pagina, 'iban', 'pdf');
  await comprobarRecorte(pagina, 'nuss', 'pdf');
  assert.match(
    await origenDe(pagina, 'iban').textContent(),
    /Origen: Certificado del banco.*banco-ss\.pdf · página 1 de 2/,
  );
  assert.match(
    await origenDe(pagina, 'nuss').textContent(),
    /Origen: Seguridad Social.*banco-ss\.pdf · página 2 de 2/,
  );
  assert.equal(
    await pagina.locator('#lectura-tanda').isHidden(),
    true,
    'terminada la lectura no queda barra de avance',
  );
  assert.equal(
    await pagina.locator('#lectura-limites').textContent(),
    '',
    'un PDF de 2 páginas no da avisos',
  );

  // L-20: al quitar las fotos se tiran los recortes y las miniaturas; lo leído se queda.
  await pagina.click('#lectura-limpiar');
  assert.equal(await pagina.locator('canvas.campo-recorte').count(), 0, 'no quedan recortes');
  assert.equal(await pagina.locator('#lectura-paginas > li').count(), 0);
  assert.equal(await valorDe(pagina, 'iban'), IBAN_DEMO, 'quitar las fotos no borra lo leído');
  assert.equal(await pagina.locator('.campo:has(#alta-iban) .campo-leido').isVisible(), true);
  const guardado = await pagina.evaluate(() =>
    JSON.stringify([{ ...localStorage }, Object.keys(sessionStorage)]),
  );
  assert.ok(!/data:image|base64|iVBOR|%PDF/.test(guardado), 'ni imágenes ni PDF en el almacenamiento');
  await pagina.close();
}

/** El caso 8 de demo/documentos/ (certificado de la UE y un PDF escaneado de 2 páginas) como dice RESPUESTAS.md. */
async function pruebaCasoOchoConPdf(navegador) {
  const caso = 'caso-8-certificado-ue-pdf';
  const respuestas = leerRespuestas()[caso];
  const pagina = await nuevaPagina(navegador, caso);
  await pagina.setInputFiles(
    '#lectura-archivos',
    respuestas.archivos.map((archivo) => foto(caso, archivo)),
  );
  await esperarLectura(pagina, 3);
  assert.deepEqual(await estados(pagina), ['listo', 'listo', 'listo']);
  for (const [clave, esperado] of Object.entries(respuestas.campos)) {
    const leido = await valorDe(pagina, clave);
    assert.equal(leido.replace(/\s/g, ''), esperado.replace(/\s/g, ''), `${caso}: «${clave}»`);
  }
  for (const clave of respuestas.vacios)
    assert.equal(await valorDe(pagina, clave), '', `${caso}: «${clave}» debe quedar vacío`);
  await comprobarRecorte(pagina, 'iban', caso);
  await comprobarRecorte(pagina, 'nuss', caso);
  await pagina.close();
}

/** L-01: de un PDF de 22 páginas se leen 20 y se avisa. */
async function pruebaPdfLargo(navegador) {
  const pdf = crearPdf('largo.pdf', [foto('caso-1-limpio', 'banco.png')], PAGINAS_DEL_PDF_LARGO);
  const pagina = await nuevaPagina(navegador, 'pdf-22');
  await pagina.setInputFiles('#lectura-archivos', pdf);
  await esperarLectura(pagina, MAX_PAGINAS_PDF);
  assert.equal((await estados(pagina)).filter((estado) => estado === 'listo').length, MAX_PAGINAS_PDF);
  const aviso = await pagina.textContent('#lectura-limites');
  assert.match(aviso, /«largo\.pdf» tiene 22 páginas/);
  assert.match(aviso, /20 primeras/);
  assert.match(await pagina.textContent('#lectura-paginas > li:last-child'), /página 20 de 22/);
  assert.equal(await valorDe(pagina, 'iban'), IBAN_DEMO);
  await pagina.close();
}

/** Un PDF que no es un PDF da una frase en su fila y no rompe la pantalla; el resto de la tanda se lee. */
async function pruebaPdfRoto(navegador) {
  const pagina = await nuevaPagina(navegador, 'pdf-roto');
  const roto = path.join(carpeta, 'roto.pdf');
  fs.writeFileSync(roto, 'esto no es un PDF');
  await pagina.setInputFiles('#lectura-archivos', [roto, foto('caso-1-limpio', 'banco.png')]);
  await esperarLectura(pagina, 2);
  assert.deepEqual(await estados(pagina), ['error', 'listo']);
  assert.match(await pagina.textContent('#lectura-paginas > li:first-child'), /No se ha podido abrir el PDF/);
  assert.equal(await valorDe(pagina, 'iban'), IBAN_DEMO, 'el PDF roto no impide leer lo demás');
  await pagina.close();
}

// --- Cancelar -----------------------------------------------------------------------------------

/** L-04: cancelar a medias deja lo leído, marca lo que falta y la pantalla se puede seguir usando. */
async function pruebaCancelar(navegador) {
  const pdf = crearPdf('largo-cancelar.pdf', [foto('caso-1-limpio', 'banco.png')], PAGINAS_DEL_PDF_LARGO);
  const pagina = await nuevaPagina(navegador, 'cancelar');
  await pagina.setInputFiles('#lectura-archivos', pdf);
  await pagina.waitForFunction(
    () => document.querySelectorAll('#lectura-paginas > li[data-estado="listo"]').length >= 1,
    null,
    { timeout: ESPERA_LECTURA_MS },
  );
  assert.equal(await pagina.locator('#lectura-tanda').isVisible(), true, 'mientras se lee hay barra y botón');
  assert.match(await pagina.textContent('#lectura-tanda-texto'), /Leyendo \d+ de 20/);
  assert.equal(await pagina.locator('#lectura-cancelar').isEnabled(), true);
  await pagina.click('#lectura-cancelar');

  const despues = await estados(pagina);
  assert.ok(!despues.includes('leyendo'), 'ninguna foto sigue «leyendo»');
  assert.ok(despues.includes('cancelada'), 'las que faltaban quedan canceladas');
  assert.ok(despues.includes('listo'), 'las leídas se quedan');
  assert.equal(await pagina.locator('#lectura-tanda').isHidden(), true, 'desaparecen la barra y el botón');
  assert.match(await pagina.textContent('#lectura-mensaje'), /Lectura cancelada/);
  assert.equal(await valorDe(pagina, 'iban'), IBAN_DEMO, 'lo ya leído sigue en el formulario');

  // La pantalla sigue usable: se puede escribir, y se puede leer otra foto (espera a que acabe la que estaba en curso).
  await pagina.fill('#alta-nombre', 'Nombre a mano');
  assert.equal(await valorDe(pagina, 'nombre'), 'Nombre a mano');
  await pagina.setInputFiles('#lectura-archivos', foto('caso-1-limpio', 'seguridad-social.png'));
  await pagina.waitForFunction(
    () => document.querySelector('#lectura-paginas > li:last-child')?.dataset.estado === 'listo',
    null,
    { timeout: ESPERA_LECTURA_MS },
  );
  assert.equal(await valorDe(pagina, 'nuss'), NUSS_DEMO, 'tras cancelar se lee una foto nueva');
  assert.equal(await valorDe(pagina, 'nombre'), 'Nombre a mano');
  assert.equal(await pagina.locator('#lectura-tanda').isHidden(), true);
  await pagina.click('#lectura-limpiar');
  assert.equal(await pagina.locator('#lectura-paginas > li').count(), 0);
  await pagina.close();
}

// --- Recortes y rescates con las fotos de demo ----------------------------------------------------

/** L-19 y L-05: fotos sueltas, cada dato con su recorte; el reverso del DNI relee la banda de la MRZ. */
async function pruebaRecortesYRescate(navegador) {
  const caso = 'caso-1-limpio';
  const pagina = await nuevaPagina(navegador, 'recortes');
  const archivos = ['identidad-anverso.png', 'identidad-reverso.png', 'banco.png', 'seguridad-social.png'];
  await pagina.setInputFiles(
    '#lectura-archivos',
    archivos.map((nombre) => foto(caso, nombre)),
  );
  await esperarLectura(pagina, archivos.length);
  await pagina.locator('.campo-origen-texto').first().waitFor();
  for (const clave of ['apellidos', 'nacimiento', 'domicilio', 'cp', 'iban', 'nuss'])
    await comprobarRecorte(pagina, clave, caso);
  assert.match(
    await origenDe(pagina, 'apellidos').textContent(),
    /Documento de identidad \(anverso\).*identidad-anverso\.png/,
  );
  assert.match(
    await origenDe(pagina, 'domicilio').textContent(),
    /Documento de identidad \(reverso\).*identidad-reverso\.png/,
  );
  assert.match(await origenDe(pagina, 'iban').textContent(), /Certificado del banco.*banco\.png/);
  assert.match(
    await pagina.textContent('#lectura-paginas > li:nth-child(2)'),
    /Se ha releído la zona de lectura \(MRZ\) ampliada/,
    'la MRZ del reverso no cuadraba a la primera: se relee su banda',
  );
  assert.equal(
    await pagina
      .locator('#lectura-paginas > li:nth-child(3)')
      .textContent()
      .then((texto) => /releído/.test(texto)),
    false,
    'el banco salió a la primera: no se relee',
  );
  // Un dato escrito a mano no lleva recorte aunque la foto lo traiga.
  await pagina.fill('#alta-apellidos', 'Cambiado a mano');
  assert.equal(await recorteDe(pagina, 'apellidos').count(), 0, 'al cambiar un dato leído se va su recorte');
  await pagina.close();
}

/** Un pasaporte oscuro: lo que solo sale de la zona de lectura (MRZ) enseña esa zona y lo dice. */
async function pruebaOrigenEnMrz(navegador) {
  const pagina = await nuevaPagina(navegador, 'mrz');
  await pagina.setInputFiles('#lectura-archivos', foto('caso-4-oscuro-comprimido', 'pasaporte.png'));
  await esperarLectura(pagina, 1);
  await pagina.locator('.campo-origen-texto').first().waitFor();
  assert.match(await origenDe(pagina, 'nombre').textContent(), /Pasaporte.*zona MRZ.*pasaporte\.png/);
  await comprobarRecorte(pagina, 'nombre', 'pasaporte oscuro');
  await pagina.close();
}

// --- Principal ----------------------------------------------------------------------------------

async function main() {
  const navegador = await abrirNavegador();
  const pruebas = [
    pruebaPdfDeDosPaginas,
    pruebaCasoOchoConPdf,
    pruebaPdfLargo,
    pruebaPdfRoto,
    pruebaCancelar,
    pruebaRecortesYRescate,
    pruebaOrigenEnMrz,
  ];
  try {
    for (const prueba of pruebas) {
      console.log(`· ${prueba.name}`);
      await prueba(navegador);
    }
  } finally {
    await navegador.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
  assert.deepEqual(problemas, [], `Problemas en consola o red:\n${problemas.join('\n')}`);
  console.log('Pantalla de lectura de PDF, recortes y cancelar: todo correcto.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
