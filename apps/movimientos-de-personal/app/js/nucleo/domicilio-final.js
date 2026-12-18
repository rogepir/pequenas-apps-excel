/**
 * App.domicilioFinal — el final de la dirección ya leída (portal, piso, puerta), que el callejero no comprueba:
 * se exige que tenga forma de dirección (App.restoDomicilio), se arreglan las confusiones de letra y cifra y se
 * pasan a revisar el número, el piso o la puerta que no se leyeron con seguridad (App.contrasteDomicilio). Y las
 * cifras coladas en el nombre de la calle («MAJ0R») se arreglan antes de buscarla en el callejero
 * (App.letrasDeLaCalle). Todo lo tocado o dudoso devuelve una nota: queda en ámbar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { callejero, restoDomicilio, contrasteDomicilio } = raiz.App;

  const FRASE = {
    sinNumero: 'No se ha leído el número de la calle: revisa el número, el piso y la puerta.',
    sinForma: (resto) =>
      `El final de la dirección («${resto}») no tiene forma de número, piso y puerta: revísalo.`,
    reparado: (leido, ahora) =>
      `El final de la dirección se leyó «${leido}» y se ha corregido a «${ahora}»: compruébalo.`,
    numeroDeLaCalle:
      'La calle acaba en un número y el portal es el siguiente: no se puede dar por bueno sin revisarlo.',
    pocaSeguridad: 'El número, el piso o la puerta se leyeron con poca seguridad: compruébalos.',
  };

  // Donde empieza el final: la primera pieza (que no sea la del tipo de vía) con cifra delante o «S/N».
  const ARRANQUE_DEL_FINAL = /\s((?:S\s*\/?\s*N\b|N[ºO°]\s*\d|\d)\S*.*)$/i;

  /** Lo que va detrás de la calle, con el tipo que tiene en el callejero (ya limpio: «PO 2», «OOO 3»). */
  const restoLimpio = (calle) => (calle.validada ? calle.resto : callejero.partir(calle.texto).resto);

  /** El final tal como se leyó, antes de que se limpiara para el callejero: es lo que hay que reparar y contrastar. */
  const restoLeido = (leido) => ARRANQUE_DEL_FINAL.exec(leido)?.[1].trim() ?? '';

  /** El texto con su final cambiado por `nuevo` (si el texto acaba en `resto`). */
  const conFinal = (texto, resto, nuevo) =>
    resto && texto.endsWith(resto) ? `${texto.slice(0, texto.length - resto.length)}${nuevo}` : texto;

  /** El final sin la primera pieza, que el callejero puso dos veces al escribir la calle oficial. */
  const sinLaPrimeraPieza = (final) => final.split(' ').slice(1).join(' ');

  /**
   * @param {{texto: string, validada: boolean, cambiada: boolean, oficial: string, resto: string}} calle
   *   la dirección tras App.callejero.corregir
   * @param {string} leido  la dirección tal como se leyó, antes del callejero
   * @param {object[]} [palabras]  las palabras del motor con su caja y su confianza, si se tienen
   * @returns {{texto: string, notas: string[]}}  la dirección con el final arreglado y por qué dudar de él
   */
  function revisar(calle, leido, palabras = []) {
    const limpio = restoLimpio(calle);
    const resto = restoLeido(leido) || limpio;
    const final = restoDomicilio.analizar(resto);
    if (!final.texto) return { texto: calle.texto, notas: [FRASE.sinNumero] };
    const notas = [];
    let nuevo = final.texto;
    if (!final.completo) notas.push(FRASE.sinForma(resto));
    else if (final.reparado) notas.push(FRASE.reparado(resto, final.texto));
    if (restoDomicilio.repiteElNumeroDeLaCalle(calle.oficial, final.texto)) {
      notas.push(FRASE.numeroDeLaCalle);
      if (calle.cambiada) nuevo = sinLaPrimeraPieza(final.texto);
    }
    if (final.completo && contrasteDomicilio.tramoSeguro(palabras, resto) === false)
      notas.push(FRASE.pocaSeguridad);
    // Con la calle corregida por el callejero, el final del texto es el limpio; si no, el que se leyó.
    const sustituido = calle.cambiada ? limpio : resto;
    return { texto: final.reparado ? conFinal(calle.texto, sustituido, nuevo) : calle.texto, notas };
  }

  raiz.App.domicilioFinal = { revisar };
})(typeof window !== 'undefined' ? window : globalThis);
