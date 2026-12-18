/**
 * App.contrasteDomicilio — ¿se leyó el final de la dirección (portal, piso, puerta) con seguridad? El motor da la
 * confianza de cada palabra: si alguna de las que forman ese final se leyó con poca, o con las letras y cifras que
 * más se confunden, no se da por bueno sin revisar. Sin confianzas (un texto suelto, sin cajas) no hay señal y no
 * se opina. Funciones puras sobre las palabras del motor `{ texto, caja, confianza }`.
 */
(function (raiz) {
  'use strict';

  const { renglones, restoDomicilio } = raiz.App;

  const CONFIANZA_MINIMA = 65; // de 0 a 100: por debajo, la palabra se leyó con dudas

  /** Las letras y cifras de la página en orden de lectura, cada una con la confianza de su palabra. */
  function letrasDeLaPagina(palabras) {
    return renglones
      .filasDePalabras(palabras)
      .flat()
      .flatMap((caja) =>
        [...restoDomicilio.plano(caja.texto)].map((letra) => ({ letra, confianza: caja.confianza })),
      );
  }

  /**
   * ¿Aparece el final `resto` en la página y todas las palabras que lo forman se leyeron con confianza?
   * Devuelve `true` o `false`, y `null` si no se puede saber (no hay confianzas o el final no está en las palabras).
   */
  function tramoSeguro(palabras, resto) {
    const buscado = restoDomicilio.plano(resto);
    if (buscado.length === 0 || !(palabras ?? []).some((palabra) => palabra.confianza !== undefined))
      return null;
    const letras = letrasDeLaPagina(palabras);
    const plano = letras.map((l) => l.letra).join('');
    let encontrado = false;
    for (let i = plano.indexOf(buscado); i >= 0; i = plano.indexOf(buscado, i + 1)) {
      encontrado = true;
      const tramo = letras.slice(i, i + buscado.length);
      if (tramo.some(({ confianza }) => !(confianza >= CONFIANZA_MINIMA))) return false;
    }
    return encontrado ? true : null;
  }

  raiz.App.contrasteDomicilio = { CONFIANZA_MINIMA, tramoSeguro };
})(typeof window !== 'undefined' ? window : globalThis);
