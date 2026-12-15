/**
 * Ayuda común de las pruebas: carga en Node el núcleo de la app (y las partes del kit que usa) en el
 * mismo orden que index.html, y le da las piezas del navegador que necesita (Web Crypto, base64, ExcelJS).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { cargar, RAIZ } = require('../../../comun/pruebas/cargar');

const NUCLEO = [
  'constantes',
  'fechas',
  'identificadores',
  'parecido',
  'direccion',
  'campos',
  'validacion',
  'especificacion',
  'observaciones',
  'finiquito',
  'armado',
  'texto-ocr',
  'renglones',
  'caducidad',
  'paises',
  'nacionalidades',
  'mrz-lineas',
  'mrz-formatos',
  'mrz-datos',
  'mrz-repara',
  'mrz',
  'nombres-mrz',
  'buscadores',
  'buscadores-anverso',
  'clasificador-tipos',
  'clasificador-texto',
  'clasificador-acumulador',
  'clasificador-senales',
  'clasificador-senales-papeles',
  'clasificador',
  'lectura-nombres',
  'lectura-campos',
  'lectura-permiso',
  'lectura-extranjeria',
  'lectura-papeles',
  'cajas',
  'cotejo',
  'geografia-tabla',
  'geografia',
  'callejero-via',
  'callejero',
  'domicilio-bloque',
  'domicilio',
  'lectura-paginas',
  'identidad-documento',
  'identidad',
  'lectura-avisos',
  'lectura-combinada',
  'orientacion',
  'inclinacion',
  'trabajadores',
  'cifrado',
  'almacen-cifrado',
  'formulas-excel',
  'excel-listas',
  'excel-avisos',
  'excel-comun',
  'ronda-columnas',
  'excel-ronda',
  'excel-ficha',
  'excel-finiquito',
];
const APP = 'apps/movimientos-de-personal/app/js';
const RUTAS = [
  'comun/js/texto.js',
  'comun/js/fechas.js',
  'comun/js/excel-brigada.js',
  `${APP}/datos-demo.js`,
  `${APP}/../lib/geo/codigos-postales.js`,
  `${APP}/../lib/geo/callejero-demo.js`,
  ...NUCLEO.map((nombre) => `${APP}/nucleo/${nombre}.js`),
];

/** Contexto con window.Kit y window.App cargados. */
function cargarApp() {
  const contexto = cargar(RUTAS);
  Object.assign(contexto, {
    ExcelJS: require(path.join(RAIZ, 'comun/lib/exceljs.min.js')),
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
  });
  return contexto;
}

/** Fecha UTC a medianoche a partir de «dd/mm/aaaa». */
function fecha(texto) {
  const [dia, mes, anio] = texto.split('/').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia));
}

const DOCUMENTOS = path.join(RAIZ, 'apps/movimientos-de-personal/demo/documentos');

/** Lo que dice demo/documentos/RESPUESTAS.md de cada caso: { archivos, campos, vacios } por nombre de caso. */
function leerRespuestas() {
  const texto = fs.readFileSync(path.join(DOCUMENTOS, 'RESPUESTAS.md'), 'utf8');
  const casos = {};
  for (const bloque of texto.split(/^## /m).slice(1)) {
    const nombre = bloque.split('\n')[0].trim();
    const archivos = [...bloque.matchAll(/^\| `([^`]+\.(?:png|pdf))` +\| [^|]+\|$/gm)].map(
      ([, archivo]) => archivo,
    );
    const campos = [...bloque.matchAll(/^\| `([a-zA-Z]+)` +\| ([^|]*?) *\| [^|]+\|$/gm)];
    const vacios = [...(bloque.match(/^No debe rellenar: (.+)\.$/m)?.[1] ?? '').matchAll(/`([^`]+)`/g)];
    const ambar = [...(bloque.match(/^Debe quedar en ámbar: (.+)\.$/m)?.[1] ?? '').matchAll(/`([^`]+)`/g)];
    casos[nombre] = {
      archivos,
      ambar: ambar.map(([, clave]) => clave),
      campos: Object.fromEntries(campos.map(([, clave, valor]) => [clave, valor])),
      vacios: vacios.map(([, clave]) => clave),
    };
  }
  return casos;
}

/**
 * Copia con objetos y listas «de este mundo»: lo que sale del núcleo se crea dentro de un contexto de
 * vm, con otros prototipos, y assert.deepEqual estricto los vería distintos aunque tengan el mismo contenido.
 */
const plano = (valor) => JSON.parse(JSON.stringify(valor));

module.exports = { cargarApp, fecha, plano, leerRespuestas, DOCUMENTOS, RAIZ };
