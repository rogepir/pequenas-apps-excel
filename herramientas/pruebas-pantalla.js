/**
 * Lanza una tras otra las pruebas de pantalla de todas las apps (apps/<app>/pruebas/pantalla*.prueba.js)
 * y termina con error si alguna falla.
 */
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.resolve(__dirname, '..');
const APPS = path.join(RAIZ, 'apps');

const pruebas = fs
  .readdirSync(APPS)
  .flatMap((app) => {
    const carpeta = path.join(APPS, app, 'pruebas');
    if (!fs.existsSync(carpeta)) return [];
    return fs
      .readdirSync(carpeta)
      .filter((nombre) => /^pantalla.*\.prueba\.js$/.test(nombre))
      .map((nombre) => path.join(carpeta, nombre));
  })
  .sort();

let fallos = 0;
for (const prueba of pruebas) {
  const nombre = path.relative(RAIZ, prueba);
  const resultado = spawnSync(process.execPath, [prueba], { cwd: RAIZ, stdio: 'inherit' });
  const bien = resultado.status === 0;
  if (!bien) fallos++;
  console.log(`${bien ? '✓' : '✗'} ${nombre}`);
}
console.log(fallos ? `${fallos} prueba(s) de pantalla con fallos.` : 'Todas las pruebas de pantalla pasan.');
process.exitCode = fallos ? 1 : 0;
