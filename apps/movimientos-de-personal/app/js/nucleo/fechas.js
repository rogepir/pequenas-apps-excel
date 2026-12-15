/**
 * App.fechas — leer fechas dd/mm/aaaa, calcular edades y estado de caducidad (M-05, M-07).
 * Todas las fechas son UTC a medianoche, como las que escribe ExcelJS. No usa el reloj: «hoy» se pasa.
 * El calendario (días que existen, diferencia de días, texto dd/mm/aaaa) es de Kit.texto y Kit.fechas.
 */
(function (raiz) {
  'use strict';

  const { ESTADO, ANIO_MIN, ANIO_MAX, ANIO_PERMANENTE, DIAS_AVISO_CADUCIDAD } = raiz.App.constantes;
  const { texto: T, fechas: calendario } = raiz.Kit;
  // El kit, por defecto, solo admite 2000-2100 y varios formatos; aquí los años van de 1900 a 9999 (M-07)
  // y solo vale «dd/mm/aaaa» con el mismo separador: lo demás se señala como «a revisar».
  const OPCIONES_FECHA = { anioMin: ANIO_MIN, anioMax: ANIO_MAX, soloEspanola: true };

  const resultado = (estado, valor = null, mensaje = '') => ({ estado, valor, mensaje });

  /**
   * Lee «dd/mm/aaaa», «dd-mm-aaaa» o «dd.mm.aaaa» (día y mes de una cifra valen).
   * Devuelve { estado, valor: Date|null, mensaje }; el estado es válido, a revisar, vacío o fecha imposible.
   */
  function leer(texto) {
    const limpio = T.limpiar(texto);
    if (limpio === '') return resultado(ESTADO.VACIO);
    const partes = T.partesDeFecha(limpio, OPCIONES_FECHA);
    if (!partes) return resultado(ESTADO.REVISAR, null, 'Escribe la fecha como dd/mm/aaaa.');
    if (partes.anio < ANIO_MIN) {
      return resultado(ESTADO.IMPOSIBLE, null, `El año no puede ser anterior a ${ANIO_MIN}.`);
    }
    const fecha = T.fecha(limpio, OPCIONES_FECHA);
    if (!fecha) return resultado(ESTADO.IMPOSIBLE, null, 'Esa fecha no existe en el calendario.');
    return resultado(ESTADO.VALIDO, fecha);
  }

  /** Años cumplidos en `fecha`. Un nacido el 29/02 cumple el 29/02 y, en años no bisiestos, el 01/03. */
  function edadEn(nacimiento, fecha) {
    const antesDelCumple =
      fecha.getUTCMonth() < nacimiento.getUTCMonth() ||
      (fecha.getUTCMonth() === nacimiento.getUTCMonth() && fecha.getUTCDate() < nacimiento.getUTCDate());
    return fecha.getUTCFullYear() - nacimiento.getUTCFullYear() - (antesDelCumple ? 1 : 0);
  }

  const esPermanente = (fecha) =>
    fecha.getUTCFullYear() === ANIO_PERMANENTE && fecha.getUTCMonth() === 0 && fecha.getUTCDate() === 1;

  /**
   * Estado de caducidad de un documento respecto a `hoy` (M-05).
   * Estados: vigente, caduca pronto, caducado, permanente, fecha imposible, a revisar, vacío.
   */
  function caducidad(texto, hoy) {
    const fecha = leer(texto);
    if (fecha.estado !== ESTADO.VALIDO) return fecha;
    if (esPermanente(fecha.valor)) return resultado(ESTADO.PERMANENTE, fecha.valor, 'Sin caducidad.');
    const dias = calendario.diasEntre(hoy, fecha.valor);
    if (dias < 0)
      return resultado(ESTADO.CADUCADO, fecha.valor, `Caducó hace ${T.plural(-dias, 'día', 'días')}.`);
    if (dias <= DIAS_AVISO_CADUCIDAD) {
      const cuando = dias === 0 ? 'hoy' : `en ${T.plural(dias, 'día', 'días')}`;
      return resultado(ESTADO.PRONTO, fecha.valor, `Caduca ${cuando}.`);
    }
    return resultado(ESTADO.VIGENTE, fecha.valor, '');
  }

  /**
   * Días que han pasado desde una fecha guardada como «aaaa-mm-dd» (M-12), o null si el texto no es una fecha
   * legible: quien llama decide qué hacer entonces.
   */
  function diasDesdeIso(iso, hoy) {
    const fecha = T.fecha(iso);
    return fecha ? calendario.diasEntre(fecha, hoy) : null;
  }

  raiz.App.fechas = { leer, edadEn, caducidad, diasDesdeIso };
})(typeof window !== 'undefined' ? window : globalThis);
