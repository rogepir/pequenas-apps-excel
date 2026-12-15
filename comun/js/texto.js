/**
 * Kit.texto — limpiar y normalizar lo que llega de un Excel: textos, números y fechas.
 * Funciones puras: no tocan la pantalla ni el navegador, se pueden probar en Node.
 */
(function (raiz) {
  'use strict';

  const MAX_LETRAS_CELDA = 2000;
  const ANIO_MIN = 2000;
  const ANIO_MAX = 2100;
  const ERRORES_EXCEL = /^#(N\/A|REF!|¡REF!|DIV\/0!|VALUE!|¡VALOR!|NAME\?|¿NOMBRE\?|NULL!|NUM!|¡NUM!)$/i;
  const FILA_TOTAL = /^(total|totales|subtotal|suma|resumen)\b/;
  const FECHA_ISO = /^(?<anio>\d{4})-(?<mes>\d{1,2})-(?<dia>\d{1,2})/;
  const FECHA_ESPANOLA = /^(?<dia>\d{1,2})[/.-](?<mes>\d{1,2})[/.-](?<anio>\d{4})/;
  // El mismo separador dos veces (\k<sep>) y nada detrás: «05/03-2026» y «05/03/2026 8:00» no valen.
  const FECHA_ESPANOLA_ESTRICTA = /^(?<dia>\d{1,2})(?<sep>[/.-])(?<mes>\d{1,2})\k<sep>(?<anio>\d{4})$/;

  /** Forma de comparar textos: sin acentos, sin mayúsculas y sin espacios de sobra. */
  function clave(valor) {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /** Quita caracteres invisibles y de control, junta espacios y recorta a un máximo razonable. */
  function limpiar(valor, maxLetras = MAX_LETRAS_CELDA) {
    return (
      String(valor ?? '')
        // eslint-disable-next-line no-control-regex -- quitar caracteres de control es justo lo que se busca
        .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\ufeff]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLetras)
    );
  }

  /** Como `limpiar`, pero solo para textos de verdad: cualquier otra cosa (datos guardados dañados) da ''. */
  function limpiarSiEsTexto(valor, maxLetras) {
    return typeof valor === 'string' ? limpiar(valor, maxLetras) : '';
  }

  /** Un texto TODO EN MAYÚSCULAS pasa a llevar solo la primera letra en mayúscula. */
  function enFrase(valor) {
    const texto = limpiar(valor);
    const todoMayusculas = texto.length > 3 && texto === texto.toUpperCase() && /\p{Lu}/u.test(texto);
    return todoMayusculas ? texto.charAt(0) + texto.slice(1).toLowerCase() : texto;
  }

  /**
   * Lee un número escrito a la española o a la inglesa ("1.234,50", "1234.5", "3,10 €").
   * Devuelve NaN si no hay número.
   */
  function numero(valor) {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN;
    let texto = String(valor ?? '').replace(/[€\s\u00a0]/g, '');
    if (texto === '') return NaN;
    if (texto.includes(',')) texto = texto.replace(/\./g, '').replace(',', '.');
    return Number(texto);
  }

  /** Fecha UTC si el día existe en el calendario y el año está entre `anioMin` y `anioMax`; si no, null. */
  function fechaValida(anio, mes, dia, anioMin = ANIO_MIN, anioMax = ANIO_MAX) {
    if (anio < anioMin || anio > anioMax) return null;
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    const coincide =
      fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
    return coincide ? fecha : null;
  }

  /**
   * Separa día, mes y año de un texto sin comprobar que la fecha exista.
   * Por defecto admite «2026-11-25» y «25/11/2026» (con / . o -, aunque se mezclen, y con algo detrás).
   * Con `soloEspanola`: solo «dd/mm/aaaa» entero, con el mismo separador las dos veces.
   * @returns {{anio: number, mes: number, dia: number} | null}
   */
  function partesDeFecha(texto, { soloEspanola = false } = {}) {
    const formatos = soloEspanola ? [FECHA_ESPANOLA_ESTRICTA] : [FECHA_ISO, FECHA_ESPANOLA];
    for (const formato of formatos) {
      const grupos = formato.exec(texto)?.groups;
      if (grupos) return { anio: +grupos.anio, mes: +grupos.mes, dia: +grupos.dia };
    }
    return null;
  }

  /**
   * Lee una fecha en cualquiera de las formas habituales de un Excel: objeto Date, número de serie,
   * "2026-11-25" o "25/11/2026". Las fechas imposibles (31/02) y los años fuera de rango devuelven null.
   * Opciones (todas opcionales; sin ellas, el comportamiento de siempre):
   * `anioMin` y `anioMax` (por defecto 2000 y 2100) y `soloEspanola` (ver `partesDeFecha`).
   */
  function fecha(valor, opciones = {}) {
    const { anioMin = ANIO_MIN, anioMax = ANIO_MAX } = opciones;
    if (valor instanceof Date) {
      return Number.isNaN(valor.getTime())
        ? null
        : fechaValida(valor.getUTCFullYear(), valor.getUTCMonth() + 1, valor.getUTCDate(), anioMin, anioMax);
    }
    if (typeof valor === 'number') return fecha(new Date(Math.round((valor - 25569) * 86400000)), opciones);
    const partes = partesDeFecha(limpiar(valor), opciones);
    return partes && fechaValida(partes.anio, partes.mes, partes.dia, anioMin, anioMax);
  }

  /** "2026-11-25" a partir de una fecha UTC. */
  function fechaIso(f) {
    return f ? f.toISOString().slice(0, 10) : '';
  }

  /**
   * Cantidad con su palabra en singular o plural: plural(2, 'línea', 'líneas') → «2 líneas».
   * Si la frase lleva «#», el número se pone ahí: plural(1, '# línea se ignora', '# líneas se ignoran').
   */
  function plural(cantidad, singular, varias) {
    const forma = cantidad === 1 ? singular : varias;
    return forma.includes('#') ? forma.replace('#', cantidad) : `${cantidad} ${forma}`;
  }

  /** Orden para Array.sort con textos o números: −1, 0 o 1. */
  function comparar(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /** «sopa de ajo» → «Sopa de ajo». */
  function primeraMayuscula(valor) {
    const texto = String(valor ?? '');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  /** 7 → «07». */
  function dosCifras(numero) {
    return String(numero).padStart(2, '0');
  }

  /** «2026-11-25» → «25/11». */
  function diaYMes(iso) {
    const [, mes, dia] = String(iso).split('-');
    return `${dia}/${mes}`;
  }

  /** Hoy según el reloj de la persona, «2026-11-25» (no el día en UTC, que cambia horas antes o después). */
  function hoyIso(ahora = new Date()) {
    return `${ahora.getFullYear()}-${dosCifras(ahora.getMonth() + 1)}-${dosCifras(ahora.getDate())}`;
  }

  function esErrorExcel(valor) {
    return ERRORES_EXCEL.test(limpiar(valor));
  }

  /** Filas de total o resumen que vienen mezcladas con los datos y no son datos. */
  function esFilaTotal(valor) {
    return FILA_TOTAL.test(clave(valor));
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.texto = {
    clave,
    limpiar,
    limpiarSiEsTexto,
    enFrase,
    numero,
    fecha,
    partesDeFecha,
    fechaIso,
    plural,
    comparar,
    primeraMayuscula,
    dosCifras,
    diaYMes,
    hoyIso,
    esErrorExcel,
    esFilaTotal,
  };
})(typeof window !== 'undefined' ? window : globalThis);
