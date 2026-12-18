/**
 * App.mrzLineas — encontrar las líneas de una zona de lectura mecánica (MRZ) entre las de un texto de OCR: qué
 * líneas «parecen» MRZ, cómo se limpian, y cuáles son la primera, la segunda y la tercera de una tarjeta (TD1)
 * aunque el OCR las haya devuelto en otro orden o con basura entre ellas. Cada línea candidata se puntúa por lo
 * que tendría que tener su sitio (país, fechas, «<<» en los nombres) y se elige la combinación que más suma.
 * Funciones puras, sin saber nada de los datos que lleva cada línea (eso es App.mrzDatos).
 */
(function (raiz) {
  'use strict';

  const RELLENO = '<';
  const NO_MRZ = /[^A-Z0-9<]/g;
  const MIN_LARGO_PARECIDA = 20;
  const PROPORCION_PARECIDA = 0.8;
  const PALABRA_LARGA = 10; // una línea de MRZ es una «palabra» larga: lo corto que la rodea es ruido
  const PALABRA_RUIDO = 2;
  const LARGO_TD1 = 30;
  const MAX_CANDIDATAS = 6;
  const MIN_LINEAS_TD1 = 3;
  const DOCUMENTO_EN_TEXTO = /[XYZ]\d{7}[A-Z]|\d{8}[A-Z]/;
  // Lo que el OCR lee en lugar de una cifra (la «T» por un 7 solo vale en una zona de lectura).
  const LETRA_A_CIFRA = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6', T: '7' };
  const CIFRA_A_LETRA = { 0: 'O', 1: 'I', 5: 'S', 8: 'B', 2: 'Z', 6: 'G' };
  // Puntos que da cada pista a la línea que la lleva (la 1.ª, la 2.ª o la 3.ª de una tarjeta).
  const PUNTOS = Object.freeze({
    inicioI: 2,
    pais: 3,
    cabecera: 2,
    documento: 3,
    fechaYSexo: 6,
    fecha: 2,
    sexo: 2,
    paisEnLinea2: 2,
    nombres: 4,
    sinCifras: 3,
    pocasCifras: 1,
    letras: 2,
  });
  const MAX_CIFRAS_EN_NOMBRES = 2;
  const MIN_LETRAS_EN_NOMBRES = 8;

  /** La línea tal como la devuelve el OCR → solo A-Z, 0-9 y «<»; lo demás cuenta como relleno. */
  function limpiarLinea(texto) {
    const palabras = String(texto).toUpperCase().split(/\s+/).filter(Boolean);
    const hayLarga = palabras.some((palabra) => palabra.length >= PALABRA_LARGA);
    const utiles = hayLarga ? palabras.filter((palabra) => palabra.length > PALABRA_RUIDO) : palabras;
    return utiles
      .join('')
      .replace(/[«»‹›]/g, RELLENO)
      .replace(NO_MRZ, RELLENO);
  }

  /** ¿Parece una línea de MRZ? Al menos 20 caracteres, algún «<» y casi todo letras, cifras y «<». */
  function parecida(texto) {
    const compacta = String(texto).toUpperCase().replace(/\s+/g, '');
    if (compacta.length < MIN_LARGO_PARECIDA || !compacta.includes(RELLENO)) return false;
    const validos = [...compacta].filter((caracter) => /[\p{L}\p{N}<]/u.test(caracter)).length;
    return validos / compacta.length > PROPORCION_PARECIDA;
  }

  /** Las líneas de un texto que parecen MRZ, ya limpias y sin cambiar su largo. */
  const candidatas = (texto) =>
    String(texto ?? '')
      .split(/\r?\n/)
      .filter(parecida)
      .map(limpiarLinea);

  /** Lleva la línea a `largo` caracteres: rellena con «<» o recorta. */
  const ajustar = (linea, largo) => linea.padEnd(largo, RELLENO).slice(0, largo);

  const comoCifras = (texto) => [...texto].map((caracter) => LETRA_A_CIFRA[caracter] ?? caracter).join('');
  const comoLetras = (texto) => [...texto].map((caracter) => CIFRA_A_LETRA[caracter] ?? caracter).join('');

  function puntosDeLinea1(linea) {
    let puntos = 0;
    if (linea.startsWith('I')) puntos += PUNTOS.inicioI;
    if (['ESP', 'E<<'].includes(linea.slice(2, 5))) puntos += PUNTOS.pais;
    if (/^I[DA<][A-Z]{3}/.test(linea)) puntos += PUNTOS.cabecera;
    if (DOCUMENTO_EN_TEXTO.test(linea.slice(15))) puntos += PUNTOS.documento;
    return puntos;
  }

  function puntosDeLinea2(linea) {
    let puntos = 0;
    if (/^\d{7}[MF<]\d{7}/.test(linea))
      return PUNTOS.fechaYSexo + (/^.{15}[A-Z]{3}/.test(linea) ? PUNTOS.paisEnLinea2 : 0);
    if (/^\d{6}/.test(linea)) puntos += PUNTOS.fecha;
    if ('MF<'.includes(linea[7])) puntos += PUNTOS.sexo;
    if (/^.{15}[A-Z]{3}/.test(linea)) puntos += PUNTOS.paisEnLinea2;
    return puntos;
  }

  function puntosDeLinea3(linea) {
    let puntos = 0;
    if (linea.replace(/<+$/, '').includes('<<')) puntos += PUNTOS.nombres;
    const cifras = (linea.match(/\d/g) ?? []).length;
    const letras = (linea.match(/[A-Z]/g) ?? []).length;
    if (cifras === 0) puntos += PUNTOS.sinCifras;
    else if (cifras <= MAX_CIFRAS_EN_NOMBRES) puntos += PUNTOS.pocasCifras;
    if (letras >= MIN_LETRAS_EN_NOMBRES) puntos += PUNTOS.letras;
    return puntos;
  }

  /**
   * Las tres líneas de una tarjeta (TD1) entre las candidatas: se prueban todas las combinaciones (en cualquier
   * orden, con las seis últimas como mucho) y gana la que más puntos suma. Devuelve [línea 1, 2 y 3] tal como
   * estaban (sin ajustar al largo), o null si hay menos de tres.
   */
  function elegirTd1(limpias) {
    if (limpias.length < MIN_LINEAS_TD1) return null;
    const lineas = limpias.slice(-MAX_CANDIDATAS);
    const ajustadas = lineas.map((linea) => ajustar(linea, LARGO_TD1));
    let mejor = null;
    let mejorPuntos = -1;
    for (const i of ajustadas.keys())
      for (const j of ajustadas.keys())
        for (const k of ajustadas.keys()) {
          if (i === j || i === k || j === k) continue;
          const puntos =
            puntosDeLinea1(ajustadas[i]) + puntosDeLinea2(ajustadas[j]) + puntosDeLinea3(ajustadas[k]);
          if (puntos > mejorPuntos) {
            mejorPuntos = puntos;
            mejor = [lineas[i], lineas[j], lineas[k]];
          }
        }
    return mejor;
  }

  raiz.App.mrzLineas = {
    RELLENO,
    parecida,
    limpiarLinea,
    candidatas,
    ajustar,
    comoCifras,
    comoLetras,
    elegirTd1,
  };
})(typeof window !== 'undefined' ? window : globalThis);
