'use strict';

/**
 * Lectura real de los papeles de demo nuevos con el motor de OCR en Node (sin navegador): lee los PNG de
 * demo/documentos/ con tesseract.js y comprueba que, pasando su texto por el núcleo, los campos son los de
 * RESPUESTAS.md (y que solo queda en ámbar lo que allí se dice). Solo los casos «limpios» (1, 6, 7 y 8): los
 * torcidos necesitan el enderezado de la pantalla. El PDF del caso 8 se pasa a imágenes con `pdftoppm`.
 *
 * El motor no es parte del repositorio: hay que decir dónde está su carpeta de módulos y sus datos de idioma:
 *
 *   OCR_NODE=/ruta/a/node_modules node apps/movimientos-de-personal/pruebas/ocr-node.prueba.js
 *
 * Sin OCR_NODE (o sin `pdftoppm` para el PDF) la prueba se salta lo que no puede y lo dice.
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cargarApp, fecha, plano, leerRespuestas, DOCUMENTOS } = require('./ayuda');

const CASOS = ['caso-1-limpio', 'caso-6-permiso-nomina', 'caso-7-resguardo', 'caso-8-certificado-ue-pdf'];
const HOY = fecha('16/03/2026');
const RESOLUCION_PDF = '150';

/** Las imágenes de un caso en el orden de RESPUESTAS.md; el PDF se convierte en una imagen por página. */
function imagenesDe(caso, archivos, carpetaTemporal) {
  const imagenes = [];
  for (const archivo of archivos) {
    const ruta = path.join(DOCUMENTOS, caso, archivo);
    if (!archivo.endsWith('.pdf')) {
      imagenes.push(ruta);
      continue;
    }
    const prefijo = path.join(carpetaTemporal, `${caso}-pdf`);
    execFileSync('pdftoppm', ['-r', RESOLUCION_PDF, '-png', ruta, prefijo]);
    const paginas = fs.readdirSync(carpetaTemporal).filter((f) => f.startsWith(`${caso}-pdf`));
    imagenes.push(...paginas.sort().map((f) => path.join(carpetaTemporal, f)));
  }
  return imagenes;
}

/** Las palabras con su caja, como las da el motor: { text, bbox }. */
const palabrasDe = (data) =>
  (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));

async function crearMotor(carpeta) {
  const { createWorker } = require(path.join(carpeta, 'tesseract.js'));
  const langPath = path.join(carpeta, '@tesseract.js-data/spa/4.0.0_best_int');
  return createWorker('spa', 1, { langPath, gzip: true, cachePath: path.join(os.tmpdir(), 'ocr-cache') });
}

async function main() {
  const carpeta = process.env.OCR_NODE;
  if (!carpeta) {
    console.log('Sin OCR_NODE: no hay motor de OCR en Node; prueba saltada.');
    return;
  }
  const { App } = cargarApp();
  const respuestas = leerRespuestas();
  const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-node-'));
  const motor = await crearMotor(carpeta);
  try {
    for (const caso of CASOS) {
      const imagenes = imagenesDe(caso, respuestas[caso].archivos, temporal);
      const paginas = [];
      for (const [i, imagen] of imagenes.entries()) {
        const { data } = await motor.recognize(imagen, {}, { text: true, blocks: true });
        paginas.push(
          App.lecturaPaginas.leer(data.text, HOY, { archivo: i + 1, pagina: 1, palabras: palabrasDe(data) }),
        );
      }
      const resultado = plano(App.lecturaCombinada.combinar(paginas, HOY));
      const { campos, vacios, ambar } = respuestas[caso];
      for (const [campo, valor] of Object.entries(campos)) {
        assert.equal(resultado.valores[campo], valor, `${caso}: «${campo}»`);
      }
      for (const campo of vacios)
        assert.equal(resultado.valores[campo], undefined, `${caso}: «${campo}» vacío`);
      for (const campo of ambar) assert.ok(resultado.notas[campo], `${caso}: «${campo}» en ámbar`);
      const cajas = plano(paginas[0].cajas);
      assert.ok(Object.keys(cajas).length > 0, `${caso}: la primera página trae las cajas de lo que leyó`);
      console.log(`· ${caso}: ${imagenes.length} imágenes, ${Object.keys(campos).length} campos correctos`);
    }
  } finally {
    await motor.terminate();
    fs.rmSync(temporal, { recursive: true, force: true });
  }
  console.log('Lectura con OCR en Node: todo correcto.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
