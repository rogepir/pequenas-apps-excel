/**
 * App.renglones — las palabras del motor con su caja, ordenadas como se leen: filas por posición (aunque el
 * motor las dé sueltas o fuera de orden), y la cabecera de la página. Con eso el clasificador sabe qué texto
 * es el título de un papel y cuál el cuerpo. Una palabra vale `{ text|texto, bbox|caja: {x0, y0, x1, y1} }`
 * (como en App.cajas). Funciones puras, sin DOM.
 */
(function (raiz) {
  'use strict';

  const TOLERANCIA_FILA = 0.6; // una palabra es de la misma fila si su centro dista menos de esto por el alto medio
  const TRAMO_CABECERA = 0.3; // la cabecera es el 30 % superior del texto (no de la hoja: un margen no la mueve)
  const FACTOR_LETRA_GRANDE = 1.3; // una palabra con la letra así de alta sobre la medianaDePositivos es título aunque esté abajo
  const MIN_CAJAS_CABECERA = 3; // con menos palabras no hay geometría de la que fiarse
  const MIN_LETRAS_VERTICAL = 3; // un texto en vertical (el número de soporte) tiene al menos tantas letras
  const ASPECTO_VERTICAL = 1.5; // y es así de veces más alto que ancho
  const SOLAPE_HORIZONTAL = 0.5; // parte de la caja más estrecha que ha de quedar tapada para que estén una sobre otra

  const { enderezado } = raiz.App;

  const textoDe = (palabra) => String(palabra.text ?? palabra.texto ?? '').trim();

  /** Las palabras con texto y caja, en una forma única: { texto, x0, y0, x1, y1, alto, centroY, confianza }. */
  function comoCajas(palabras) {
    const cajas = [];
    for (const palabra of palabras ?? []) {
      const caja = palabra.bbox ?? palabra.caja;
      const texto = textoDe(palabra);
      if (!caja || !texto) continue;
      const alto = caja.y1 - caja.y0;
      cajas.push({
        texto,
        x0: caja.x0,
        y0: caja.y0,
        x1: caja.x1,
        y1: caja.y1,
        alto,
        centroY: caja.y0 + alto / 2,
        confianza: palabra.confianza,
      });
    }
    return cajas;
  }

  const media = (numeros) => numeros.reduce((suma, n) => suma + n, 0) / numeros.length;

  /** ¿La caja es de la misma fila que las ya reunidas? Se mide contra el alto medio de la fila. */
  function esDeLaFila(fila, caja) {
    const referencia = media(fila.map((c) => c.alto)) || caja.alto;
    return Math.abs(caja.centroY - fila[fila.length - 1].centroY) <= referencia * TOLERANCIA_FILA;
  }

  /** Un texto de tres letras o más bastante más alto que ancho está escrito en vertical. */
  const esVertical = (caja) =>
    caja.texto.length >= MIN_LETRAS_VERTICAL && caja.alto > (caja.x1 - caja.x0) * ASPECTO_VERTICAL;

  /**
   * ¿Cae la caja casi encima, en horizontal, de alguna de la fila? En un mismo renglón las palabras van una detrás
   * de otra: si se pisan, son renglones distintos aunque sus cajas se toquen en vertical (fotos pequeñas).
   */
  function sePisan(fila, caja) {
    return fila.some((otra) => {
      const comun = Math.min(otra.x1, caja.x1) - Math.max(otra.x0, caja.x0);
      const estrecha = Math.min(otra.x1 - otra.x0, caja.x1 - caja.x0);
      return estrecha > 0 && comun >= estrecha * SOLAPE_HORIZONTAL;
    });
  }

  /**
   * Agrupa las cajas en filas (arriba abajo) y cada fila de izquierda a derecha. Antes se giran las coordenadas si
   * el texto está torcido, y las palabras en vertical (su caja, altísima, juntaría varios renglones) van aparte,
   * cada una en su fila, al final.
   */
  function filasVisuales(cajas) {
    const rectas = enderezado.enderezar(cajas);
    const verticales = rectas.filter(esVertical);
    const ordenadas = rectas.filter((caja) => !esVertical(caja)).sort((a, b) => a.centroY - b.centroY);
    const filas = [];
    for (const caja of ordenadas) {
      const ultima = filas[filas.length - 1];
      if (ultima && esDeLaFila(ultima, caja) && !sePisan(ultima, caja)) ultima.push(caja);
      else filas.push([caja]);
    }
    filas.push(...verticales.sort((a, b) => a.centroY - b.centroY).map((caja) => [caja]));
    return filas.map((fila) => fila.sort((a, b) => a.x0 - b.x0));
  }

  /** Las palabras con caja, ya en filas de lectura (cada caja guarda su texto y la confianza con que se leyó). */
  const filasDePalabras = (palabras) => filasVisuales(comoCajas(palabras));

  const textoDeFilas = (filas) => filas.map((fila) => fila.map((caja) => caja.texto).join(' '));

  /** Las líneas de texto reconstruidas por posición; vacío si no hay palabras con caja. */
  const lineasVisuales = (palabras) => textoDeFilas(filasVisuales(comoCajas(palabras)));

  /** La mediana de los números mayores que cero (0 si no hay ninguno). */
  const medianaDePositivos = (numeros) => {
    const ordenados = numeros.filter((n) => n > 0).sort((a, b) => a - b);
    return ordenados.length > 0 ? ordenados[Math.floor(ordenados.length / 2)] : 0;
  };

  /**
   * El texto de la cabecera: lo que cae en el 30 % superior de la extensión de las palabras o tiene letra
   * grande. Sin geometría suficiente devuelve null (quien llama usa entonces las primeras líneas).
   */
  function cabecera(palabras) {
    const cajas = comoCajas(palabras);
    if (cajas.length < MIN_CAJAS_CABECERA) return null;
    const arriba = Math.min(...cajas.map((c) => c.y0));
    const abajo = Math.max(...cajas.map((c) => c.y1));
    const corte = arriba + TRAMO_CABECERA * (abajo - arriba);
    const tipica = medianaDePositivos(cajas.map((c) => c.alto));
    const elegidas = cajas.filter(
      (c) => c.centroY <= corte || (tipica > 0 && c.alto >= FACTOR_LETRA_GRANDE * tipica),
    );
    return textoDeFilas(filasVisuales(elegidas));
  }

  /** Lo más lejos que llegan las cajas: { ancho, alto } de lo que ocupan, para saber si la medida de la imagen cuadra. */
  function extension(palabras) {
    const cajas = comoCajas(palabras);
    if (cajas.length === 0) return { ancho: 0, alto: 0 };
    return { ancho: Math.max(...cajas.map((c) => c.x1)), alto: Math.max(...cajas.map((c) => c.y1)) };
  }

  raiz.App.renglones = { comoCajas, filasVisuales, filasDePalabras, lineasVisuales, cabecera, extension };
})(typeof window !== 'undefined' ? window : globalThis);
