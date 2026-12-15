/**
 * App.pantalla.lecturaDemo — los documentos de muestra del botón «Probar con documentos de demo». La lista de
 * casos viaja con la página (js/datos-demo-casos.js); las imágenes (unos 5 MB en base64, en lib/demo/) solo
 * se cargan al pulsar el botón. Con doble clic no se puede pedir un archivo con fetch, de ahí que sean un .js.
 */
(function (raiz) {
  'use strict';

  const { ayudas } = raiz.App.pantalla;

  const RUTA_IMAGENES = 'lib/demo/datos-demo-documentos.js';
  const TIPO_SIN_DECIR = 'image/png';
  const TIPO_DE_DATOS = /^data:([^;,]+)[;,]/;

  let cargadas = null; // promesa de las imágenes, para pedirlas una sola vez

  /** Carga (la primera vez) el archivo con las imágenes de muestra. */
  function cargarImagenes() {
    if (raiz.App.documentosDemo) return Promise.resolve(raiz.App.documentosDemo);
    cargadas ??= ayudas.cargarScript(RUTA_IMAGENES).then(
      () => raiz.App.documentosDemo,
      () => {
        cargadas = null; // que se pueda volver a intentar
        throw new Error('No se han podido cargar los documentos de demo.');
      },
    );
    return cargadas;
  }

  /** De «data:image/png;base64,…» (o «data:application/pdf;…») a un archivo en memoria, como si la persona lo hubiera elegido. */
  function comoArchivo({ nombre, datos }) {
    const bytes = ayudas.bytesDeBase64(datos.slice(datos.indexOf(',') + 1));
    return new File([bytes], nombre, { type: datos.match(TIPO_DE_DATOS)?.[1] ?? TIPO_SIN_DECIR });
  }

  /** Los archivos de un caso de demo (p. ej. «caso-1-limpio»). */
  async function archivosDe(caso) {
    const demo = (await cargarImagenes()).find((candidato) => candidato.caso === caso);
    if (!demo) throw new Error('No existe ese caso de demo.');
    return demo.archivos.map(comoArchivo);
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaDemo = { archivosDe };
})(typeof window !== 'undefined' ? window : globalThis);
