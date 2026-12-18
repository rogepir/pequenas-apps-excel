/**
 * App.restoDomicilio — el final de una dirección: portal, escalera, piso y puerta («12 P02 0003», «SN BJ», «7 B ENT 1»).
 * El callejero solo conoce la calle, así que esto es lo único que mira si ese final tiene sentido. El DNI y la
 * tarjeta de residencia lo imprimen siempre con las mismas piezas; lo que no encaje en ninguna no se puede dar por
 * bueno. También arregla las confusiones típicas del OCR (el piso es siempre «P» y dos cifras: «PO2» y «P0 2» son
 * «P02»; «1O» es «10») y dice si ha cambiado algo, porque lo tocado queda para revisar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const MAX_PIEZAS = 6;
  const RE_PORTAL = /^(?:\d{1,5}[A-Z]?|\d{1,4}-\d{1,4}|S\/?N)$/;
  const RE_PLANTA =
    /^(?:P\d{2}|A\d{2}|PBJ|P?BA?J(?:OS?|A)?|BXS?|BAIXOS|ENT?(?:LO|L)?|ENTRESUELO|PR(?:AL|L|INCIPAL)?|AT(?:ICO|IC)?|SAT|SOT|\d{1,2}[ºª]?)$/;
  const RE_ZONA = /^(?:IZQ?|IZDA|DR|DCHA|DTA|ESQ|ESC?|ESCA?|BL|BLQ?|BQ|PAT|PTA?|INT|EXT|CEN|CTR|[A-Z])$/;
  const RE_PUERTA = /^(?:\d{1,4}[A-Zºª]?|[A-Z])$/;
  const RE_PLANTA_CONFUSA = /^P[O0QD][\dOIL]$/;
  const RE_SOLO_P_CERO = /^P[O0QD]$/;
  const RE_UNA_CIFRA = /^\d$/;
  const RE_CIFRAS_CONFUSAS = /^(?=.*\d)[\dOQIL|]{2,5}$/;
  const RE_PUNTUACION_SUELTA = /(?<!\d)[.,;]+|[.,;]+(?!\d)/g; // la que no va entre dos cifras («12,5» es un kilómetro)
  // Las palabras con que se escribe a mano el piso y la puerta («piso tercero», «bajo derecha»): también tienen forma de dirección.
  const PALABRAS_DE_PISO = new Set(
    (
      'PISO PIS PLANTA PUERTA PORTA BAJO BAJOS BAIXOS ATICO SOTANO ENTRESUELO ENTLO ESCALERA ESCALA BLOQUE BLOC ' +
      'PRIMERO PRIMERA SEGUNDO SEGUNDA TERCERO TERCERA CUARTO CUARTA QUINTO QUINTA SEXTO SEXTA SEPTIMO SEPTIMA ' +
      'OCTAVO OCTAVA NOVENO NOVENA DECIMO DECIMA PRIMER TERCER IZQUIERDA DERECHA CENTRO INTERIOR EXTERIOR'
    ).split(' '),
  );
  const BAJOS_CONFUNDIDOS = ['P8J', 'PB1', 'P81'];
  const CIFRA_DE = { O: '0', Q: '0', I: '1', L: '1', '|': '1' };

  const cifras = (texto) => [...texto].map((letra) => CIFRA_DE[letra] ?? letra).join('');

  /** Arregla las piezas: el piso «P0» partido, la planta confusa («PO2») y las cifras escritas con letras. */
  function reparar(piezas) {
    const salida = [];
    for (let i = 0; i < piezas.length; i++) {
      const pieza = piezas[i];
      const siguiente = piezas[i + 1] ?? '';
      if (i > 0 && RE_SOLO_P_CERO.test(pieza) && RE_UNA_CIFRA.test(siguiente)) {
        salida.push(`P0${siguiente}`);
        i++;
      } else if (i > 0 && RE_PLANTA_CONFUSA.test(pieza)) salida.push(`P0${cifras(pieza.slice(2))}`);
      else if (i > 0 && BAJOS_CONFUNDIDOS.includes(pieza)) salida.push('PBJ');
      else salida.push(RE_CIFRAS_CONFUSAS.test(pieza) ? cifras(pieza) : pieza);
    }
    return salida;
  }

  const sinTildes = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const tieneForma = (pieza) =>
    RE_PLANTA.test(pieza) ||
    RE_ZONA.test(pieza) ||
    RE_PUERTA.test(pieza) ||
    PALABRAS_DE_PISO.has(sinTildes(pieza));

  /** ¿Empieza por un portal y todo lo demás es planta, escalera o puerta? */
  const piezasConForma = (piezas) =>
    RE_PORTAL.test(piezas[0]) && piezas.length <= MAX_PIEZAS && piezas.slice(1).every(tieneForma);

  /**
   * Lo que sigue a la calle, reparado y con su veredicto.
   * @param {string} resto  el final tal como se leyó («12 PO2 0003»)
   * @returns {{texto: string, completo: boolean, reparado: boolean}}  `completo`: todas las piezas se reconocen (no
   *   dice que sean las correctas, solo que tienen forma de dirección); `reparado`: se ha cambiado algo de lo leído
   */
  function analizar(resto) {
    const leido = String(resto ?? '')
      .toUpperCase()
      .replace(RE_PUNTUACION_SUELTA, ' ');
    const piezas = leido.split(' ').filter(Boolean);
    if (piezas.length === 0) return { texto: '', completo: false, reparado: false };
    const arregladas = reparar(piezas);
    const texto = arregladas.join(' ');
    return { texto, completo: piezasConForma(arregladas), reparado: texto !== piezas.join(' ') };
  }

  /**
   * La calle oficial acaba en un número («Revolució de Setembre 1868») y el final empieza por ese mismo número: el
   * portal verdadero es el siguiente y no se puede dar por bueno sin mirarlo.
   */
  function repiteElNumeroDeLaCalle(oficial, final) {
    const ultima =
      String(oficial ?? '')
        .split(' ')
        .filter(Boolean)
        .pop() ?? '';
    const primera = final.split(' ').filter(Boolean)[0] ?? '';
    return /\d/.test(ultima) && ultima.toUpperCase() === primera.toUpperCase();
  }

  /** Lo leído sin espacios ni signos y con letras y cifras confundibles igualadas: sirve para buscar un trozo en la página. */
  const plano = (texto) =>
    cifras(
      String(texto ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9|]/g, ''),
    );

  raiz.App.restoDomicilio = { analizar, repiteElNumeroDeLaCalle, plano };
})(typeof window !== 'undefined' ? window : globalThis);
