/**
 * Arranca Chrome para las pruebas de pantalla, igual en todas las apps.
 * La ruta del navegador se puede cambiar con la variable CHROME_PATH.
 */
'use strict';

const { chromium } = require('playwright-core');

const CHROME_POR_DEFECTO = '/usr/bin/google-chrome';

function abrirNavegador(opciones = {}) {
  return chromium.launch({
    executablePath: process.env.CHROME_PATH || CHROME_POR_DEFECTO,
    headless: true,
    ...opciones,
  });
}

module.exports = { abrirNavegador };
