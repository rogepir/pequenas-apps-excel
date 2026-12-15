'use strict';

/**
 * Prueba de pantalla de la lectura de documentos (OCR) con Chrome real. Abre app/index.html desde el disco
 * (file://, como con doble clic), sube las fotos de demo/documentos/ y comprueba que los campos del formulario
 * quedan como dice demo/documentos/RESPUESTAS.md. También prueba el botón de demo, los botones «Reingreso» y
 * «Finiquito», que no se guarde ninguna imagen, que no haya peticiones a la red y, con `python3 -m http.server`,
 * que la lectura funciona igual. El reloj del navegador está simulado (16/03/2026).
 *
 *   node apps/movimientos-de-personal/pruebas/pantalla-documentos.prueba.js      (desde la raíz del repositorio)
 */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { RAIZ, DOCUMENTOS, leerRespuestas } = require('./ayuda');
const { abrirNavegador } = require('../../../comun/pruebas/navegador');
const { vigilancia, esperarLectura, valorDe } = require('./ayuda-pantalla');

const RUTA_HTTP = '/apps/movimientos-de-personal/app/index.html';
const CONTRASENA = 'Contrasena Demo 2026';
const ESPERA_SERVIDOR_MS = 10_000;
const CLAVE_ALMACEN = 'movimientos-personal.v1';

const { problemas, nuevaPagina } = vigilancia();

const archivosDe = (caso, respuestas) => respuestas.archivos.map((a) => path.join(DOCUMENTOS, caso, a));

// --- Utilidades ---------------------------------------------------------------------------------

/** Cada campo queda como dice RESPUESTAS.md, con su marca «leído» enlazada, y lo que no debe rellenarse, vacío. */
async function comprobarCampos(pagina, etiqueta, respuestas) {
  for (const [clave, esperado] of Object.entries(respuestas.campos)) {
    const leido = await valorDe(pagina, clave);
    assert.equal(leido.replace(/\s/g, ''), esperado.replace(/\s/g, ''), `${etiqueta}: «${clave}»`);
    const marca = pagina.locator(`.campo:has(#alta-${clave}) .campo-leido`);
    assert.equal(await marca.isVisible(), true, `${etiqueta}: «${clave}» lleva la marca «leído»`);
    const descrito = await pagina.locator(`#alta-${clave}`).getAttribute('aria-describedby');
    assert.match(
      descrito ?? '',
      new RegExp(`alta-${clave}-leido`),
      `${etiqueta}: «${clave}» enlaza su marca`,
    );
  }
  for (const clave of respuestas.vacios) {
    assert.equal(await valorDe(pagina, clave), '', `${etiqueta}: «${clave}» debe quedar vacío`);
  }
}

const tiposDeLasFotos = (pagina) =>
  pagina.evaluate(() =>
    [...document.querySelectorAll('#lectura-paginas > li')].map((fila) => fila.dataset.estado),
  );

/** La lectura no deja imágenes en el navegador (ni en el almacenamiento ni en la propia página). */
async function comprobarSinImagenesGuardadas(pagina, etiqueta) {
  const guardado = await pagina.evaluate(() =>
    JSON.stringify([{ ...localStorage }, document.cookie, Object.keys(sessionStorage)]),
  );
  assert.ok(!/data:image|base64|iVBOR/.test(guardado), `${etiqueta}: ninguna imagen en el almacenamiento`);
  assert.ok(guardado.length < 200_000, `${etiqueta}: el almacenamiento no crece con las fotos`);
}

// --- Casos --------------------------------------------------------------------------------------

async function pruebaCaso(navegador, caso, respuestas, opciones = {}) {
  const etiqueta = opciones.etiqueta ?? caso;
  const pagina = await nuevaPagina(navegador, etiqueta, opciones);
  const inicio = Date.now();
  await pagina.setInputFiles('#lectura-archivos', archivosDe(caso, respuestas));
  await esperarLectura(pagina, respuestas.archivos.length);
  const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
  assert.deepEqual(
    await tiposDeLasFotos(pagina),
    respuestas.archivos.map(() => 'listo'),
    `${etiqueta}: todas las fotos se leen`,
  );
  await comprobarCampos(pagina, etiqueta, respuestas);
  await comprobarSinImagenesGuardadas(pagina, etiqueta);
  console.log(`  ${etiqueta}: ${respuestas.archivos.length} fotos leídas en ${segundos} s`);
  return pagina;
}

