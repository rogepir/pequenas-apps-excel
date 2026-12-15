/**
 * App.inclinacion — cuántos grados está torcida una foto de un documento, para enderezarla antes de leerla.
 * Se busca el giro con el que las filas de texto quedan más «apretadas»: se marcan los píxeles de tinta
 * (más oscuros que su entorno), se reparten en filas según un ángulo de prueba y gana el ángulo con el
 * reparto más desigual (mucha tinta en pocas filas = líneas de texto rectas). Funciones puras sobre una
 * imagen en grises, sin DOM.
 */
(function (raiz) {
  'use strict';

  const LIMITE_GRADOS = 20;
  const PASO_GRUESO = 1;
  const PASO_FINO = 0.25;
  const RADIO_ENTORNO = 8; // píxeles de la vecindad con la que se compara cada punto
  const CONTRASTE_TINTA = 28; // cuánto más oscuro que su entorno tiene que ser un punto para contar como tinta
  const GRADOS_MINIMOS = 0.75; // por debajo de esto la foto se considera derecha
  const GRADOS_MEDIA_VUELTA = 180;
  const RADIANES_POR_GRADO = Math.PI / GRADOS_MEDIA_VUELTA;
  const TOLERANCIA = 1e-9; // para que el último paso de un bucle de decimales no se pierda por redondeo

  /** Suma de cada rectángulo en tiempo constante: tabla de sumas acumuladas de la imagen. */
  function sumasAcumuladas(gris, ancho, alto) {
    const columnas = ancho + 1;
    const tabla = new Float64Array(columnas * (alto + 1));
    for (let y = 1; y <= alto; y++) {
      let fila = 0;
      for (let x = 1; x <= ancho; x++) {
        fila += gris[(y - 1) * ancho + (x - 1)];
        tabla[y * columnas + x] = tabla[(y - 1) * columnas + x] + fila;
      }
    }
    return tabla;
  }

  /** Posiciones { xs, ys } de los puntos más oscuros que su entorno. */
  function puntosDeTinta(gris, ancho, alto) {
    const tabla = sumasAcumuladas(gris, ancho, alto);
    const columnas = ancho + 1;
    const xs = [];
    const ys = [];
    for (let y = 0; y < alto; y++) {
      const arriba = Math.max(0, y - RADIO_ENTORNO);
      const abajo = Math.min(alto, y + RADIO_ENTORNO + 1);
      for (let x = 0; x < ancho; x++) {
        const izquierda = Math.max(0, x - RADIO_ENTORNO);
        const derecha = Math.min(ancho, x + RADIO_ENTORNO + 1);
        const suma =
          tabla[abajo * columnas + derecha] -
          tabla[arriba * columnas + derecha] -
          tabla[abajo * columnas + izquierda] +
          tabla[arriba * columnas + izquierda];
        const media = suma / ((abajo - arriba) * (derecha - izquierda));
        if (gris[y * ancho + x] < media - CONTRASTE_TINTA) {
          xs.push(x);
          ys.push(y);
        }
      }
    }
    return { xs, ys };
  }

  /** Lo desigual que queda el reparto de la tinta en filas si el texto estuviera torcido `grados` (sube con las filas rectas). */
  function nitidez({ xs, ys }, grados, alto, ancho) {
    const tangente = Math.tan(grados * RADIANES_POR_GRADO);
    const desplazamiento = Math.ceil(Math.abs(tangente) * ancho) + 1;
    const filas = new Float64Array(alto + 2 * desplazamiento + 1);
    for (let i = 0; i < xs.length; i++) filas[Math.round(ys[i] - xs[i] * tangente) + desplazamiento]++;
    return filas.reduce((suma, cuenta) => suma + cuenta * cuenta, 0);
  }

  function mejorAngulo(puntos, desde, hasta, paso, alto, ancho) {
    let mejor = { grados: 0, valor: -1 };
    for (let grados = desde; grados <= hasta + TOLERANCIA; grados += paso) {
      const valor = nitidez(puntos, grados, alto, ancho);
      if (valor > mejor.valor) mejor = { grados, valor };
    }
    return mejor.grados;
  }

  /**
   * Inclinación del texto en grados (positivo = las líneas bajan hacia la derecha, es decir, giradas a favor
   * del reloj; hay que girar la imagen otro tanto en sentido contrario). 0 si está derecha o no hay texto.
   * @param {Uint8Array|Uint8ClampedArray} gris  un byte por píxel, fila a fila
   */
  function estimar(gris, ancho, alto) {
    const puntos = puntosDeTinta(gris, ancho, alto);
    if (puntos.xs.length === 0) return 0;
    const grueso = mejorAngulo(puntos, -LIMITE_GRADOS, LIMITE_GRADOS, PASO_GRUESO, alto, ancho);
    const fino = mejorAngulo(puntos, grueso - PASO_GRUESO, grueso + PASO_GRUESO, PASO_FINO, alto, ancho);
    return Math.abs(fino) < GRADOS_MINIMOS ? 0 : fino;
  }

  raiz.App = raiz.App || {};
  raiz.App.inclinacion = { estimar };
})(typeof window !== 'undefined' ? window : globalThis);
