# Licencias y tamaños de `lib/pdf/`

Lector de PDF que funciona en el propio navegador, sin red. Todo lo de esta carpeta es de terceros y **no se
edita a mano**: lo genera `herramientas/preparar_pdf.py` desde una instalación de npm hecha fuera del
repositorio (`npm install pdfjs-dist`).

| Archivo             | Qué es                                                | Origen y versión                                        | Licencia   |         Tamaño |
| ------------------- | ----------------------------------------------------- | ------------------------------------------------------- | ---------- | -------------: |
| `pdf.min.js`        | La librería (API en `window.PdfJs`: `getDocument`, …) | `pdfjs-dist` 6.5.438, `legacy/build/pdf.min.mjs`        | Apache-2.0 |    538 502 bytes |
| `pdf-worker.js`     | El worker, guardado como texto (ver abajo)            | `pdfjs-dist` 6.5.438, `legacy/build/pdf.worker.min.mjs` | Apache-2.0 |  1 361 701 bytes |
| `LICENSE-pdfjs.txt` | Texto de la licencia Apache-2.0 de pdf.js             | `pdfjs-dist` 6.5.438, `LICENSE`                         | Apache-2.0 |     10 174 bytes |

Total: unos 1,9 MB. Se usa la versión «legacy» (la misma API, para navegadores algo más antiguos).

## Por qué dos archivos `.js` y no los `.mjs` originales

pdf.js se publica como módulos ES (`.mjs`), que Chrome no carga desde `file://` (doble clic). El generador hace
dos cambios mecánicos y comprueba que el paquete tiene la forma esperada (si una versión futura cambia, se
detiene en vez de seguir a ciegas):

- **Librería**: se quita el `export{…}` final y se deja en `window.PdfJs`, dentro de una función que se ejecuta
  sola. `import.meta.url` (solo lo usa el código de Node y la carga de WebAssembly) pasa a ser una cadena vacía.
- **Worker**: se guarda como texto (`window.PdfFuentes.worker`) sin su `export`, con `import.meta.url` cambiado
  por `self.location.href`. La app (`js/pantalla/pdf.js`, con las ayudas de `ayudas.js` que ya usa el OCR) crea
  un `Blob` y lo arranca como worker **normal**. Un worker de módulo creado desde un `Blob` no arranca en una
  página abierta como archivo y falla sin mensaje.

El resto de cada pieza es el del archivo original, con su aviso de licencia de Mozilla al principio.

## Qué no se incluye (y qué límite tiene)

No se copian las fuentes estándar, los CMaps ni los WebAssembly de JPEG 2000 y JBIG2 que trae el paquete
(juntos pesan varios MB). El documento se abre con `isEvalSupported: false`, `disableFontFace: true`,
`useWorkerFetch: false` y `useWasm: false`, y con `disableWorkerRendering: true` (la página se pinta en el hilo
principal; con el worker de dibujo de la versión 6 la lectura se quedaba esperando). En la práctica:

- Un PDF escaneado (una foto por página, lo habitual en papeles de personal) se lee igual.
- Un PDF con imágenes JPEG 2000 o JBIG2 puede salir en blanco, y uno con tipografías sin incrustar usa las del
  sistema. Si la página sale en blanco, la lectura no encuentra datos en ella.

## Seguridad

La app no ejecuta JavaScript de los PDF (`isEvalSupported: false`), no abre enlaces ni formularios del PDF y no
pide nada a la red. El PDF solo se lee en memoria y se descarta al quitar las fotos o salir de la página.