async function pruebaLimpioYTorcido(navegador, todas) {
  for (const caso of ['caso-1-limpio', 'caso-2-torcido']) {
    const pagina = await pruebaCaso(navegador, caso, todas[caso]);
    await pagina.close();
  }
}

/** Del revés (180°), oscuro y muy comprimido, como enviado desde el móvil, y pasaporte caducado: avisos incluidos. */
async function pruebaCasosDificiles(navegador, todas) {
  const reves = await pruebaCaso(navegador, 'caso-3-reves', todas['caso-3-reves']);
  await reves.close();

  const oscuro = await pruebaCaso(navegador, 'caso-4-oscuro-comprimido', todas['caso-4-oscuro-comprimido']);
  assert.match(await oscuro.textContent('#lectura-avisos'), /domicilio no se lee del pasaporte/);
  await oscuro.close();

  const caducado = await pruebaCaso(
    navegador,
    'caso-5-pasaporte-caducado',
    todas['caso-5-pasaporte-caducado'],
  );
  assert.match(await caducado.textContent('#lectura-avisos'), /Atención: Documento caducado/);
  assert.equal(await caducado.locator('.campo:has(#alta-caducidad)').getAttribute('data-semaforo'), 'rojo');
  await caducado.close();
}

// --- Demo, errores, reingreso y servidor local -------------------------------------------------

async function pruebaDemo(navegador, todas) {
  const pagina = await nuevaPagina(navegador, 'demo');
  await pagina.fill('#alta-apellidos', 'Escrito a mano');
  await pagina.selectOption('#lectura-caso', 'caso-1-limpio');
  await pagina.click('#lectura-demo');
  await esperarLectura(pagina, todas['caso-1-limpio'].archivos.length);
  await comprobarCampos(pagina, 'demo', todas['caso-1-limpio']);
  assert.equal(await pagina.locator('#lectura-paginas img').count(), 4, 'hay una miniatura por foto');
  await pagina.click('#lectura-limpiar');
  assert.equal(await pagina.locator('#lectura-paginas > li').count(), 0, 'se quitan las fotos');
  assert.equal(await valorDe(pagina, 'dni'), '00002951F', 'quitar las fotos no borra lo leído');
  await pagina.close();
}

/** Lo que la persona escribió a mano no se pisa; una foto que no es de un documento no rellena nada. */
async function pruebaRespetaYNoDocumento(navegador, todas) {
  const pagina = await nuevaPagina(navegador, 'respeta');
  await pagina.fill('#alta-nombre', 'Nombre a mano');
  await pagina.locator('#alta-nombre').blur();
  const fotos = archivosDe('caso-1-limpio', todas['caso-1-limpio']).slice(0, 1);
  await pagina.setInputFiles('#lectura-archivos', fotos);
  await esperarLectura(pagina, 1);
  assert.equal(await valorDe(pagina, 'nombre'), 'Nombre a mano', 'no pisa lo escrito a mano');
  assert.equal(await valorDe(pagina, 'apellidos'), 'Valderriel Ostrama');
  assert.match(await pagina.textContent('#lectura-mensaje'), /respetado 1 dato/);
  await pagina.fill('#alta-apellidos', 'Cambiado');
  assert.equal(
    await pagina.locator('.campo:has(#alta-apellidos) .campo-leido').isVisible(),
    false,
    'al cambiar un dato leído, ya no lleva la marca',
  );
  await pagina.setInputFiles('#lectura-archivos', {
    name: 'notas.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('no es una foto'),
  });
  await esperarLectura(pagina, 2);
  assert.match(await pagina.textContent('#lectura-paginas > li:nth-child(2)'), /solo se admiten fotos/);
  await pagina.close();
}

