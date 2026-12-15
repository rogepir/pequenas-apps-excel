/**
 * App.callejeroVia — partir una dirección en tipo de vía, nombre de la calle y lo que va detrás (número, piso,
 * puerta): «Calle de la Luna 12, 3º» → { tipo: 'C/', leido: 'Calle', nombre: 'de la Luna', resto: '12, 3º' }.
 * El tipo de vía se reconoce escrito de cualquier forma (castellano y catalán, con o sin puntos y espacios) y, si
 * es una sola palabra, con alguna errata. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { forma, mejorParecida } = raiz.App.parecido;
  const { limpiar } = raiz.Kit.texto;

  const PARECIDO_TIPO = 0.8;
  const MAX_LETRAS_TIPO = 8;

  // Cada fila: el tipo de vía como se abrevia y sus otras formas de escribirlo (en castellano y en catalán).
  const TIPOS_DE_VIA = [
    ['C/', 'C', 'CL', 'CALLE', 'CARRER', 'CARRE', 'CAL', 'CLLE', 'CARR'],
    ['AV', 'AVDA', 'AVENIDA', 'AVINGUDA', 'AVGDA', 'AVD', 'AVG'],
    ['PG', 'PASEO', 'PASSEIG', 'PSEO', 'PSJE', 'PASS'],
    ['PL', 'PLAZA', 'PLAÇA', 'PLACA', 'PZA', 'PLZ', 'PLA', 'PLAC', 'PLACETA'],
    ['PTGE', 'PASAJE', 'PASSATGE', 'PSJ', 'PJE'],
    ['CTRA', 'CARRETERA', 'CRA', 'CARRET'],
    ['CAMI', 'CAMINO', 'CAMÍ', 'CMNO', 'CM'],
    ['RBLA', 'RAMBLA', 'RMBLA', 'RBL'],
    ['TRAV', 'TRAVESIA', 'TRAVESSERA', 'TRVA', 'TRV'],
    ['RDA', 'RONDA', 'RD'],
    ['BXDA', 'BAJADA', 'BAIXADA'],
    ['PUJ', 'SUBIDA', 'PUJADA'],
    ['URB', 'URBANIZACION', 'URBANITZACIO', 'URBAT'],
    ['POL', 'POLIGONO', 'POLIGON', 'PGIND'],
    ['GV', 'G.V.', 'GRAN VIA', 'GRANVIA'],
    ['MAS', 'MASIA', 'MASÍA'],
    ['PARAJE', 'PARATGE', 'PRAJE'],
    ['LUGAR', 'LLOC'],
    ['BDA', 'BARRIADA', 'BARRIO', 'BARRI'],
  ];
  const ARRANQUE_DEL_RESTO = /(?:^|\s)((?:S\s*\/?\s*N\b|N[ºO°]\s*\d|\d)[^\s]*.*)$/i;
  const PUNTO_PEGADO = /(?<=[A-Za-zÀ-ÿ])\.(?=[A-Za-zÀ-ÿ])/g;
  const CIFRA_PEGADA = /(?<=[A-Za-zÀ-ÿ)])(?=\d)/g;
  const SIN_VIA = Object.freeze({ nombre: '', leido: '', tipo: '', resto: '' });

  const sinEspacios = (texto) => forma(texto).replace(/ /g, '');

  /** El tipo de vía escrito de cualquier forma (sin tildes, puntos ni espacios) → el tipo abreviado. */
  const TIPOS = new Map(
    TIPOS_DE_VIA.flatMap(([abreviado, ...formas]) =>
      [abreviado, ...formas].map((texto) => [sinEspacios(texto), abreviado]),
    ),
  );

  function limpiarDireccion(texto) {
    return limpiar(
      String(texto ?? '')
        .replace(PUNTO_PEGADO, ' ')
        .replace(CIFRA_PEGADA, ' '),
    );
  }

  /**
   * El tipo de vía abreviado que es esa cabeza (sin espacios ni signos); o null. `tiposPropios`: otros tipos que
   * se admiten (los del callejero cargado), como Map de «sin espacios» a tipo. Solo una palabra admite alguna
   * errata: con dos («Calle de»), parecerse a un tipo no basta, o «Calle de la Luna» perdería su «de».
   */
  function reconocerTipo(cabeza, admiteErratas, tiposPropios) {
    if (!cabeza || cabeza.length > MAX_LETRAS_TIPO) return null;
    const exacto = TIPOS.get(cabeza) ?? tiposPropios.get(cabeza);
    if (exacto || !admiteErratas) return exacto ?? null;
    const conocidos = [...TIPOS.keys(), ...tiposPropios.keys()];
    const parecido = mejorParecida(cabeza, conocidos, PARECIDO_TIPO);
    return parecido ? (TIPOS.get(parecido) ?? tiposPropios.get(parecido)) : null;
  }

  /** Separa el tipo de vía de las primeras palabras: { tipo, leido, palabras } con las palabras que quedan. */
  function separarTipo(palabras, tiposPropios = new Map()) {
    for (const cuantas of [2, 1]) {
      if (palabras.length <= cuantas) continue;
      const cabeza = palabras.slice(0, cuantas).join(' ');
      const tipo = reconocerTipo(sinEspacios(cabeza), cuantas === 1, tiposPropios);
      if (tipo) return { tipo, leido: cabeza, palabras: palabras.slice(cuantas) };
    }
    return { tipo: '', leido: '', palabras };
  }

  const recortar = (texto) => texto.replace(/^[ ,.-]+|[ ,.-]+$/g, '');

  /**
   * Parte una dirección en `{ tipo, leido, nombre, resto }`: el tipo de vía abreviado (y como se escribió), el
   * nombre de la calle y lo que va detrás (número, piso, puerta): «Calle de la Luna 12, 3º» →
   * { tipo: 'C/', leido: 'Calle', nombre: 'de la Luna', resto: '12, 3º' }.
   */
  function partir(texto, tiposPropios) {
    const limpio = limpiarDireccion(texto);
    if (!limpio) return SIN_VIA;
    const { tipo, leido, palabras } = separarTipo(limpio.split(' '), tiposPropios);
    const cuerpo = recortar(palabras.join(' '));
    const arranque = ARRANQUE_DEL_RESTO.exec(cuerpo);
    if (!arranque) return { tipo, leido, nombre: cuerpo, resto: '' };
    const desde = arranque.index + arranque[0].length - arranque[1].length;
    return { tipo, leido, nombre: recortar(cuerpo.slice(0, desde)), resto: arranque[1].trim() };
  }

  raiz.App.callejeroVia = { TIPOS, sinEspacios, limpiarDireccion, separarTipo, partir };
})(typeof window !== 'undefined' ? window : globalThis);
