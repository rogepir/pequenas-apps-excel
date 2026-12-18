'use strict';

/**
 * Prueba de pantalla de una hoja con varios documentos con Chrome real: las dos caras del documento de identidad
 * de demo/documentos/caso-1-limpio escaneadas lado a lado en una sola hoja se leen cada una por su cuenta (una fila
 * por cara, «parte 1 de 2»), con los datos que dice RESPUESTAS.md, y una hoja con una sola cara se queda en una fila.
 * La hoja se crea al empezar con Pillow (no se escribe nada en demo/).
 *
 *   node apps/movimientos-de-personal/pruebas/pantalla-hoja.prueba.js      (desde la raíz del repositorio)
 */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DOCUMENTOS, leerRespuestas } = require('./ayuda');
const { abrirNavegador } = require('../../../comun/pruebas/navegador');
const { vigilancia, esperarLectura, valorDe } = require('./ayuda-pantalla');

const CASO = 'caso-1-limpio';
const DATOS_DE_IDENTIDAD = [
  'apellidos',
  'nombre',
  'dni',
  'nacimiento',
  'domicilio',
  'cp',
  'poblacion',
  'provincia',
];
const { problemas, nuevaPagina } = vigilancia();
const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'hoja-prueba-'));

// Una hoja en blanco con las caras puestas lado a lado (o una sola), con un hueco grande entre ellas.
const PEGAR_CARAS = `
import sys
from PIL import Image
salida, *caras = sys.argv[1:]
imagenes = [Image.open(c).convert('RGB') for c in caras]
ancho = sum(i.width for i in imagenes) + 300 * (len(imagenes) + 1)
hoja = Image.new('RGB', (ancho, imagenes[0].height + 400), 'white')
x = 300
for i in imagenes:
    hoja.paste(i, (x, 200))
    x += i.width + 300
hoja.save(salida)
`;

function crearHoja(nombre, caras) {
  const salida = path.join(carpeta, nombre);
  const rutas = caras.map((cara) => path.join(DOCUMENTOS, CASO, cara));
  const resultado = spawnSync('python3', ['-c', PEGAR_CARAS, salida, ...rutas], { encoding: 'utf8' });
  assert.equal(resultado.status, 0, `no se pudo crear ${nombre}: ${resultado.stderr}`);
  return salida;
}

const filas = (pagina) => pagina.locator('#lectura-paginas > li').allTextContents();

async function pruebaDosCaras(navegador) {
  const hoja = crearHoja('dos-caras.png', ['identidad-anverso.png', 'identidad-reverso.png']);
  const pagina = await nuevaPagina(navegador, 'hoja-dos-caras');
  await pagina.setInputFiles('#lectura-archivos', hoja);
  await esperarLectura(pagina, 2);
  const textos = await filas(pagina);
  assert.match(textos[0], /dos-caras\.png · parte 1 de 2.*Documento de identidad/);
  assert.match(textos[1], /dos-caras\.png · parte 2 de 2.*Documento de identidad/);
  const { campos } = leerRespuestas()[CASO];
  for (const clave of DATOS_DE_IDENTIDAD.filter((c) => c in campos)) {
    assert.equal(
      (await valorDe(pagina, clave)).replace(/\s/g, ''),
      campos[clave].replace(/\s/g, ''),
      `«${clave}» leído de la hoja partida`,
    );
  }
  await pagina.close();
}

async function pruebaUnaCara(navegador) {
  const hoja = crearHoja('una-cara.png', ['identidad-anverso.png']);
  const pagina = await nuevaPagina(navegador, 'hoja-una-cara');
  await pagina.setInputFiles('#lectura-archivos', hoja);
  await esperarLectura(pagina, 1);
  assert.doesNotMatch((await filas(pagina))[0], /parte 1 de/);
  await pagina.close();
}

async function main() {
  const navegador = await abrirNavegador();
  try {
    for (const prueba of [pruebaDosCaras, pruebaUnaCara]) {
      console.log(`· ${prueba.name}`);
      await prueba(navegador);
    }
  } finally {
    await navegador.close();
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
  assert.deepEqual(problemas, [], `Problemas en consola o red:\n${problemas.join('\n')}`);
  console.log('Pantalla de hoja con varios documentos: todo correcto.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