/** Una foto en blanco (texto vacío) no es un documento y no rellena nada, ni siquiera avisos. */
async function pruebaFotoEnBlanco(navegador) {
  const pagina = await nuevaPagina(navegador, 'en-blanco');
  const base64 = await pagina.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 400;
    lienzo.height = 260;
    const contexto = lienzo.getContext('2d');
    contexto.fillStyle = '#ffffff';
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/png').split(',')[1];
  });
  await pagina.setInputFiles('#lectura-archivos', {
    name: 'en-blanco.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  await esperarLectura(pagina, 1);
  const fila = await pagina.textContent('#lectura-paginas > li');
  assert.match(fila, /Documento no reconocido/);
  assert.match(fila, /No se reconoce el documento/);
  assert.match(await pagina.textContent('#lectura-mensaje'), /No se ha rellenado ningún dato/);
  assert.equal(await valorDe(pagina, 'dni'), '');
  assert.equal(await pagina.locator('.campo-leido:visible').count(), 0, 'ninguna marca «leído»');
  await pagina.close();
}

/** Papeles de dos personas en la misma tanda: no se mezclan y lo que se había leído de la primera se quita. */
async function pruebaPersonasDistintas(navegador, todas) {
  const pagina = await nuevaPagina(navegador, 'personas-distintas');
  const primera = path.join(DOCUMENTOS, 'caso-1-limpio/identidad-anverso.png');
  const segunda = path.join(DOCUMENTOS, 'caso-2-torcido/identidad-anverso.png');
  await pagina.setInputFiles('#lectura-archivos', [primera]);
  await esperarLectura(pagina, 1);
  assert.equal(await valorDe(pagina, 'dni'), todas['caso-1-limpio'].campos.dni, 'la primera se lee');
  await pagina.fill('#alta-nombre', 'Nombre a mano');
  await pagina.setInputFiles('#lectura-archivos', [segunda]);
  await esperarLectura(pagina, 2);
  assert.match(
    await pagina.textContent('#lectura-avisos'),
    /Atención: Hay documentos de identidad de personas distintas/,
  );
  for (const clave of ['dni', 'apellidos', 'nacimiento'])
    assert.equal(await valorDe(pagina, clave), '', `«${clave}» no queda de ninguna de las dos`);
  assert.equal(await valorDe(pagina, 'nombre'), 'Nombre a mano', 'lo escrito a mano se queda');
  assert.equal(await pagina.locator('.campo-leido:visible').count(), 0, 'ninguna marca «leído»');
  await pagina.close();
}

async function pruebaSinMotor(navegador) {
  const sinWorkers = await nuevaPagina(navegador, 'sin-motor', {
    antes: (pagina) =>
      pagina.addInitScript(() => {
        // El navegador de la prueba no deja crear el worker (solo falla el del motor, no las miniaturas).
        const original = URL.createObjectURL;
        URL.createObjectURL = (objeto) => {
          if (objeto.type === 'text/javascript') throw new Error('sin worker');
          return original(objeto);
        };
      }),
  });
  await sinWorkers.setInputFiles('#lectura-archivos', path.join(DOCUMENTOS, 'caso-1-limpio/banco.png'));
  await esperarLectura(sinWorkers, 1);
  const mensaje = await sinWorkers.textContent('#lectura-paginas > li');
  assert.match(mensaje, /python3 -m http\.server/, 'dice cómo servir la carpeta');
  assert.equal(await valorDe(sinWorkers, 'iban'), '', 'sin motor no se rellena nada');
  await sinWorkers.close();
}

async function crearGuardado(pagina) {
  await pagina.click('#sesion summary');
  await pagina.fill('#crear-contrasena', CONTRASENA);
  await pagina.fill('#crear-repetida', CONTRASENA);
  await pagina.click('#sesion-crear button[type=submit]');
  await pagina.waitForFunction(() => /abierto/.test(document.querySelector('#sesion-resumen').textContent));
}

/** Del documento al guardado cifrado, y de ahí a un reingreso y a un finiquito con un clic. */
async function pruebaReingresoYFiniquito(navegador, todas) {
  const pagina = await nuevaPagina(navegador, 'reingreso');
  await pagina.selectOption('#lectura-caso', 'caso-1-limpio');
  await pagina.click('#lectura-demo');
  await esperarLectura(pagina, 4);
  await pagina.selectOption('#alta-motivo', 'Alta sin fin');
  await crearGuardado(pagina);
  await pagina.click('#alta-guardar');
  await pagina.waitForFunction(() => /guardado/i.test(document.querySelector('#alta-mensaje').textContent));
  const almacen = await pagina.evaluate((clave) => localStorage.getItem(clave), CLAVE_ALMACEN);
  assert.ok(almacen && !/Valderriel|00002951F|iVBOR/.test(almacen), 'lo guardado va cifrado y sin imágenes');

  await pagina.click('#alta-vaciar');
  assert.equal(await valorDe(pagina, 'apellidos'), '');
  await pagina.click('[data-vista=trabajadores]');
  await pagina.click('#tra-filas button:has-text("Reingreso")');
  assert.equal(await valorDe(pagina, 'apellidos'), todas['caso-1-limpio'].campos.apellidos);
  assert.equal(await valorDe(pagina, 'dni'), '00002951F');
  assert.equal(await valorDe(pagina, 'iban'), '', 'el IBAN no se guarda');
  assert.match(await pagina.textContent('#alta-mensaje'), /Reingreso/);
  assert.equal(await pagina.locator('#vista-alta').isVisible(), true, 'se ve la pantalla de Alta');

  await pagina.click('[data-vista=trabajadores]');
  await pagina.click('#tra-filas button:has-text("Finiquito")');
  assert.equal(await pagina.locator('#fin-dni').inputValue(), '00002951F');
  assert.equal(await pagina.locator('#vista-finiquito').isVisible(), true, 'se ve la pantalla de Finiquito');
  await pagina.close();
}

// --- Servidor local -----------------------------------------------------------------------------

const puertoLibre = () =>
  new Promise((resolver) => {
    const servidor = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = servidor.address();
      servidor.close(() => resolver(port));
    });
  });

