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

  const textoDe = (palabra) => String(palabra.text ?? palabra.texto ?? '').trim();

  /** Las palabras con texto y caja, en una forma única: { texto, x0, y0, x1, y1, alto, centroY }. */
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

  /** Agrupa las cajas en filas (arriba abajo) y cada fila de izquierda a derecha. */
  function filasVisuales(cajas) {
    const ordenadas = [...cajas].sort((a, b) => a.centroY - b.centroY);
    const filas = [];
    for (const caja of ordenadas) {
      const ultima = filas[filas.length - 1];
      if (ultima && esDeLaFila(ultima, caja)) ultima.push(caja);
      else filas.push([caja]);
    }
    return filas.map((fila) => fila.sort((a, b) => a.x0 - b.x0));
  }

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

  raiz.App.renglones = { comoCajas, lineasVisuales, cabecera, extension };
})(typeof window !== 'undefined' ? window : globalThis);
