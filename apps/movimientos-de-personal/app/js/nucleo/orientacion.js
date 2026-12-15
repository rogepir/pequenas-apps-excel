/**
 * App.orientacion — de qué lado está la foto de un documento (O-02). Se lee la imagen tal cual y, si el texto no
 * parece el de un documento, girada; se queda la lectura bien orientada con más indicios de ser un documento y,
 * a igualdad, la de más confianza del motor. Las pistas de la geometría ahorran lecturas: palabras más altas que
 * anchas son texto tumbado (se prueba de lado, no del revés) y una MRZ por encima del resto del texto es una
 * foto boca abajo (se prueba solo del revés). Las fotos algo torcidas se enderezan aparte (App.inclinacion).
 * Funciones puras: la pantalla gira la imagen y llama al motor; aquí solo se decide.
 */
(function (raiz) {
  'use strict';

  const { clasificador, mrzLineas, mrz, renglones } = raiz.App;

  /** Orden de prueba si no hay pistas: primero como viene, después del revés (lo más habitual) y de lado. */
  const ANGULOS = Object.freeze([0, 180, 90, 270]);
  const TRAS_TUMBADO = Object.freeze([270, 90]); // el texto está de lado: del revés no se arregla
  const TRAS_MRZ_ABAJO = Object.freeze([180]); // la MRZ va al pie: si está arriba, la foto está del revés
  const INDICIOS_SUFICIENTES = 3; // con tantas palabras clave reconocidas no hace falta probar más giros
  const PESO_INDICIO = 100; // un indicio vale más que cualquier diferencia de confianza (0-100)
  const MIN_CAJAS_TUMBADO = 4;

  const mediana = (numeros) => {
    const ordenados = [...numeros].sort((a, b) => a - b);
    const medio = ordenados.length / 2;
    return ordenados.length % 2 === 1
      ? ordenados[Math.floor(medio)]
      : (ordenados[medio - 1] + ordenados[medio]) / 2;
  };

  /** ¿La mayoría de las palabras son más altas que anchas? Entonces el texto está de lado. */
  function textoTumbado(palabras) {
    const aspectos = renglones
      .comoCajas(palabras)
      .filter((caja) => caja.alto > 0)
      .map((caja) => (caja.x1 - caja.x0) / caja.alto);
    return aspectos.length >= MIN_CAJAS_TUMBADO && mediana(aspectos) < 1;
  }

  /** ¿Las líneas de la MRZ están por encima del resto del texto? Entonces la foto está del revés. */
  function mrzBocaAbajo(palabras) {
    const cajas = renglones.comoCajas(palabras);
    const banda = cajas.filter((caja) => mrzLineas.parecida(caja.texto));
    const resto = cajas.filter((caja) => !mrzLineas.parecida(caja.texto));
    if (banda.length === 0 || resto.length === 0) return false;
    return mediana(banda.map((c) => c.centroY)) < mediana(resto.map((c) => c.centroY));
  }

  const bienOrientada = (lectura) => !textoTumbado(lectura.palabras) && !mrzBocaAbajo(lectura.palabras);

  /** ¿Hay una MRZ creíble en la lectura? Entonces sirve aunque el resto sea ilegible. */
  const tieneMrz = (lectura) => mrz.hayZona(lectura.texto);

  const puntuar = (lectura) => clasificador.indicios(lectura.texto) * PESO_INDICIO + lectura.confianza;

  /** ¿Esta lectura ya parece un documento del derecho? Entonces no se prueban más giros. */
  const esSuficiente = (lectura) =>
    bienOrientada(lectura) &&
    (tieneMrz(lectura) || clasificador.indicios(lectura.texto) >= INDICIOS_SUFICIENTES);

  /** Los giros por probar, por orden, tras la primera lectura (sin giro): las pistas de la geometría los acortan. */
  function girosTrasLaPrimera(lectura) {
    if (textoTumbado(lectura.palabras)) return TRAS_TUMBADO;
    if (mrzBocaAbajo(lectura.palabras)) return TRAS_MRZ_ABAJO;
    return ANGULOS.slice(1);
  }

  /** El siguiente giro que probar con las lecturas hechas, o null si ya no queda ninguno. */
  function siguienteGiro(lecturas) {
    if (lecturas.length === 0) return ANGULOS[0];
    const probados = new Set(lecturas.map((lectura) => lectura.angulo));
    const pendientes = girosTrasLaPrimera(lecturas[0]).filter((angulo) => !probados.has(angulo));
    return pendientes[0] ?? null;
  }

  /** De varias lecturas { angulo, texto, confianza, palabras } se queda con la mejor (las bien orientadas primero). */
  function elegir(lecturas) {
    const derechas = lecturas.filter(bienOrientada);
    const candidatas = derechas.length > 0 ? derechas : lecturas;
    return candidatas.reduce((mejor, lectura) => (puntuar(lectura) > puntuar(mejor) ? lectura : mejor));
  }

  raiz.App.orientacion = {
    ANGULOS,
    textoTumbado,
    mrzBocaAbajo,
    esSuficiente,
    siguienteGiro,
    elegir,
  };
})(typeof window !== 'undefined' ? window : globalThis);
