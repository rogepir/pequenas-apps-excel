/**
 * App.enderezado — foto algo torcida: las cajas de palabras de un renglón inclinado son mucho más altas que el
 * renglón y al rehacer las filas se mezclan dos o tres. Aquí se mide la inclinación con las propias palabras
 * (la pendiente entre cada palabra y la que tiene a su derecha) y se giran las COORDENADAS de las cajas; la foto
 * no se toca. Cada caja recupera su tamaño de verdad (el rectángulo que envuelve a una palabra torcida mezcla su
 * ancho y su alto, y con el giro conocido se pueden separar). Funciones puras sobre cajas
 * `{ x0, y0, x1, y1, alto, centroY }` (las de App.renglones.comoCajas), sin DOM.
 */
(function (raiz) {
  'use strict';

  const GRADOS_MINIMOS = 0.7; // por debajo de esto la foto se considera derecha
  const GRADOS_MAXIMOS = 30;
  const GRADOS_MEDIA_VUELTA = 180;
  const PARES_MINIMOS = 4; // con menos pares de palabras no hay con qué medir
  const HUECO_MAXIMO = 4; // la palabra siguiente ha de estar a menos de tantas alturas
  const ALTURAS_DE_DESNIVEL = 1.5; // y a menos de este desnivel de centros, en alturas
  const TOLERANCIA_GRADOS = 1.5; // un par «de acuerdo» difiere de la mediana en menos de esto
  const MITAD = 0.5; // la mediana ponderada y la parte de pares que han de estar de acuerdo
  const RADIANES_POR_GRADO = Math.PI / GRADOS_MEDIA_VUELTA;
  const UN_CUARTO_DE_VUELTA = Math.PI / 4; // pendientes mayores no son de un renglón

  const centroX = (caja) => (caja.x0 + caja.x1) / 2;

  /** La palabra de la derecha que sigue a `caja` en su renglón (la más cercana en horizontal), o null. */
  function siguiente(caja, cajas) {
    let mejor = null;
    for (const otra of cajas) {
      const separacion = otra.x0 - caja.x1;
      if (otra === caja || separacion < -caja.alto || separacion > HUECO_MAXIMO * caja.alto) continue;
      if (Math.abs(otra.centroY - caja.centroY) > ALTURAS_DE_DESNIVEL * caja.alto) continue;
      if (centroX(otra) - centroX(caja) < caja.alto) continue;
      if (!mejor || otra.x0 < mejor.x0) mejor = otra;
    }
    return mejor;
  }

  /** Las pendientes `{ angulo, peso }` entre cada palabra y la siguiente de su renglón. */
  function pendientes(cajas) {
    const lista = [];
    for (const caja of cajas) {
      const otra = siguiente(caja, cajas);
      if (!otra) continue;
      const dx = centroX(otra) - centroX(caja);
      const angulo = Math.atan2(otra.centroY - caja.centroY, dx);
      if (Math.abs(angulo) < UN_CUARTO_DE_VUELTA) lista.push({ angulo, peso: dx });
    }
    return lista.sort((a, b) => a.angulo - b.angulo);
  }

  /** La mediana de las pendientes, contando más las de las palabras más separadas. */
  function medianaPonderada(lista) {
    const mitad = lista.reduce((suma, { peso }) => suma + peso, 0) * MITAD;
    let acumulado = 0;
    return lista.find(({ peso }) => (acumulado += peso) >= mitad).angulo;
  }

  /**
   * Inclinación del texto en radianes (positiva: los renglones bajan hacia la derecha). 0 si está recto, si hay
   * pocas palabras o si los pares no se ponen de acuerdo (una página de columnas no se puede medir así).
   */
  function inclinacion(cajas) {
    const lista = pendientes(cajas);
    if (lista.length < PARES_MINIMOS) return 0;
    const angulo = medianaPonderada(lista);
    const grados = Math.abs(angulo) / RADIANES_POR_GRADO;
    if (grados < GRADOS_MINIMOS || grados > GRADOS_MAXIMOS) return 0;
    const deAcuerdo = lista.filter(
      ({ angulo: otro }) => Math.abs(otro - angulo) / RADIANES_POR_GRADO <= TOLERANCIA_GRADOS,
    );
    return deAcuerdo.length >= lista.length * MITAD ? angulo : 0;
  }

  /** Alto y ancho de verdad de una palabra con caja `ancho`×`alto` envolviendo a un renglón torcido `angulo`. */
  function medidasReales(ancho, alto, angulo) {
    const cos = Math.cos(angulo);
    const sen = Math.abs(Math.sin(angulo));
    const determinante = cos * cos - sen * sen;
    const altoReal = (alto * cos - ancho * sen) / determinante;
    const anchoReal = (ancho * cos - alto * sen) / determinante;
    return {
      altoReal: Math.min(alto, Math.max(altoReal, 1)),
      anchoReal: Math.min(ancho, Math.max(anchoReal, 1)),
    };
  }

  /** La caja girada `-angulo` alrededor de (cx, cy), con las medidas de la palabra recta. */
  function girar(caja, angulo, [cx, cy]) {
    const cos = Math.cos(angulo);
    const sen = Math.sin(angulo);
    const x = centroX(caja) - cx;
    const y = caja.centroY - cy;
    const nuevoX = cos * x + sen * y + cx;
    const nuevoY = -sen * x + cos * y + cy;
    const { altoReal, anchoReal } = medidasReales(caja.x1 - caja.x0, caja.alto, angulo);
    return {
      ...caja,
      x0: nuevoX - anchoReal / 2,
      x1: nuevoX + anchoReal / 2,
      y0: nuevoY - altoReal / 2,
      y1: nuevoY + altoReal / 2,
      alto: altoReal,
      centroY: nuevoY,
    };
  }

  /** Las cajas como si la foto estuviera recta (las mismas si ya lo está o no se puede medir). */
  function enderezar(cajas) {
    const angulo = inclinacion(cajas);
    if (angulo === 0) return cajas;
    const centro = [
      (Math.min(...cajas.map((c) => c.x0)) + Math.max(...cajas.map((c) => c.x1))) / 2,
      (Math.min(...cajas.map((c) => c.y0)) + Math.max(...cajas.map((c) => c.y1))) / 2,
    ];
    return cajas.map((caja) => girar(caja, angulo, centro));
  }

  raiz.App = raiz.App || {};
  raiz.App.enderezado = { inclinacion, enderezar };
})(typeof window !== 'undefined' ? window : globalThis);
