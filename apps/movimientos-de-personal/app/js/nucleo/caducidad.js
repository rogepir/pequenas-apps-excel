/**
 * App.caducidad — ¿está en vigor el documento de identidad que se ha leído? (O-06, L-16). Además de caducado,
 * a punto de caducar (30 días o menos) y vigente, señala como «a revisar» una fecha que no es de un documento
 * normal: del año 9000 en adelante o el 31/12/1999 (los DNI sin caducidad) y cualquiera anterior a 2006 (la
 * primera validez real: una fecha más antigua es una lectura equivocada). Funciones puras: «hoy» se pasa.
 */
(function (raiz) {
  'use strict';

  const { ESTADO, DIAS_AVISO_CADUCIDAD } = raiz.App.constantes;
  const { fechas } = raiz.App;
  const { plural } = raiz.Kit.texto;
  const { diasEntre, corta } = raiz.Kit.fechas;

  const PRIMER_ANIO_REAL = 2006;
  const ANIO_SIN_CADUCIDAD = 9000; // desde aquí, una fecha puesta para decir «permanente»
  const ULTIMO_DIA_DE_1999 = { anio: 1999, mes: 11, dia: 31 }; // el mes de Date empieza en 0

  const resultado = (estado, fecha = null, mensaje = '') => ({ estado, fecha, mensaje });

  const esUltimoDiaDe1999 = (f) =>
    f.getUTCFullYear() === ULTIMO_DIA_DE_1999.anio &&
    f.getUTCMonth() === ULTIMO_DIA_DE_1999.mes &&
    f.getUTCDate() === ULTIMO_DIA_DE_1999.dia;

  /** El estado, si la fecha no es la de un documento normal; null si lo es. */
  function raro(fecha) {
    if (fecha.getUTCFullYear() >= ANIO_SIN_CADUCIDAD || esUltimoDiaDe1999(fecha)) {
      return resultado(
        ESTADO.REVISAR,
        fecha,
        'no trae una fecha de caducidad normal (¿documento permanente?). Compruébalo en el documento.',
      );
    }
    if (fecha.getUTCFullYear() < PRIMER_ANIO_REAL) {
      return resultado(
        ESTADO.REVISAR,
        fecha,
        `la fecha de validez leída (${corta(fecha)}) no es posible. Compruébala en el documento.`,
      );
    }
    return null;
  }

  /**
   * Estado de la validez leída (`texto`, «dd/mm/aaaa») a fecha de `hoy`: { estado, fecha, mensaje }. El estado es
   * caducado, caduca pronto, vigente, a revisar o vacío (no hay fecha que valga); el mensaje sigue a «Documento…».
   */
  function evaluar(texto, hoy) {
    const leida = fechas.leer(texto);
    if (leida.estado !== ESTADO.VALIDO) return resultado(ESTADO.VACIO);
    const fecha = leida.valor;
    const dudosa = raro(fecha);
    if (dudosa) return dudosa;
    const dias = diasEntre(hoy, fecha);
    if (dias < 0) {
      const hace = plural(-dias, 'día', 'días');
      return resultado(
        ESTADO.CADUCADO,
        fecha,
        `caducó el ${corta(fecha)} (hace ${hace}). Pide al trabajador el documento renovado antes de dar el alta.`,
      );
    }
    if (dias <= DIAS_AVISO_CADUCIDAD) {
      const cuando = dias === 0 ? 'hoy' : `en ${plural(dias, 'día', 'días')}`;
      const mensaje = `caduca ${cuando} (${corta(fecha)}). Avisa al trabajador de que tiene que renovarlo.`;
      return resultado(ESTADO.PRONTO, fecha, mensaje);
    }
    return resultado(ESTADO.VIGENTE, fecha, `en vigor hasta el ${corta(fecha)}.`);
  }

  raiz.App.caducidad = { evaluar };
})(typeof window !== 'undefined' ? window : globalThis);
