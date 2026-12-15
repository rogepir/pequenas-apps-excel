'use strict';

const js = require('@eslint/js');
const globals = require('globals');

// Globales que los scripts clásicos de ventas-y-comandas se reparten entre sí (se rellena tras el primer análisis)
const globalesVentas = {
  BR: 'writable',
  COC: 'writable',
  LIM: 'writable',
  PAG: 'writable',
  CON: 'writable',
  CAL: 'writable',
  ALMACEN: 'writable',
  ESM: 'writable',
  PASOS: 'writable',
  VEN: 'writable',
  HIS: 'writable',
  DLG: 'writable',
  CMP: 'writable',
  XLSX: 'writable',
  XLSX_DEMANDA: 'writable',
  XLSXW: 'writable',
  COR: 'writable',
  CONV: 'writable',
  ZIP: 'writable',
  EXP: 'writable',
  XIO: 'writable',
  HOJAS: 'writable',
  GRAF: 'writable',
  COMUN: 'writable',
  XPATCH: 'writable',
};

module.exports = [
  { ignores: ['**/lib/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['comun/js/**/*.js', 'apps/*/app/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ExcelJS: 'readonly' },
    },
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: ['error', 'always'],
      'no-implied-eval': 'error',
      'no-eval': 'error',
      'no-new-func': 'error',
      complexity: ['warn', 12],
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Usa Kit.pantalla.crear o textContent.' },
        { property: 'outerHTML', message: 'Usa Kit.pantalla.crear o textContent.' },
      ],
    },
  },
  {
    files: ['**/pruebas/**/*.js', 'eslint.config.js', 'herramientas/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // cartel-de-raciones: código del autor en scripts clásicos de navegador que comparten globales (BR, ROTACIO, CARTEL...)
    files: ['apps/cartel-de-raciones/**/*.js'],
    ignores: [
      'apps/cartel-de-raciones/pruebas/ejecutar-pruebas.js',
      'apps/cartel-de-raciones/herramientas/**',
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        BR: 'writable',
        ROTACIO: 'writable',
        RACIONS: 'writable',
        CARTEL: 'writable',
        CARTEL_SVG: 'writable',
        CARTEL_FONDO: 'readonly',
        GRAMATGES: 'readonly',
        POPPINS_METRICAS: 'readonly',
        PASOS: 'readonly',
        XLSX_DEMANDA: 'readonly',
      },
    },
  },
  {
    // ventas-y-comandas: código del autor en scripts clásicos de navegador que comparten globales (BR, COMUN, VEN...)
    files: ['apps/ventas-y-comandas/**/*.js'],
    ignores: ['apps/ventas-y-comandas/pruebas/*.prueba.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globalesVentas },
    },
    rules: {
      'no-var': 'off',
      'prefer-const': 'off',
      complexity: 'off',
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      // El código limpia a propósito caracteres de control y espacios raros de los Excel de entrada
      'no-control-regex': 'off',
      'no-irregular-whitespace': 'off',
      'no-useless-escape': 'off',
      'no-unused-vars': ['error', { caughtErrors: 'none' }],
    },
  },
  {
    files: ['apps/ventas-y-comandas/pruebas/*.prueba.js', 'apps/ventas-y-comandas/herramientas/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // escandallos: código del autor en scripts clásicos de navegador que comparten globales (BR, CALC, TARIFA...).
    // DLG es el objeto de diálogos de modulos/dialogos.js, que no está en esta copia.
    files: ['apps/escandallos/**/*.js'],
    ignores: ['apps/escandallos/pruebas/*.test.js', 'apps/escandallos/herramientas/**'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        BR: 'writable',
        CALC: 'writable',
        LIM: 'writable',
        UNI: 'writable',
        TIQ: 'writable',
        TARIFA: 'writable',
        TARIFA_ALM: 'writable',
        ALM: 'writable',
        CHK: 'writable',
        GUARD: 'writable',
        AJ: 'writable',
        HIST: 'writable',
        EXC: 'writable',
        XLSXW: 'writable',
        ZIP: 'writable',
        TV: 'writable',
        ACT: 'writable',
        ACX: 'writable',
        ACT_SEL: 'writable',
        BUSCADOR: 'writable',
        FOCO: 'writable',
        ANUNCIAR: 'writable',
        PASOS: 'writable',
        DLG: 'writable',
        XLSX: 'readonly',
        XLSX_DEMANDA: 'writable',
        DATOS_PRUEBA: 'readonly',
        ACTP: 'writable',
      },
    },
    rules: {
      'no-var': 'off',
      'prefer-const': 'off',
      complexity: 'off',
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      // El código limpia a propósito caracteres de control y espacios raros de los Excel de entrada
      'no-control-regex': 'off',
      'no-irregular-whitespace': 'off',
      'no-useless-escape': 'off',
      'no-unused-vars': ['error', { caughtErrors: 'none' }],
    },
  },
  {
    files: ['apps/escandallos/pruebas/*.test.js', 'apps/escandallos/herramientas/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // fichas-tecnicas: React + Vite en módulos ES (JSX incluido). No hay plugin de React: los componentes importados
    // cuentan como usados por su nombre en mayúscula.
    files: ['apps/fichas-tecnicas/**/*.{js,jsx,mjs}'],
    ignores: ['apps/fichas-tecnicas/demo-web/**', 'apps/fichas-tecnicas/pruebas/ejecutar-pruebas.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.serviceworker },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z]', caughtErrors: 'none' }],
      complexity: 'off',
      'max-lines-per-function': 'off',
    },
  },
  {
    files: ['apps/fichas-tecnicas/pruebas/ejecutar-pruebas.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    // Las pruebas de pantalla pasan funciones al navegador (page.evaluate): usan globales de los dos lados.
    files: ['apps/movimientos-de-personal/pruebas/pantalla*.prueba.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.browser },
    },
  },
];
