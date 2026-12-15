/**
 * Como cargar.js, pero con ExcelJS ya puesto en el contexto para probar lectura y escritura de Excel en Node.
 * ExcelJS necesita varios globales de Node (Buffer, temporizadores...) que un contexto vacío no tiene.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { cargar, RAIZ } = require('./cargar');

const GLOBALES_DE_NODE = {
  Buffer,
  Blob,
  setTimeout,
  clearTimeout,
  setImmediate,
  TextDecoder,
  TextEncoder,
  URL,
  process,
  Uint8Array,
  ArrayBuffer,
  Promise,
  crypto: globalThis.crypto,
};

/** Carga ExcelJS y después los archivos pedidos. Devuelve el contexto (con Kit, App y ExcelJS). */
function cargarConExcel(rutas) {
  const contexto = cargar([]);
  Object.assign(contexto, GLOBALES_DE_NODE);
  const lib = path.resolve(RAIZ, 'comun/lib/exceljs.min.js');
  vm.runInContext(fs.readFileSync(lib, 'utf8'), contexto, { filename: lib });
  for (const ruta of rutas) {
    const archivo = path.resolve(RAIZ, ruta);
    vm.runInContext(fs.readFileSync(archivo, 'utf8'), contexto, { filename: archivo });
  }
  return contexto;
}

/** Contenido de un archivo como ArrayBuffer (lo que da File.arrayBuffer() en el navegador). */
function leerComoBuffer(ruta) {
  const datos = fs.readFileSync(ruta);
  return datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.byteLength);
}

module.exports = { cargarConExcel, leerComoBuffer };
