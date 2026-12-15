/**
 * Carga en Node los archivos del navegador (que se cuelgan de window.Kit / window.App)
 * para poder probar las funciones puras sin abrir ninguna página.
 *
 *   const { Kit, App } = cargar(['comun/js/texto.js', 'apps/x/app/js/nucleo/calculo.js']);
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.resolve(__dirname, '..', '..');

/** `globales` son variables que el código del navegador espera tener (por ejemplo, un `localStorage` falso). */
function cargar(rutas, globales = {}) {
  const contexto = vm.createContext({ console, Intl, Date, Math, JSON, ...globales });
  contexto.window = contexto;
  contexto.globalThis = contexto;
  for (const ruta of rutas) {
    const archivo = path.resolve(RAIZ, ruta);
    vm.runInContext(fs.readFileSync(archivo, 'utf8'), contexto, { filename: archivo });
  }
  return contexto;
}

module.exports = { cargar, RAIZ };