async function conServidor(accion) {
  const puerto = await puertoLibre();
  const proceso = spawn('python3', ['-m', 'http.server', String(puerto), '--bind', '127.0.0.1'], {
    cwd: RAIZ,
    stdio: 'ignore',
  });
  try {
    const origen = `http://localhost:${puerto}`;
    const limite = Date.now() + ESPERA_SERVIDOR_MS;
    while (Date.now() < limite) {
      const listo = await fetch(origen + RUTA_HTTP).then(
        (r) => r.ok,
        () => false,
      );
      if (listo) break;
      await new Promise((resolver) => setTimeout(resolver, 200));
    }
    await accion(origen);
  } finally {
    proceso.kill();
  }
}

async function pruebaConServidor(navegador, todas) {
  await conServidor(async (origen) => {
    const pagina = await pruebaCaso(navegador, 'caso-1-limpio', todas['caso-1-limpio'], {
      etiqueta: 'http.server',
      direccion: origen + RUTA_HTTP,
      origen,
    });
    await pagina.close();
  });
}

// --- Principal ----------------------------------------------------------------------------------

async function main() {
  const todas = leerRespuestas();
  assert.equal(Object.keys(todas).length, 8, 'RESPUESTAS.md describe ocho casos');
  const navegador = await abrirNavegador();
  const pruebas = [
    pruebaLimpioYTorcido,
    pruebaCasosDificiles,
    pruebaDemo,
    pruebaRespetaYNoDocumento,
    pruebaFotoEnBlanco,
    pruebaPersonasDistintas,
    pruebaSinMotor,
    pruebaReingresoYFiniquito,
    pruebaConServidor,
  ];
  try {
    for (const prueba of pruebas) {
      console.log(`· ${prueba.name}`);
      await prueba(navegador, todas);
    }
  } finally {
    await navegador.close();
  }
  assert.deepEqual(problemas, [], `Problemas en consola o red:\n${problemas.join('\n')}`);
  console.log('Pantalla de lectura de documentos: todo correcto.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
