/**
 * App.constantes — límites y valores fijos de las reglas M-01…M-12, juntos y con nombre.
 * Es el único sitio donde se cambia un número de una regla.
 */
(function (raiz) {
  'use strict';

  const ESTADO = Object.freeze({
    VALIDO: 'válido',
    REVISAR: 'a revisar',
    VACIO: 'vacío',
    VIGENTE: 'vigente',
    PRONTO: 'caduca pronto',
    CADUCADO: 'caducado',
    PERMANENTE: 'permanente',
    IMPOSIBLE: 'fecha imposible',
  });

  raiz.App = raiz.App || {};
  raiz.App.constantes = Object.freeze({
    ESTADO,
    /** M-09: máximo de personas en una ronda. */
    MAX_PERSONAS: 10,
    /** M-05: «caduca pronto» = quedan entre 0 y 30 días (ambos incluidos). */
    DIAS_AVISO_CADUCIDAD: 30,
    /** M-05: fecha centinela de un documento sin caducidad. */
    ANIO_PERMANENTE: 9999,
    /** M-07: edad mínima para trabajar, en la fecha de inicio. */
    EDAD_MINIMA: 16,
    ANIO_MIN: 1900,
    ANIO_MAX: 9999,
    /** Jornada en horas por semana. */
    JORNADA_MAXIMA: 40,
    DIAS_VACACIONES_MAX: 365,
    LINEAS_FINIQUITO: 4,
    TIPO_DEVENGO: 'Devengo',
    TIPO_DESCUENTO: 'Descuento',
    IMPORTE_MAXIMO: 1_000_000,
    CANTIDAD_MAXIMA: 100_000,
    /** M-11 y M-12. */
    DIAS_GUARDADO: 120,
    CONTRASENA_MIN: 12,
    PBKDF2_VUELTAS: 600000,
  });
})(typeof window !== 'undefined' ? window : globalThis);
