/**
 * Kit.fechas — fechas en castellano y cuentas de calendario con semanas de lunes a domingo.
 * Trabaja con objetos Date en UTC (como los que devuelve Kit.texto.fecha), para que la hora local no cuente.
 */
(function (raiz) {
  'use strict';

  const MS_POR_DIA = 24 * 60 * 60 * 1000;
  const DIAS_POR_SEMANA = 7;
  const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const MESES = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];

  /** Día de la semana de una fecha: 0 = lunes … 6 = domingo. */
  function indiceDia(fecha) {
    return (fecha.getUTCDay() + DIAS_POR_SEMANA - 1) % DIAS_POR_SEMANA;
  }

  function sumarDias(fecha, dias) {
    return new Date(fecha.getTime() + dias * MS_POR_DIA);
  }

  /** Días enteros entre dos fechas (negativo si la segunda es anterior). */
  function diasEntre(desde, hasta) {
    return Math.round((hasta.getTime() - desde.getTime()) / MS_POR_DIA);
  }

  /** Lunes de la semana (de lunes a domingo) en que cae la fecha. */
  function lunesDe(fecha) {
    return sumarDias(fecha, -indiceDia(fecha));
  }

  /** Semanas enteras entre dos lunes (negativo si el segundo es anterior). */
  function semanasEntre(lunesInicial, lunesFinal) {
    return Math.round((lunesFinal.getTime() - lunesInicial.getTime()) / (MS_POR_DIA * DIAS_POR_SEMANA));
  }

  /** «miércoles, 2 de septiembre de 2026». */
  function larga(fecha) {
    return `${DIAS[indiceDia(fecha)]}, ${fecha.getUTCDate()} de ${MESES[fecha.getUTCMonth()]} de ${fecha.getUTCFullYear()}`;
  }

  /** «02/09/2026». */
  function corta(fecha) {
    const dia = String(fecha.getUTCDate()).padStart(2, '0');
    const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
    return `${dia}/${mes}/${fecha.getUTCFullYear()}`;
  }

  /** El día de hoy según el reloj de la persona (`ahora`: un Date), como fecha UTC a medianoche. */
  function desdeLocal(ahora) {
    return new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()));
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.fechas = {
    DIAS,
    MESES,
    DIAS_POR_SEMANA,
    indiceDia,
    sumarDias,
    diasEntre,
    lunesDe,
    semanasEntre,
    larga,
    corta,
    desdeLocal,
  };
})(typeof window !== 'undefined' ? window : globalThis);
