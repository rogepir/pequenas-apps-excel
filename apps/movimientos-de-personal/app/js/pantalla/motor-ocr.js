/**
 * App.pantalla.motorOcr — el motor de lectura (tesseract.js, en app/lib/ocr/). Todo es local: el worker, el
 * núcleo WASM y el idioma están en la carpeta de la app y nada se pide a internet.
 *
 * Funciona con doble clic (file://): desde un archivo el navegador no deja cargar un worker ni un .wasm con
 * fetch, así que lib/ocr/ guarda esas piezas como texto dentro de archivos .js normales (ver
 * herramientas/preparar_ocr.py). Aquí se cargan al pedir la primera lectura, se convierten en Blob y se las
 * damos al motor. Si aun así no arranca, se avisa con una frase (y, en file://, de que sirve `http.server`).
 */
(function (raiz) {
  'use strict';

  const { ayudas } = raiz.App.pantalla;

  const RUTA = 'lib/ocr/';
  const SCRIPTS = ['tesseract.min.js', 'ocr-worker.js', 'ocr-nucleo.js', 'ocr-idioma-spa.js'];
  const IDIOMA = 'spa';
  const UN_SOLO_WORKER = 1;
  // La expresión del worker 7.0.0 que dice cómo se llama cada idioma al arrancar (ver `parchearWorker`).
  const NOMBRE_DE_IDIOMA_ORIGINAL = '"string"==typeof t?t:t.data';
  const NOMBRE_DE_IDIOMA_CORREGIDO = '"string"==typeof t?t:t.code';

  const MENSAJE = Object.freeze({
    sinSoporte: 'Este navegador no puede leer documentos en local (le faltan workers o WebAssembly).',
    desdeArchivo:
      'La lectura no ha podido arrancar con la página abierta como archivo: sirve la carpeta con «python3 -m http.server» (ver el README) y ábrela desde http://localhost:8000.',
    general: 'La lectura de documentos no ha podido arrancar. Recarga la página e inténtalo de nuevo.',
  });

  let preparado = null; // promesa del worker, para arrancarlo una sola vez
  let oyenteDeProgreso = () => {};

  const hayWorkers = () =>
    typeof Worker === 'function' &&
    typeof WebAssembly === 'object' &&
    typeof createImageBitmap === 'function';

  /**
   * Corrige un fallo del worker de tesseract.js 7.0.0 (sin tocar el archivo de lib/ocr/). Con el idioma ya en
   * memoria, como { code, data }, el worker nombra el idioma con `data` (los bytes) en vez de con `code` («spa»)
   * y no encuentra el idioma. Dejar el idioma en un archivo aparte no es opción: desde file:// el navegador no
   * deja pedirlo. Se cambia esa única expresión y se rechaza el worker si no sale exactamente una vez, para que
   * una versión futura no se parchee a ciegas.
   * @param {string} fuente  el texto del worker
   * @returns {string} el texto corregido
   */
  function parchearWorker(fuente) {
    if (fuente.split(NOMBRE_DE_IDIOMA_ORIGINAL).length !== 2)
      throw new Error('El worker del motor no es el esperado');
    return fuente.replace(NOMBRE_DE_IDIOMA_ORIGINAL, NOMBRE_DE_IDIOMA_CORREGIDO);
  }

  /** El worker del motor con su núcleo delante, como una URL temporal en memoria. */
  function urlDelWorker(fuentes) {
    return ayudas.urlDeScript(fuentes.nucleo, '\n;', parchearWorker(fuentes.worker));
  }

  async function crearWorker() {
    await ayudas.cargarScripts(SCRIPTS.map((nombre) => RUTA + nombre));
    const fuentes = raiz.OcrFuentes;
    const url = urlDelWorker(fuentes);
    try {
      return await raiz.Tesseract.createWorker(
        [{ code: IDIOMA, data: ayudas.bytesDeBase64(fuentes.idioma) }],
        UN_SOLO_WORKER,
        {
          workerPath: url,
          workerBlobURL: false,
          cacheMethod: 'none',
          logger: (mensaje) => oyenteDeProgreso(mensaje),
        },
      );
    } finally {
      URL.revokeObjectURL(url);
      delete raiz.OcrFuentes; // los textos del motor ya están en el worker: no hace falta tenerlos dos veces
    }
  }

  /** Frase para decir por qué no arrancó el motor. */
  function mensajeDeError() {
    return raiz.location.protocol === 'file:' ? MENSAJE.desdeArchivo : MENSAJE.general;
  }

  /** Arranca el motor (solo la primera vez). Rechaza con un Error cuyo mensaje es la frase para la persona. */
  function iniciar() {
    if (!hayWorkers()) return Promise.reject(new Error(MENSAJE.sinSoporte));
    if (!preparado) {
      preparado = crearWorker().catch(() => {
        preparado = null;
        throw new Error(mensajeDeError());
      });
    }
    return preparado;
  }

  /** Las palabras que reconoció el motor, en orden de lectura, cada una con su caja en la imagen. */
  function palabrasDe(bloques) {
    return (bloques ?? [])
      .flatMap((bloque) => bloque.paragraphs)
      .flatMap((parrafo) => parrafo.lines)
      .flatMap((linea) => linea.words)
      .map((palabra) => ({ texto: palabra.text, caja: palabra.bbox, confianza: palabra.confidence }));
  }

  /**
   * Lee una imagen (Blob). `alProgreso(0..1)` se llama mientras reconoce.
   * @returns {Promise<{texto: string, confianza: number, palabras: {texto: string, caja: object, confianza: number}[]}>}
   */
  async function leer(imagen, alProgreso = () => {}) {
    const worker = await iniciar();
    oyenteDeProgreso = (mensaje) => {
      if (mensaje.status === 'recognizing text') alProgreso(mensaje.progress);
    };
    try {
      const { data } = await worker.recognize(imagen, {}, { blocks: true });
      return { texto: data.text, confianza: data.confidence, palabras: palabrasDe(data.blocks) };
    } finally {
      oyenteDeProgreso = () => {};
    }
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.motorOcr = { iniciar, leer, hayWorkers, parchearWorker };
})(typeof window !== 'undefined' ? window : globalThis);
