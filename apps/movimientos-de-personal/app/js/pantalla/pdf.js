/**
 * App.pantalla.pdf — abre un PDF y pasa sus páginas a imagen (L-01) con pdf.js (app/lib/pdf/), para leerlas
 * como una foto más. Todo es local y funciona con doble clic (file://): la librería es un .js normal y el
 * worker viaja como texto dentro de otro .js, que aquí se convierte en un Blob y se arranca como worker
 * (la política de seguridad admite `blob:`), igual que el motor de lectura. Cada PDF abre su propio
 * worker y lo cierra al terminar. No se incluyen las fuentes estándar ni el WebAssembly de pdf.js: las
 * páginas con imágenes JPEG 2000 o JBIG2 pueden salir sin ellas (ver LICENCIAS.md).
 */
(function (raiz) {
  'use strict';

  const { crear } = raiz.Kit.pantalla;
  const { ayudas, imagenOcr } = raiz.App.pantalla;
  const { paginasPdf } = raiz.App;

  const RUTA = 'lib/pdf/';
  const SCRIPTS = ['pdf.min.js', 'pdf-worker.js'];
  const FONDO = '#ffffff';
  const SIN_AVISOS = 0; // verbosity: pdf.js no escribe en la consola
  const MENSAJE = Object.freeze({
    protegido: 'El PDF está protegido con contraseña: quítale la protección y vuelve a probar.',
    ilegible: 'No se ha podido abrir el PDF: está dañado o no es un PDF.',
    sinSoporte: 'Este navegador no puede abrir PDF en local.',
  });

  let preparado = null; // promesa de { urlDelWorker }, para cargar la librería una sola vez

  /** Carga la librería y deja el worker listo como URL en memoria. */
  function iniciar() {
    preparado ??= ayudas.cargarScripts(SCRIPTS.map((nombre) => RUTA + nombre)).then(
      () => {
        const urlDelWorker = ayudas.urlDeScript(raiz.PdfFuentes.worker);
        delete raiz.PdfFuentes; // el texto ya está en el Blob: no hace falta tenerlo dos veces
        return { urlDelWorker };
      },
      () => {
        preparado = null; // que se pueda volver a intentar
        throw new Error(MENSAJE.sinSoporte);
      },
    );
    return preparado;
  }

  /** La frase para la persona de un error al abrir el PDF. */
  function mensajeDeError(error) {
    return error?.name === 'PasswordException' ? MENSAJE.protegido : MENSAJE.ilegible;
  }

  /** Una página del PDF dibujada en un lienzo blanco al doble de resolución, como PNG. */
  async function dibujar(documento, numero) {
    const pagina = await documento.getPage(numero);
    const base = pagina.getViewport({ scale: 1 });
    const vista = pagina.getViewport({ scale: paginasPdf.escalaDe(base.width, base.height) });
    const lienzo = crear('canvas');
    lienzo.width = Math.ceil(vista.width);
    lienzo.height = Math.ceil(vista.height);
    const contexto = lienzo.getContext('2d');
    contexto.fillStyle = FONDO;
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    await pagina.render({ canvas: lienzo, canvasContext: contexto, viewport: vista }).promise;
    pagina.cleanup();
    return imagenOcr.aPng(lienzo);
  }

  /** El texto propio de la página `numero` (vacío en una escaneada), con un salto de línea donde pdf.js lo marca. */
  async function textoDe(documento, numero) {
    try {
      const pagina = await documento.getPage(numero);
      const { items } = await pagina.getTextContent();
      pagina.cleanup();
      return items.map((trozo) => trozo.str + (trozo.hasEOL ? '\n' : '')).join('');
    } catch {
      return ''; // sin texto no se puede juzgar: la página se lee
    }
  }

  /** Abre el documento con un worker propio, que `cerrar` termina. */
  async function abrirDocumento(archivo, urlDelWorker) {
    const { PDFWorker, getDocument } = raiz.PdfJs;
    const puerto = new Worker(urlDelWorker);
    const worker = new PDFWorker({ port: puerto, verbosity: SIN_AVISOS });
    const datos = new Uint8Array(await archivo.arrayBuffer());
    const tarea = getDocument({
      data: datos,
      worker,
      verbosity: SIN_AVISOS,
      isEvalSupported: false, // la política de seguridad no admite eval
      disableFontFace: true, // las letras se dibujan sin cargar fuentes por URL
      useWorkerFetch: false, // no hay nada que pedir: no se incluyen fuentes ni WebAssembly
      useWasm: false,
      disableWorkerRendering: true, // se dibuja aquí, sin el segundo worker de dibujo de pdf.js
    });
    const cerrar = async () => {
      await tarea.destroy();
      puerto.terminate();
    };
    try {
      return { documento: await tarea.promise, cerrar };
    } catch (error) {
      await cerrar();
      throw error;
    }
  }

  /**
   * Abre un PDF (un File).
   * @returns {Promise<{total: number, pagina: (numero: number) => Promise<Blob>,
   *   texto: (numero: number) => Promise<string>, cerrar: () => Promise<void>}>}
   *   `pagina(n)` (n desde 1) da la página como PNG; `texto(n)`, su texto propio (vacío si es una imagen);
   *   hay que llamar a `cerrar()` al terminar.
   * Rechaza con un Error cuyo mensaje es la frase para la persona.
   */
  async function abrir(archivo) {
    const { urlDelWorker } = await iniciar();
    try {
      const { documento, cerrar } = await abrirDocumento(archivo, urlDelWorker);
      return {
        total: documento.numPages,
        pagina: (numero) => dibujar(documento, numero),
        texto: (numero) => textoDe(documento, numero),
        cerrar,
      };
    } catch (error) {
      throw new Error(mensajeDeError(error));
    }
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.pdf = { abrir };
})(typeof window !== 'undefined' ? window : globalThis);
