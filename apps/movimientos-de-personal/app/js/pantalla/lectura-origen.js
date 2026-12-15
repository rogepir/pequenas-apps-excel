/**
 * App.pantalla.lecturaOrigen — de dónde salió cada dato que la lectura puso en el formulario (L-19): el núcleo
 * (App.lecturaCombinada, en `origenes`) dice de qué papel, archivo y página sale cada uno y dónde está en la
 * foto; aquí se recorta esa caja de la imagen de la página y se une a la frase de origen. Si no se sabe la caja
 * de un dato, queda solo la frase (con la página) y no se enseña recorte. Los recortes son lienzos en memoria:
 * se tiran al quitar las fotos (L-20).
 */
(function (raiz) {
  'use strict';

  const { imagenOcr } = raiz.App.pantalla;

  /** La fila de la lista que es de ese archivo y esa página (cuentan desde 1). */
  const paginaDe = (listas, { archivo, pagina }) =>
    listas.find((fila) => fila.ubicacion.archivo === archivo && fila.ubicacion.pagina === pagina);

  const COMPARACION = Object.freeze({
    true: 'coincide con la persona',
    false: 'no coincide con la persona',
    null: 'no se ha podido comparar con la persona',
  });

  /**
   * Frases de más que acompañan al IBAN: el BIC y el titular de la cuenta con si coincide con la persona. Son
   * información para quien revisa; no se escriben en ningún campo.
   */
  function extrasDelIban({ bic, titular }) {
    const frases = [];
    if (bic) frases.push(`BIC: ${bic}`);
    if (titular) frases.push(`Titular de la cuenta: «${titular.texto}» · ${COMPARACION[titular.coincide]}`);
    return frases;
  }

  /** El origen de un dato: su página en la lista, su caja (o null), la frase que lo cuenta y frases de más. */
  function decidir(listas, origenes, dato) {
    const origen = origenes[dato];
    const fuente = origen?.fuentes[0];
    const pagina = fuente ? paginaDe(listas, fuente) : null;
    if (!pagina) return null;
    const extra = dato === 'iban' ? extrasDelIban(origen) : [];
    return { dato, pagina, caja: fuente.caja, texto: `${origen.texto} · ${pagina.nombre}`, extra };
  }

  /** Los recortes (lienzos) de las decisiones que tienen caja, de cada foto una sola vez. */
  async function recortarTodo(decisiones) {
    const porPagina = new Map();
    for (const decision of decisiones.filter((candidata) => candidata.caja)) {
      porPagina.set(decision.pagina, [...(porPagina.get(decision.pagina) ?? []), decision]);
    }
    const recortes = new Map();
    for (const [pagina, deLaPagina] of porPagina) {
      const lienzos = await imagenOcr.recortesDe(
        pagina.imagen,
        deLaPagina.map((decision) => decision.caja),
      );
      deLaPagina.forEach((decision, i) => recortes.set(decision.dato, lienzos[i]));
    }
    return recortes;
  }

  /**
   * El origen de cada dato escrito en el formulario.
   * @param {object[]} listas  las páginas leídas (con `ubicacion`, `imagen` y `nombre`)
   * @param {object} origenes  lo que devuelve App.lecturaCombinada.combinar en `origenes`
   * @param {string[]} datos  los datos que se han escrito (no los que ya estaban a mano)
   * @returns {Promise<Object<string, {texto: string, recorte: HTMLCanvasElement|null, extra: string[]}>>}
   */
  async function calcular(listas, origenes, datos) {
    const decisiones = datos.map((dato) => decidir(listas, origenes, dato)).filter(Boolean);
    const recortes = await recortarTodo(decisiones);
    return Object.fromEntries(
      decisiones.map((decision) => [
        decision.dato,
        { texto: decision.texto, recorte: recortes.get(decision.dato) ?? null, extra: decision.extra },
      ]),
    );
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaOrigen = { calcular };
})(typeof window !== 'undefined' ? window : globalThis);
