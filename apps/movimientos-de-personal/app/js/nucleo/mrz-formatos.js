/**
 * App.mrzFormatos — dónde está cada dato en las líneas de una zona de lectura mecánica (MRZ): línea y posición de
 * letras de cada campo en la tarjeta (TD1, 3 líneas de 30), el pasaporte (TD3, 2 de 44) y el visado (2 de 36),
 * y qué tramos suman en el dígito de control global. Datos sin lógica, salvo sacar el trozo de una línea.
 */
(function (raiz) {
  'use strict';

  const LARGO = Object.freeze({ TD1: 30, TD3: 44, VISADO: 36 });
  const MIN_NOMBRES_TD3 = 5; // la línea 1 de un pasaporte empieza con «P<» y el país emisor

  // Los datos que el pasaporte y el visado llevan en la misma línea y posición.
  const datosDelPasaporte = {
    numero: { linea: 1, desde: 0, hasta: 9 },
    controlNumero: { linea: 1, desde: 9, hasta: 10 },
    nacionalidad: { linea: 1, desde: 10, hasta: 13 },
    nacimiento: { linea: 1, desde: 13, hasta: 19 },
    controlNacimiento: { linea: 1, desde: 19, hasta: 20 },
    sexo: { linea: 1, desde: 20, hasta: 21 },
    caducidad: { linea: 1, desde: 21, hasta: 27 },
    controlCaducidad: { linea: 1, desde: 27, hasta: 28 },
  };

  // Dónde está cada dato (línea y posición de letras) en los dos formatos. `cubierto`: lo que suma el control global.
  const DISPOSICION = {
    TD1: {
      numero: { linea: 0, desde: 5, hasta: 14 },
      controlNumero: { linea: 0, desde: 14, hasta: 15 },
      personal: { linea: 0, desde: 15, hasta: 30 },
      nacimiento: { linea: 1, desde: 0, hasta: 6 },
      controlNacimiento: { linea: 1, desde: 6, hasta: 7 },
      sexo: { linea: 1, desde: 7, hasta: 8 },
      caducidad: { linea: 1, desde: 8, hasta: 14 },
      controlCaducidad: { linea: 1, desde: 14, hasta: 15 },
      nacionalidad: { linea: 1, desde: 15, hasta: 18 },
      controlGlobal: { linea: 1, desde: 29, hasta: 30 },
      nombres: { linea: 2, desde: 0, hasta: 30 },
      cubierto: [
        { linea: 0, desde: 5, hasta: 30 },
        { linea: 1, desde: 0, hasta: 7 },
        { linea: 1, desde: 8, hasta: 15 },
        { linea: 1, desde: 18, hasta: 29 },
      ],
    },
    TD3: {
      ...datosDelPasaporte,
      personal: { linea: 1, desde: 28, hasta: 42 },
      controlPersonal: { linea: 1, desde: 42, hasta: 43 },
      controlGlobal: { linea: 1, desde: 43, hasta: 44 },
      nombres: { linea: 0, desde: MIN_NOMBRES_TD3, hasta: 44 },
      cubierto: [
        { linea: 1, desde: 0, hasta: 10 },
        { linea: 1, desde: 13, hasta: 20 },
        { linea: 1, desde: 21, hasta: 43 },
      ],
    },
    // El visado (2 líneas de 36) usa las mismas posiciones que el pasaporte para sus datos y no trae más controles.
    VISADO: {
      ...datosDelPasaporte,
      nombres: { linea: 0, desde: MIN_NOMBRES_TD3, hasta: 36 },
      cubierto: [],
    },
  };

  /** El texto de un dato (o de un grupo de ellos, unidos) en las líneas de una MRZ. */
  const trozo = (lineas, { linea, desde, hasta }) => lineas[linea].slice(desde, hasta);

  /** El texto del dato `dato` de un formato en las líneas de una MRZ. */
  const datoDe = (lineas, formato, dato) => trozo(lineas, DISPOSICION[formato][dato]);

  raiz.App.mrzFormatos = { LARGO, DISPOSICION, trozo, datoDe };
})(typeof window !== 'undefined' ? window : globalThis);
