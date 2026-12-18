/**
 * App.pantalla.lecturaPagina — lee una foto o una página de PDF con el motor: la prueba derecha, del revés y
 * de lado hasta que parece un documento (O-02) y, si la primera lectura no basta, la rescata (L-05, L-06): relee
 * ampliada la banda de la MRZ o la página en cuatro franjas. Devuelve la lectura de la página y las palabras
 * con sus cajas, para saber luego de dónde salió cada dato. Aquí solo se ejecuta; qué rescatar y cómo juntarlo
 * lo decide el núcleo (App.rescates).
 */
(function (raiz) {
  'use strict';

  const { orientacion, lecturaPaginas, rescates, rescateNumero, cajas, hojaConVarios } = raiz.App;
  const { imagenOcr, motorOcr, ayudas } = raiz.App.pantalla;

  const MENSAJE = Object.freeze({
    noAbre: 'El navegador no ha podido abrir esta imagen.',
    preparando: 'Preparando el lector (la primera vez tarda unos segundos)…',
    leyendo: 'Leyendo…',
    banda: 'Releyendo la zona de lectura (MRZ) ampliada…',
    franja: (numero, total) => `Releyendo la página ampliada, franja ${numero} de ${total}…`,
    parte: (numero, total) => `La hoja trae varios documentos: leyendo la parte ${numero} de ${total}…`,
    numero: 'Releyendo ampliado el número de la calle…',
  });
  const RESCATE = Object.freeze({ MRZ: 'mrz', FRANJAS: 'franjas', HOJA: 'hoja', NUMERO: 'numero' });
  const ESCALA_DE_UNA_PARTE = 1; // cada trozo se lee a su tamaño, como si llegara en su propio archivo

  /**
   * @typedef {object} Contexto
   * @property {(mensaje: string) => void} decir  pone la frase de estado de la página
   * @property {(avance: number) => void} avanzar  avance (0 a 1) de la lectura en curso
   * @property {() => boolean} cancelada  si se ha cancelado la lectura
   */

  /** Lee la foto en cada giro hasta que parezca un documento y devuelve la mejor lectura (O-02). */
  async function leerGirando(imagen, contexto) {
    const lecturas = [];
    for (
      let angulo = orientacion.siguienteGiro(lecturas);
      angulo !== null;
      angulo = orientacion.siguienteGiro(lecturas)
    ) {
      contexto.decir(angulo === 0 ? MENSAJE.leyendo : `Leyendo (probando la foto girada ${angulo}°)…`);
      const preparada = await imagenOcr.preparar(imagen, angulo);
      if (contexto.cancelada()) return null;
      const lectura = await motorOcr.leer(preparada.imagen, contexto.avanzar);
      lecturas.push({ angulo, ...lectura, ...preparada });
      if (contexto.cancelada() || orientacion.esSuficiente(lecturas.at(-1))) break;
    }
    return orientacion.elegir(lecturas);
  }

  /** Lee un trozo de la imagen preparada, ampliado; devuelve su texto y sus palabras en la página entera. */
  async function leerTrozo(preparada, recorte, contexto) {
    const escala = rescates.escalaDe(recorte);
    const trozo = await imagenOcr.recortar(preparada.imagen, recorte, escala);
    const lectura = await motorOcr.leer(trozo, contexto.avanzar);
    const palabras = lectura.palabras.map((palabra) => ({
      texto: palabra.texto,
      caja: rescates.enPagina(palabra.caja, recorte, escala),
      confianza: palabra.confianza,
    }));
    return { texto: lectura.texto, palabras };
  }

  /**
   * El resultado con la lectura mejorada, o el mismo si el rescate no aportó nada. Las palabras de lo releído se
   * suman a las de la página y las cajas de lo leído se calculan de nuevo con todas.
   */
  function conRescate(resultado, lectura, palabras, rescate) {
    if (lectura === resultado.lectura) return resultado;
    const todas = [...resultado.palabras, ...palabras];
    return {
      lectura: { ...lectura, cajas: cajas.deLaPagina(todas, lectura) },
      palabras: todas,
      rescates: [...resultado.rescates, rescate],
    };
  }

  /** Relee la banda de la MRZ y, si mejora la lectura, la usa. */
  async function rescatarBanda(resultado, preparada, contexto) {
    contexto.decir(MENSAJE.banda);
    const banda = await leerTrozo(
      preparada,
      rescates.bandaDeMrz(preparada.ancho, preparada.alto, preparada.palabras),
      contexto,
    );
    const lectura = rescates.conBanda(resultado.lectura, banda.texto, ayudas.hoy());
    return conRescate(resultado, lectura, banda.palabras, RESCATE.MRZ);
  }

  /** Relee la página en cuatro franjas y, si aparece el dato que faltaba, lo usa. */
  async function rescatarFranjas(resultado, preparada, contexto) {
    const franjas = rescates.franjasDe(preparada.ancho, preparada.alto);
    const leidas = [];
    for (const [i, franja] of franjas.entries()) {
      if (contexto.cancelada()) return resultado;
      contexto.decir(MENSAJE.franja(i + 1, franjas.length));
      leidas.push(await leerTrozo(preparada, franja, contexto));
    }
    const texto = leidas.map((franja) => franja.texto).join('\n');
    const lectura = rescates.conFranjas(resultado.lectura, texto, ayudas.hoy());
    return conRescate(
      resultado,
      lectura,
      leidas.flatMap((franja) => franja.palabras),
      RESCATE.FRANJAS,
    );
  }

  /**
   * Si al domicilio le falta el número de la calle, relee ampliado solo ese trozo. Lo releído reemplaza lo leído en esa
   * fila (no se añade a ello) y solo vale si empieza igual que lo que había; entonces se lee de nuevo el domicilio.
   */
  async function rescatarNumero(resultado, preparada, contexto, origen) {
    const zona = rescates.zonaDelNumero(
      resultado.lectura,
      resultado.palabras,
      preparada.ancho,
      preparada.alto,
    );
    if (!zona) return resultado;
    contexto.decir(MENSAJE.numero);
    const trozo = await leerTrozo(preparada, zona.recorte, contexto);
    const palabras = rescateNumero.completar(resultado.palabras, zona, trozo.palabras);
    if (!palabras) return resultado;
    const releida = lecturaPaginas.leer(preparada.texto, ayudas.hoy(), { ...origen, palabras });
    const lectura = rescates.conDomicilio(resultado.lectura, releida);
    if (lectura === resultado.lectura) return resultado;
    return {
      lectura: { ...lectura, cajas: cajas.deLaPagina(palabras, lectura) },
      palabras,
      rescates: [...resultado.rescates, RESCATE.NUMERO],
    };
  }

  /** Aplica los rescates que pide la lectura (solo si faltan datos). */
  async function rescatar(resultado, preparada, contexto) {
    const plan = rescates.planDe(resultado.lectura);
    let actual = resultado;
    if (plan.banda && !contexto.cancelada()) actual = await rescatarBanda(actual, preparada, contexto);
    if (plan.franjas.length > 0 && !contexto.cancelada())
      actual = await rescatarFranjas(actual, preparada, contexto);
    return actual;
  }

  /**
   * Si la hoja trae varios documentos (las dos caras en la misma hoja), lee cada trozo como si fuera su propio
   * archivo. Devuelve la lectura de la primera parte, con las demás en `masTrozos`; null si la hoja se queda
   * entera: no hay prueba de que sean varios, se canceló o, partida, se lee peor.
   */
  async function partirHoja(entera, mejor, contexto, ubicacion) {
    const zonas = hojaConVarios.proponer({
      tipo: entera.lectura.tipo,
      ancho: mejor.ancho,
      alto: mejor.alto,
      palabras: mejor.palabras,
    });
    if (!zonas) return null;
    const partes = [];
    for (const [i, zona] of zonas.entries()) {
      contexto.decir(MENSAJE.parte(i + 1, zonas.length));
      const trozo = await imagenOcr.recortar(mejor.imagen, zona, ESCALA_DE_UNA_PARTE);
      const leida = await leer(trozo, contexto, { ...ubicacion, trozo: i + 1 }, { partir: false });
      if (!leida || contexto.cancelada()) return null;
      partes.push({ ...leida, rescates: [RESCATE.HOJA, ...leida.rescates] });
    }
    const lecturas = partes.map(({ texto, palabras }) => ({ texto, palabras }));
    if (!hojaConVarios.leeMejorPartida({ texto: mejor.texto, palabras: mejor.palabras }, lecturas))
      return null;
    return { ...partes[0], masTrozos: partes.slice(1) };
  }

  /**
   * Lee una imagen (un Blob o File) y la rescata si hace falta.
   * @param {Blob} fuente
   * @param {Contexto} contexto
   * @param {{archivo: number, pagina: number}} ubicacion  de qué archivo y página viene (cuentan desde 1)
   * @param {{partir?: boolean}} [opciones]  `partir: false` no busca varios documentos en la imagen (es ya un trozo)
   * @returns {Promise<{lectura: object, palabras: object[], imagen: Blob, texto: string, rescates: string[],
   *   masTrozos?: object[]}|null>}
   *   `imagen` es la foto ya girada y enderezada (de ahí salen los recortes); null si se canceló. Si la hoja
   *   trae varios documentos, el resultado es el de la primera parte y `masTrozos` son los de las demás.
   *   Rechaza con un Error cuyo mensaje es la frase para la persona.
   */
  async function leer(fuente, contexto, ubicacion, { partir = true } = {}) {
    let imagen;
    try {
      imagen = await imagenOcr.abrir(fuente);
    } catch {
      throw new Error(MENSAJE.noAbre);
    }
    try {
      contexto.decir(MENSAJE.preparando);
      await motorOcr.iniciar();
      const mejor = await leerGirando(imagen, contexto);
      if (!mejor || contexto.cancelada()) return null;
      const origen = { ...ubicacion, palabras: mejor.palabras, ancho: mejor.ancho, alto: mejor.alto };
      const lectura = lecturaPaginas.leer(mejor.texto, ayudas.hoy(), origen);
      const inicial = { lectura, palabras: mejor.palabras, rescates: [] };
      const rescatada = await rescatar(inicial, mejor, contexto);
      const final = contexto.cancelada()
        ? rescatada
        : await rescatarNumero(rescatada, mejor, contexto, origen);
      if (contexto.cancelada()) return null;
      const entera = { ...final, imagen: mejor.imagen, texto: mejor.texto };
      return (partir && (await partirHoja(entera, mejor, contexto, ubicacion))) || entera;
    } finally {
      imagen.close();
    }
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaPagina = { leer, RESCATE };
})(typeof window !== 'undefined' ? window : globalThis);
