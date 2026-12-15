# Licencias y tamaños de `lib/ocr/`

Motor de lectura de documentos (OCR) que funciona en el propio navegador, sin red. Todo lo de esta carpeta es
de terceros y **no se edita a mano**: lo copia `herramientas/preparar_ocr.py` desde una instalación de npm hecha
fuera del repositorio (`npm install tesseract.js @tesseract.js-data/spa`).

| Archivo                | Qué es                                                                  | Origen y versión                            | Licencia   |        Tamaño |
| ---------------------- | ----------------------------------------------------------------------- | ------------------------------------------- | ---------- | ------------: |
| `tesseract.min.js`     | La librería (API: `createWorker`, `recognize`)                          | `tesseract.js` 7.0.0, `dist/tesseract.min.js` | Apache-2.0 |  62 961 bytes |
| `ocr-worker.js`        | El worker, guardado como texto (ver abajo)                              | `tesseract.js` 7.0.0, `dist/worker.min.js`  | Apache-2.0 | 113 272 bytes |
| `ocr-nucleo.js`        | El motor Tesseract compilado a WebAssembly (variante SIMD, solo LSTM)   | `tesseract.js-core` 7.0.0                   | Apache-2.0 | 3 901 051 bytes |
| `ocr-idioma-spa.js`    | Datos del idioma español (`tessdata_best`, enteros, comprimidos)        | `@tesseract.js-data/spa`, `4.0.0_best_int`  | Apache-2.0 | 2 800 465 bytes |
| `LICENSE-tesseract.txt` | Texto de la licencia Apache-2.0 de tesseract.js-core                   | `tesseract.js-core` 7.0.0                   | Apache-2.0 |  11 358 bytes |

Total: unos 6,9 MB. Solo se carga el idioma español (la MRZ usa letras sin tildes y se lee bien con él).

## Por qué el worker, el núcleo y el idioma son archivos `.js` con texto dentro

Al abrir la página con doble clic (`file://`) el navegador no deja cargar un worker, un `.wasm` ni un archivo de
idioma con `fetch` o `importScripts`. Por eso `preparar_ocr.py` guarda cada pieza como una cadena de texto
(`window.OcrFuentes.worker`, `.nucleo` e `.idioma`, esta última en base64) dentro de un `.js` normal que sí se
puede cargar con `<script>`. La app (`js/pantalla/motor-ocr.js`) los carga al pedir la primera lectura, crea un
`Blob` con el núcleo y el worker y se lo da al motor. El contenido de cada pieza es el del archivo original.

## Un ajuste en el worker, hecho al arrancar

La versión 7.0.0 del worker, al recibir el idioma ya cargado en memoria, lee `l.data` donde debería leer
`l.code` y falla. `motor-ocr.js` cambia en tiempo de ejecución esa única expresión
(`"string"==typeof t?t:t.data` por `"string"==typeof t?t:t.code`) y comprueba que aparece exactamente una vez;
si una versión futura del worker cambia, la lectura se detiene con un error en vez de seguir a ciegas. Los
archivos de esta carpeta no se modifican.

## Código de terceros dentro de los archivos minimizados

Según los avisos que lleva el propio paquete (`worker.min.js.LICENSE.txt` y `tesseract.min.js.LICENSE.txt`):
`buffer` (MIT, Feross Aboukhadijeh), `ieee754` (BSD-3-Clause, Feross Aboukhadijeh), `regenerator-runtime`
(MIT, Facebook, Inc.) y `zlib.js` (MIT, imaya). Por las dependencias declaradas en el `package.json` de
tesseract.js 7.0.0, el paquete incluye además `bmp-js` (MIT), `idb-keyval` (Apache-2.0), `is-url` (MIT) y
`wasm-feature-detect` (Apache-2.0).

## Navegadores

El núcleo usa instrucciones SIMD de WebAssembly: Chrome 91, Firefox 89 y Safari 16.4 o posteriores. En uno más
antiguo la lectura no arranca y la pantalla lo dice; el resto de la app funciona igual.
