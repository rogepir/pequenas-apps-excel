/**
 * App.pantalla.imagenOcr — prepara una foto para el motor de lectura: la abre, la gira (de cuarto en cuarto
 * si está del revés o de lado) y la endereza si está torcida (App.inclinacion); recorta y amplía trozos de
 * ella para releerlos (rescates) y recorta el trozo de donde salió un dato (para enseñarlo junto al campo).
 * Todo ocurre en memoria: la imagen no se guarda ni sale de la página. Es el módulo de la lectura que dibuja
 * en un <canvas>.
 */
(function (raiz) {
  'use strict';

  const { crear } = raiz.Kit.pantalla;
  const { inclinacion } = raiz.App;

  const LADO_MAXIMO = 2000; // más píxeles no mejoran la lectura y gastan memoria y tiempo
  const LADO_ESTIMACION = 480; // para medir lo torcida que está basta una versión pequeña
  const GRADOS_MEDIA_VUELTA = 180;
  const PESO_ROJO = 299; // luminosidad en milésimas: 0,299 R + 0,587 G + 0,114 B
  const PESO_VERDE = 587;
  const PESO_AZUL = 114;
  const MILESIMAS = 1000;
  const CANALES = 4; // rojo, verde, azul y transparencia de cada píxel
  const FONDO = '#ffffff';
  const TIPO_SALIDA = 'image/png';
  const MARGEN_DE_RECORTE = 10; // píxeles que se dejan alrededor de un dato al enseñar de dónde salió

  const aRadianes = (grados) => (grados * Math.PI) / GRADOS_MEDIA_VUELTA;

  /** Abre el archivo como imagen; falla si no lo es (el navegador no sabe leerlo). */
  const abrir = (archivo) => createImageBitmap(archivo);

  /** Un lienzo con la imagen girada `grados` (en sentido horario), a como mucho `LADO_MAXIMO` de lado mayor. */
  function girada(origen, grados) {
    const radianes = aRadianes(grados);
    const seno = Math.abs(Math.sin(radianes));
    const coseno = Math.abs(Math.cos(radianes));
    const escala = Math.min(1, LADO_MAXIMO / Math.max(origen.width, origen.height));
    const ancho = origen.width * escala;
    const alto = origen.height * escala;
    const lienzo = crear('canvas');
    lienzo.width = Math.max(1, Math.round(ancho * coseno + alto * seno));
    lienzo.height = Math.max(1, Math.round(ancho * seno + alto * coseno));
    const contexto = lienzo.getContext('2d', { willReadFrequently: true });
    // Sin reducir, el giro copia píxeles tal cual: suavizarlo difumina las letras pequeñas y se leen peor.
    contexto.imageSmoothingEnabled = escala < 1;
    contexto.fillStyle = FONDO;
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    contexto.translate(lienzo.width / 2, lienzo.height / 2);
    contexto.rotate(radianes);
    contexto.drawImage(origen, -ancho / 2, -alto / 2, ancho, alto);
    return lienzo;
  }

  /** Cuántos grados está torcido el texto de un lienzo (positivo: las líneas bajan hacia la derecha). */
  function medirInclinacion(lienzo) {
    const escala = Math.min(1, LADO_ESTIMACION / lienzo.width);
    const pequeno = crear('canvas');
    pequeno.width = Math.max(1, Math.round(lienzo.width * escala));
    pequeno.height = Math.max(1, Math.round(lienzo.height * escala));
    const contexto = pequeno.getContext('2d', { willReadFrequently: true });
    contexto.drawImage(lienzo, 0, 0, pequeno.width, pequeno.height);
    const { data } = contexto.getImageData(0, 0, pequeno.width, pequeno.height);
    const gris = new Uint8Array(pequeno.width * pequeno.height);
    for (let i = 0; i < gris.length; i++) {
      const p = i * CANALES;
      gris[i] = (data[p] * PESO_ROJO + data[p + 1] * PESO_VERDE + data[p + 2] * PESO_AZUL) / MILESIMAS;
    }
    return inclinacion.estimar(gris, pequeno.width, pequeno.height);
  }

  const aPng = (lienzo) => new Promise((resolver) => lienzo.toBlob(resolver, TIPO_SALIDA));

  /**
   * La foto lista para leer: girada `cuarto` grados (0, 90, 180 o 270) y enderezada. Devuelve el PNG en
   * memoria con su tamaño (las cajas que dé el motor están en esos píxeles).
   * @returns {Promise<{imagen: Blob, ancho: number, alto: number}>}
   */
  async function preparar(imagen, cuarto) {
    const derecha = girada(imagen, cuarto);
    const torcida = medirInclinacion(derecha);
    const lienzo = torcida === 0 ? derecha : girada(derecha, -torcida);
    return { imagen: await aPng(lienzo), ancho: lienzo.width, alto: lienzo.height };
  }

  /** Un lienzo en blanco de ese tamaño con su contexto. */
  function lienzoBlanco(ancho, alto) {
    const lienzo = crear('canvas');
    lienzo.width = Math.max(1, Math.round(ancho));
    lienzo.height = Math.max(1, Math.round(alto));
    const contexto = lienzo.getContext('2d');
    contexto.fillStyle = FONDO;
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    return { lienzo, contexto };
  }

  /**
   * Un trozo de una imagen preparada, ampliado `escala` veces, como PNG: { x, y, ancho, alto } en sus píxeles.
   * @returns {Promise<Blob>}
   */
  async function recortar(imagen, recorte, escala) {
    const trozo = await createImageBitmap(imagen, recorte.x, recorte.y, recorte.ancho, recorte.alto);
    const { lienzo, contexto } = lienzoBlanco(recorte.ancho * escala, recorte.alto * escala);
    contexto.imageSmoothingQuality = 'high';
    contexto.drawImage(trozo, 0, 0, lienzo.width, lienzo.height);
    trozo.close();
    return aPng(lienzo);
  }

  /** Recorta de un lienzo origen la parte `caja` (con un margen), a su tamaño. */
  function recorteDe(origen, caja) {
    const x = Math.max(0, Math.floor(caja.x0 - MARGEN_DE_RECORTE));
    const y = Math.max(0, Math.floor(caja.y0 - MARGEN_DE_RECORTE));
    const ancho = Math.min(origen.width, Math.ceil(caja.x1 + MARGEN_DE_RECORTE)) - x;
    const alto = Math.min(origen.height, Math.ceil(caja.y1 + MARGEN_DE_RECORTE)) - y;
    const { lienzo, contexto } = lienzoBlanco(ancho, alto);
    contexto.drawImage(origen, x, y, ancho, alto, 0, 0, lienzo.width, lienzo.height);
    return lienzo;
  }

  /**
   * Los recortes de una imagen preparada, uno por caja { x0, y0, x1, y1 }: lienzos para enseñar junto al campo.
   * @returns {Promise<HTMLCanvasElement[]>}
   */
  async function recortesDe(imagen, cajas) {
    const origen = await createImageBitmap(imagen);
    try {
      return cajas.map((caja) => recorteDe(origen, caja));
    } finally {
      origen.close();
    }
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.imagenOcr = { abrir, preparar, recortar, recortesDe, aPng };
})(typeof window !== 'undefined' ? window : globalThis);
