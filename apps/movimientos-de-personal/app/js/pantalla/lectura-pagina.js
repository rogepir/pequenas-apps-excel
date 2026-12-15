/**
 * App.pantalla.lecturaPagina — lee una foto o una página de PDF con el motor: la prueba derecha, del revés y
 * de lado hasta que parece un documento (O-02) y, si la primera lectura no basta, la rescata (L-05, L-06): relee
 * ampliada la banda de la MRZ o la página en cuatro franjas. Devuelve la lectura de la página y las palabras
 * con sus cajas, para saber luego de dónde salió cada dato. Aquí solo se ejecuta; qué rescatar y cómo juntarlo
 * lo decide el núcleo (App.rescates).
 */
(function (raiz) {
  'use strict';

  const { orientacion, lecturaPaginas, rescates, cajas } = raiz.App;
  const { imagenOcr, motorOcr, ayudas } = raiz.App.pantalla;

  const MENSAJE = Object.freeze({
    noAbre: 'El navegador no ha podido abrir esta imagen.',
    preparando: 'Preparando el lector (la primera vez tarda unos segundos)…',
    leyendo: 'Leyendo…',
    banda: 'Releyendo la zona de lectura (MRZ) ampliada…',
    franja: (numero, total) => `Releyendo la página ampliada, franja ${numero} de ${total}…`,
  });
  const RESCATE = Object.freeze({ MRZ: 'mrz', FRANJAS: 'franjas' });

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
   * Lee una imagen (un Blob o File) y la rescata si hace falta.
   * @param {Blob} fuente
   * @param {Contexto} contexto
   * @param {{archivo: number, pagina: number}} ubicacion  de qué archivo y página viene (cuentan desde 1)
   * @returns {Promise<{lectura: object, palabras: object[], imagen: Blob, rescates: string[]}|null>}
   *   `imagen` es la foto ya girada y enderezada (de ahí salen los recortes); null si se canceló.
   *   Rechaza con un Error cuyo mensaje es la frase para la persona.
   */
  async function leer(fuente, contexto, ubicacion) {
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
      const final = await rescatar(inicial, mejor, contexto);
      return contexto.cancelada() ? null : { ...final, imagen: mejor.imagen };
    } finally {
      imagen.close();
    }
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaPagina = { leer, RESCATE };
})(typeof window !== 'undefined' ? window : globalThis);
