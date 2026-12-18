/**
 * App.pantalla.lectura — «Rellenar desde fotos de documentos» en la pantalla de Alta: zona para soltar fotos
 * y PDF, una fila por foto o página con su avance, el tipo detectado y el progreso de toda la tanda, con botón
 * para cancelar. Al terminar cada página junta lo leído de todas y lo escribe en el formulario marcado como
 * «leído del documento», con el recorte de la foto de donde salió cada dato. Las fotos, las páginas y los
 * recortes solo existen en memoria mientras se ven en pantalla: nunca se guardan (ni en el navegador ni en el
 * guardado cifrado) ni salen del equipo.
 */
(function (raiz) {
  'use strict';

  const { porId, rellenar } = raiz.Kit.pantalla;
  const { entradaLectura, paginasPdf } = raiz.App;
  const {
    motorOcr,
    lecturaDemo,
    lecturaFilas,
    lecturaContexto,
    lecturaPagina,
    lecturaResultado,
    lecturaTanda,
    lecturaZona,
    pdf,
    ayudas,
  } = raiz.App.pantalla;
  const { ESTADO } = lecturaFilas;
  const { contextoDe, fraseDeLectura, FRASE_OMITIDA } = lecturaContexto;

  const MENSAJE = Object.freeze({
    abriendoPdf: 'Abriendo el PDF…',
    dibujando: 'Pasando la página a imagen…',
    noDibuja: 'No se ha podido pasar la página del PDF a imagen.',
    sinSitio: 'No cabe ninguna página más en la tanda: quita las fotos antes de añadir más.',
    cancelada: 'Lectura cancelada.',
    avisoCancelada: 'Lectura cancelada. Lo que ya se había leído se queda en el formulario.',
  });

  let paginas = []; // { id, nombre, archivo, fuente, url, estado, tipo, mensaje, lectura, palabras, imagen, cancelada, elementos }
  let entrada = { archivos: 0, bytes: 0 }; // lo que hay ya en la tanda (para sus límites)
  let avisosDeEntrada = [];
  let contexto = null; // { formulario, vaciarFormulario }

  // --- Filas -------------------------------------------------------------------------------------

  /**
   * Una fila nueva en la lista (antes de `antesDe` o después de `despuesDe`, si se dan); `fuente` es la foto si ya
   * se tiene y `ubicacion` { archivo, pagina } de dónde viene (cuentan desde 1).
   */
  function nueva(archivo, nombre, ubicacion, { fuente = null, antesDe = null, despuesDe = null } = {}) {
    const pagina = {
      archivo,
      nombre,
      ubicacion,
      estado: ESTADO.LEYENDO,
      tipo: '',
      mensaje: '',
      cancelada: false,
    };
    pagina.elementos = lecturaFilas.crearFila(pagina);
    if (fuente) ponerFuente(pagina, fuente);
    paginas.splice(despuesDe ? paginas.indexOf(despuesDe) + 1 : paginas.length, 0, pagina);
    if (despuesDe) despuesDe.elementos.elemento.after(pagina.elementos.elemento);
    else if (antesDe) antesDe.elementos.elemento.before(pagina.elementos.elemento);
    else porId('lectura-paginas').append(pagina.elementos.elemento);
    return pagina;
  }

  function ponerFuente(pagina, fuente) {
    pagina.fuente = fuente;
    pagina.url = URL.createObjectURL(fuente);
    lecturaFilas.ponerMiniatura(pagina);
  }

  function fallar(pagina, mensaje) {
    Object.assign(pagina, { estado: ESTADO.ERROR, mensaje });
    lecturaFilas.pintar(pagina);
  }

  function quitarFila(pagina) {
    pagina.elementos.elemento.remove();
    paginas = paginas.filter((otra) => otra !== pagina);
  }

  function liberar(pagina) {
    pagina.cancelada = true;
    if (pagina.url) URL.revokeObjectURL(pagina.url);
  }

  /** Junta lo leído en todas las fotos listas y lo escribe en el formulario. */
  const aplicarLeido = () =>
    lecturaResultado.aplicar(
      paginas.filter((pagina) => pagina.estado === ESTADO.LISTO),
      contexto.formulario,
    );

  // --- Leer ---------------------------------------------------------------------------------------

  /** Una hoja con varios documentos: cada parte, en su fila (la primera, en la de la hoja). */
  function repartirPartes(primera, partes) {
    const total = partes.length + 1;
    primera.elementos.nombre.textContent = `${primera.nombre} · parte 1 de ${total}`;
    URL.revokeObjectURL(primera.url);
    ponerFuente(primera, primera.imagen);
    let anterior = primera;
    for (const [i, parte] of partes.entries()) {
      const nombre = `${primera.nombre} · parte ${i + 2} de ${total}`;
      const fila = nueva(primera.archivo, nombre, parte.lectura.ubicacion, {
        fuente: parte.imagen,
        despuesDe: anterior,
      });
      Object.assign(fila, parte, { tipo: parte.lectura.tipo, estado: ESTADO.LISTO });
      fila.mensaje = fraseDeLectura(fila);
      lecturaFilas.pintar(fila);
      anterior = fila;
    }
  }

  /** Lee la foto de una fila (ya con su `fuente`) y la deja lista, o con su error, o sin tocar si se canceló. */
  async function leerFoto(pagina) {
    try {
      const resultado = await lecturaPagina.leer(pagina.fuente, contextoDe(pagina), pagina.ubicacion);
      if (!resultado) return;
      const { lectura } = resultado;
      Object.assign(pagina, resultado, { tipo: lectura.tipo, estado: ESTADO.LISTO });
      pagina.mensaje = fraseDeLectura(pagina);
      if (resultado.masTrozos) repartirPartes(pagina, resultado.masTrozos);
    } catch (error) {
      if (pagina.cancelada) return;
      Object.assign(pagina, { estado: ESTADO.ERROR, mensaje: error.message });
    }
    lecturaFilas.pintar(pagina);
    aplicarLeido();
  }

  async function procesarImagen(pagina, deGeneracion) {
    if (!pagina.cancelada) await leerFoto(pagina);
    lecturaTanda.terminar(deGeneracion);
  }

  /** Las filas de las páginas que se van a leer de un PDF, en lugar de la fila del archivo. */
  function filasDePdf(fila, nombre, total, leer) {
    const filas = Array.from({ length: leer }, (_, i) =>
      nueva(
        fila.archivo,
        `${nombre} · página ${i + 1} de ${total}`,
        { ...fila.ubicacion, pagina: i + 1 },
        { antesDe: fila },
      ),
    );
    quitarFila(fila);
    filas.forEach(lecturaFilas.pintar); // todas «leyendo» desde el principio
    return filas;
  }

  /** Pasa a imagen la página `numero` del PDF y la deja en su fila; false si no se pudo. */
  async function dibujarPagina(abierto, fila, numero) {
    fila.mensaje = MENSAJE.dibujando;
    lecturaFilas.pintar(fila);
    try {
      ponerFuente(fila, await abierto.pagina(numero));
      return true;
    } catch {
      if (!fila.cancelada) fallar(fila, MENSAJE.noDibuja);
      return false;
    }
  }

  /** Pasa a imagen y lee cada página del PDF abierto, salvo la digital cuyo propio texto demuestra que no aporta nada. */
  async function leerPaginasDePdf(abierto, filas, deGeneracion) {
    let tipoAnterior = '';
    for (const [i, fila] of filas.entries()) {
      const omitir =
        i > 0 && !fila.cancelada && paginasPdf.sePuedeSaltar(i, await abierto.texto(i + 1), tipoAnterior);
      if (omitir) {
        Object.assign(fila, { estado: ESTADO.OMITIDA, mensaje: FRASE_OMITIDA });
        lecturaFilas.pintar(fila);
      } else if (!fila.cancelada && (await dibujarPagina(abierto, fila, i + 1))) {
        await leerFoto(fila);
        tipoAnterior = fila.tipo || tipoAnterior;
      }
      lecturaTanda.terminar(deGeneracion);
    }
  }

  /** Cuántas páginas de un PDF se leen (y avisa si no son todas); 0 si ya no cabe ninguna en la tanda. */
  function paginasQueSeLeen(total, nombre) {
    const sitio = entradaLectura.LIMITE.PAGINAS - (paginas.length - 1);
    const { leer } = paginasPdf.plan(total, sitio);
    const aviso = leer === 0 ? MENSAJE.sinSitio : paginasPdf.avisoDeOmitidas(nombre, total, leer);
    if (aviso) avisarDeEntrada(aviso);
    return leer;
  }

  /** Abre el PDF, reparte sus páginas en filas y las lee de una en una. */
  async function procesarPdf(fila, deGeneracion) {
    if (fila.cancelada) return lecturaTanda.terminar(deGeneracion);
    fila.mensaje = MENSAJE.abriendoPdf;
    lecturaFilas.pintar(fila);
    let abierto;
    try {
      abierto = await pdf.abrir(fila.archivo);
    } catch (error) {
      fallar(fila, error.message);
      return lecturaTanda.terminar(deGeneracion);
    }
    try {
      const leer = paginasQueSeLeen(abierto.total, fila.archivo.name);
      if (leer === 0) {
        fallar(fila, MENSAJE.sinSitio);
        return lecturaTanda.terminar(deGeneracion);
      }
      const filas = filasDePdf(fila, fila.archivo.name, abierto.total, leer);
      lecturaTanda.sumarPaginas(leer - 1, deGeneracion);
      await leerPaginasDePdf(abierto, filas, deGeneracion);
    } finally {
      await abierto.cerrar();
    }
  }

  // --- Entrada de archivos -----------------------------------------------------------------------

  /** Una frase que explica por qué no se lee algo (límites de la tanda, PDF con más de 20 páginas). */
  function avisarDeEntrada(frase) {
    avisosDeEntrada.push(frase);
    ayudas.decir(porId('lectura-limites'), avisosDeEntrada.join(' '));
  }

  /** Añade fotos y PDF (de la zona de arrastre, del selector o de la demo): se leen de una en una. */
  function anadir(archivos) {
    const { aceptados, aviso } = entradaLectura.admitir(archivos, entrada);
    if (aviso) avisarDeEntrada(aviso);
    for (const { archivo, tipo, error } of aceptados) {
      entrada = { archivos: entrada.archivos + 1, bytes: entrada.bytes + archivo.size };
      const esPdf = tipo === entradaLectura.TIPO.PDF;
      const ubicacion = { archivo: entrada.archivos, pagina: 1 };
      const fila = nueva(archivo, archivo.name, ubicacion, { fuente: esPdf || error ? null : archivo });
      if (error) fallar(fila, error);
      else if (esPdf) lecturaTanda.encolar((deGeneracion) => procesarPdf(fila, deGeneracion));
      else lecturaTanda.encolar((deGeneracion) => procesarImagen(fila, deGeneracion));
      lecturaFilas.pintar(fila);
    }
  }

  // --- Cancelar y quitar -------------------------------------------------------------------------

  /** Deja de leer: lo que falta queda como «cancelada» y lo ya leído se queda. La página en curso termina en segundo plano y se descarta. */
  function cancelar() {
    lecturaTanda.reiniciar();
    for (const pagina of paginas.filter((p) => p.estado === ESTADO.LEYENDO)) {
      Object.assign(pagina, { cancelada: true, estado: ESTADO.CANCELADA, mensaje: MENSAJE.cancelada });
      lecturaFilas.pintar(pagina);
    }
    ayudas.decir(porId('lectura-mensaje'), MENSAJE.avisoCancelada);
  }

  /** Quita las fotos de la pantalla (y de la memoria), con sus recortes. Lo ya escrito en el formulario se queda. */
  function limpiar() {
    paginas.forEach(liberar);
    paginas = [];
    entrada = { archivos: 0, bytes: 0 };
    avisosDeEntrada = [];
    lecturaResultado.olvidarOrigenes();
    lecturaTanda.reiniciar();
    contexto?.formulario.quitarOrigenes();
    rellenar(porId('lectura-paginas'), []);
    rellenar(porId('lectura-avisos'), []);
    ayudas.callar(porId('lectura-mensaje'));
    ayudas.callar(porId('lectura-limites'));
  }

  async function probarDemo() {
    const mensaje = porId('lectura-mensaje');
    ayudas.decir(mensaje, 'Cargando los documentos de demo…');
    try {
      const archivos = await lecturaDemo.archivosDe(porId('lectura-caso').value);
      contexto.vaciarFormulario();
      limpiar();
      anadir(archivos);
    } catch (error) {
      ayudas.decir(mensaje, error.message, true);
    }
  }

  /**
   * @param {{formulario: object, vaciarFormulario: Function}} datos
   *   formulario: el de Alta; vaciarFormulario: lo que hace «Vaciar el formulario» (la demo parte de cero).
   */
  function iniciar(datos) {
    contexto = datos;
    if (!motorOcr.hayWorkers()) {
      ayudas.decir(porId('lectura-mensaje'), 'Este navegador no puede leer documentos en local.', true);
    }
    lecturaZona.configurarZona(anadir);
    lecturaZona.configurarDemo(probarDemo);
    porId('lectura-limpiar').addEventListener('click', limpiar);
    porId('lectura-cancelar').addEventListener('click', cancelar);
  }

  raiz.App.pantalla.lectura = { iniciar, limpiar };
})(typeof window !== 'undefined' ? window : globalThis);
