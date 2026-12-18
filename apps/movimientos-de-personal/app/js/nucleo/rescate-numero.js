/**
 * App.rescateNumero — a veces el detector del motor pierde un carácter suelto (el «5» de «C MAYOR 5»): es una
 * mancha pequeña separada del resto. Si el número falta donde tendría que estar (en la calle, bajo el rótulo
 * «DOMICILIO»), se vuelve a leer ampliado SOLO ese trozo de la foto. Lo releído no sustituye a lo leído sin más: la
 * línea nueva tiene que empezar igual que la que había, y lo que añade pasa por las mismas comprobaciones que todo
 * lo demás. Funciones puras: aquí se decide qué recortar y si lo releído vale; el recorte lo hace la pantalla.
 * Una palabra vale `{ texto, caja: { x0, y0, x1, y1 }, confianza? }` (también `text` y `bbox`).
 */
(function (raiz) {
  'use strict';

  const { ratio, forma } = raiz.App.parecido;

  const ALTURAS_BAJO_EL_ROTULO = 2.5; // la calle está a menos de tantas alturas del rótulo
  const TOLERANCIA_DE_FILA = 0.6; // una palabra es de la fila si su centro dista menos de esto por la altura
  const ANCHO_MINIMO_EN_ALTURAS = 18; // el recorte llega, a la derecha, como mínimo tantas alturas más allá de la calle
  const ALTURAS_POR_ENCIMA = 0.3;
  const ALTURAS_POR_DEBAJO = 2.5;
  const MAX_ALTURAS_DE_LA_FILA = 2; // una palabra más alta que esto no es de la fila
  const HUECO_MAXIMO = 4; // alturas de hueco entre dos trozos del mismo renglón
  const LETRAS_MINIMAS = 4;
  const PARECIDO_MINIMO = 0.8;
  const TAMANO_MINIMO = 12;

  const textoDe = (palabra) => String(palabra.texto ?? palabra.text ?? '');
  const cajaDe = (palabra) => palabra.caja ?? palabra.bbox;
  const plano = (texto) => forma(texto).replace(/[^a-z0-9]/g, '');

  /** La palabra con sus medidas: { palabra, texto, x0, y0, x1, y1, alto, centroY }, o null si no tiene caja. */
  function medir(palabra) {
    const caja = cajaDe(palabra);
    if (!caja || !textoDe(palabra)) return null;
    const alto = caja.y1 - caja.y0;
    return { palabra, texto: textoDe(palabra), ...caja, alto, centroY: caja.y0 + alto / 2 };
  }

  /** ¿Está `c` justo debajo del rótulo, dentro de `alturas` alturas suyas y solapando en horizontal? */
  const debajo = (rotulo, c, alturas) =>
    c.centroY > rotulo.y1 && c.y0 - rotulo.y1 < rotulo.alto * alturas && c.x0 < rotulo.x1 && c.x1 > rotulo.x0;

  const enLaFila = (calle, c) => Math.abs(c.centroY - calle.centroY) < calle.alto * TOLERANCIA_DE_FILA;

  const unir = (cajas) => ({
    x0: Math.min(...cajas.map((c) => c.x0)),
    y0: Math.min(...cajas.map((c) => c.y0)),
    x1: Math.max(...cajas.map((c) => c.x1)),
    y1: Math.max(...cajas.map((c) => c.y1)),
  });
  const media = (numeros) => numeros.reduce((suma, n) => suma + n, 0) / numeros.length;

  /** El renglón de la calle: las palabras de la fila de la que está justo bajo el rótulo. `{ palabras, caja, alto }`. */
  function renglonDeLaCalle(medidas, rotulo) {
    const debajoDelRotulo = medidas.filter((c) => debajo(rotulo, c, ALTURAS_BAJO_EL_ROTULO));
    const primera = debajoDelRotulo.sort((a, b) => a.centroY - b.centroY)[0];
    if (!primera) return null;
    const palabras = medidas.filter((c) => enLaFila(primera, c));
    return { palabras, caja: unir(palabras), alto: media(palabras.map((c) => c.alto)) };
  }

  /**
   * Dónde releer si a la calle le falta el número: el recorte `{ x, y, ancho, alto }` (en coordenadas de la página,
   * dentro de ella) y el renglón de la calle. null si no hay rótulo, no hay calle o el renglón ya trae alguna cifra.
   */
  function zonaDelNumero(palabras, ancho, alto) {
    const medidas = (palabras ?? []).map(medir).filter(Boolean);
    const rotulo = medidas.find((c) => plano(c.texto).startsWith('domicili'));
    const calle = rotulo && renglonDeLaCalle(medidas, rotulo);
    if (!calle || calle.palabras.some((c) => /\d/.test(c.texto))) return null;
    const { caja, alto: h } = calle;
    const x = Math.max(0, caja.x0 - h);
    const y = Math.max(0, rotulo.y0 - h * ALTURAS_POR_ENCIMA);
    const x1 = Math.min(ancho, caja.x1 + Math.max(caja.x1 - caja.x0, ANCHO_MINIMO_EN_ALTURAS * h));
    const y1 = Math.min(alto, caja.y1 + ALTURAS_POR_DEBAJO * h);
    if (x1 - x < TAMANO_MINIMO || y1 - y < TAMANO_MINIMO) return null;
    return { recorte: { x, y, ancho: x1 - x, alto: y1 - y }, calle: caja, alto: h };
  }

  /** De las palabras de la fila (de izquierda a derecha), las que forman UN renglón: hasta el primer hueco grande. */
  function unSoloRenglon(fila, alto) {
    const renglon = [];
    for (const c of fila) {
      if (renglon.length > 0 && c.x0 - renglon.at(-1).x1 > HUECO_MAXIMO * alto) break;
      renglon.push(c);
    }
    return renglon;
  }

  /**
   * Las palabras de la página con la calle completada, si lo releído en la zona vale; null si no. Vale si en la
   * misma fila hay una cifra y la línea nueva empieza igual que la vieja (parecido de 0,8 o más) y es más larga.
   * @param {object[]} palabras  las de la página
   * @param {{calle: object, alto: number}} zona  lo que dio `zonaDelNumero`
   * @param {object[]} nuevas  las palabras leídas en el recorte, ya en coordenadas de la página
   */
  function completar(palabras, zona, nuevas) {
    const h = zona.alto;
    const centro = { alto: h, centroY: (zona.calle.y0 + zona.calle.y1) / 2 };
    const fila = (nuevas ?? [])
      .map(medir)
      .filter((c) => c && enLaFila(centro, c) && c.alto < MAX_ALTURAS_DE_LA_FILA * h)
      .sort((a, b) => a.x0 - b.x0);
    const renglon = unSoloRenglon(fila, h);
    if (!renglon.some((c) => /\d/.test(c.texto))) return null;
    const viejo = palabras.map(medir).filter((c) => c && enLaFila(centro, c));
    const antes = plano(viejo.map((c) => c.texto).join(''));
    const ahora = plano(renglon.map((c) => c.texto).join(''));
    if (antes.length < LETRAS_MINIMAS || ahora.length <= antes.length) return null;
    if (ratio(antes, ahora.slice(0, antes.length)) < PARECIDO_MINIMO) return null;
    // Lo que ya estaba más allá del hueco no es de este renglón: se queda.
    const fuera = new Set(viejo.filter((c) => c.x0 <= renglon.at(-1).x1).map((c) => c.palabra));
    const posicion = palabras
      .slice(
        0,
        Math.max(
          palabras.findIndex((p) => fuera.has(p)),
          0,
        ),
      )
      .filter((p) => !fuera.has(p)).length;
    const resto = palabras.filter((p) => !fuera.has(p));
    resto.splice(posicion, 0, ...renglon.map((c) => c.palabra));
    return resto;
  }

  raiz.App.rescateNumero = { zonaDelNumero, completar };
})(typeof window !== 'undefined' ? window : globalThis);
