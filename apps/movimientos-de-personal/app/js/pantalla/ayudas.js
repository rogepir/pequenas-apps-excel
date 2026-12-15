/**
 * App.pantalla.ayudas — piezas que comparten las pantallas: el día de hoy, descargar un libro de Excel,
 * enseñar el resumen de lo que hay que revisar, decir mensajes cortos y cargar a demanda los archivos .js
 * grandes de la lectura de documentos (el motor de OCR y el de PDF) y convertirlos en workers en memoria.
 * Los avisos son elementos con role="status" que están siempre en la página (vacíos no ocupan sitio, ver
 * app.css): así el lector de pantalla anuncia su texto cuando cambia.
 */
(function (raiz) {
  'use strict';

  const { crear, rellenar, descargar } = raiz.Kit.pantalla;
  const { aBlob } = raiz.Kit.excelBrigada;

  /** Hoy en el calendario de la persona, como fecha UTC a medianoche (lo que usa todo el núcleo). */
  const hoy = () => raiz.Kit.fechas.desdeLocal(new Date());

  /** Carga un <script> de la propia app (la política de seguridad no admite otros) y espera a que termine. */
  function cargarScript(ruta) {
    return new Promise((resolver, rechazar) => {
      const elemento = document.createElement('script');
      elemento.src = ruta;
      elemento.onload = resolver;
      elemento.onerror = () => rechazar(new Error(`No se pudo cargar ${ruta}`));
      document.head.append(elemento);
    });
  }

  /** Carga varios <script> uno tras otro (el segundo puede necesitar al primero). */
  async function cargarScripts(rutas) {
    for (const ruta of rutas) await cargarScript(ruta);
  }

  /** Una URL temporal en memoria para un worker hecho con estos trozos de código (la política admite `blob:`). */
  const urlDeScript = (...partes) => URL.createObjectURL(new Blob(partes, { type: 'text/javascript' }));

  /** De texto en base64 a los bytes, sin fetch (desde file:// la política de seguridad no deja pedir nada). */
  const bytesDeBase64 = raiz.App.cifrado.deBase64;

  /** Un <option> con su valor y su texto. */
  function crearOpcion(valor, texto) {
    const opcion = crear('option', '', texto);
    opcion.value = valor;
    return opcion;
  }

  /** Descarga un libro de ExcelJS con ese nombre. */
  async function descargarLibro(libro, nombre) {
    descargar(await aBlob(libro), nombre);
  }

  /**
   * Cuadro de resumen tras generar un Excel: dice que se ha generado y lista lo que conviene revisar.
   * @param {HTMLElement} contenedor
   * @param {string} titulo
   * @param {{encabezado?: string, textos: string[]}[]} grupos  lo que hay que revisar, agrupado
   */
  function mostrarRevision(contenedor, titulo, grupos) {
    const hijos = [crear('p', 'informe-titulo', titulo)];
    const conAvisos = grupos.filter((grupo) => grupo.textos.length > 0);
    if (conAvisos.length === 0) {
      hijos.push(crear('p', 'informe-final', 'Todos los datos pasan su comprobación.'));
    } else {
      const lista = crear('ul', 'informe-lista');
      for (const grupo of conAvisos) {
        const elemento = crear('li');
        if (grupo.encabezado) elemento.append(crear('strong', '', `${grupo.encabezado}: `));
        elemento.append(grupo.textos.join(' · '));
        lista.append(elemento);
      }
      hijos.push(lista);
    }
    contenedor.classList.remove('informe-error');
    rellenar(contenedor, hijos);
  }

  /** Descarga un libro de Excel y enseña debajo el resumen de lo que hay que revisar. */
  async function entregarLibro({
    libro,
    nombre,
    contenedor,
    grupos,
    titulo = `Se ha descargado ${nombre}.`,
  }) {
    try {
      await descargarLibro(libro, nombre);
    } catch {
      decir(contenedor, 'No se ha podido generar el Excel. Inténtalo de nuevo.', true);
      return;
    }
    mostrarRevision(contenedor, titulo, grupos);
  }

  /** Pone un mensaje corto en un aviso (vacío, no se ve); los errores se marcan en rojo. */
  function decir(elemento, texto, esError = false) {
    elemento.textContent = texto;
    elemento.classList.toggle('informe-error', esError);
  }

  /** Quita lo que había en un aviso o resumen. */
  const callar = (elemento) => decir(elemento, '');

  /** Los avisos de App.armado como frases «Etiqueta: mensaje». */
  const frases = (avisos) => avisos.map((aviso) => `${aviso.etiqueta}: ${aviso.mensaje}`);

  /** La fecha escrita en un campo de texto, o la de hoy si no se entiende. */
  function leerFechaOHoy(texto) {
    return raiz.App.fechas.leer(texto).valor ?? hoy();
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.ayudas = {
    hoy,
    cargarScript,
    cargarScripts,
    urlDeScript,
    bytesDeBase64,
    crearOpcion,
    entregarLibro,
    decir,
    callar,
    frases,
    leerFechaOHoy,
  };
})(typeof window !== 'undefined' ? window : globalThis);
