/**
 * App.buscadoresAnverso — el sexo y la fecha de validez impresos en el anverso de un documento de identidad,
 * buscados por su rótulo en los idiomas habituales (SEXO/SEX/SEXE; VALIDEZ, VALID UNTIL, CADUCIDAD, EXPIRY…) y, la
 * validez, leída con las cifras que el OCR confunde con letras (O, I, l, S, B). El valor va pegado al rótulo o
 * abre la línea siguiente; una validez fuera de lo plausible se descarta y, si quedan dos candidatas distintas,
 * no se elige ninguna. Funciones puras sobre las líneas de App.textoOcr.preparar.
 */
(function (raiz) {
  'use strict';

  const { buscadores, fechas } = raiz.App;
  const { clave } = raiz.Kit.texto;
  const { ESTADO } = raiz.App.constantes;

  const UN_ROTULO_DE_VALIDEZ = [
    'validez(?:[\\s/]*tarjeta)?',
    'validesa',
    'validity',
    'valid[oa]?[\\s/]*(?:hasta|until|till|thru|to)',
    'valid(?=[\\s:/.-]*\\d)',
    'caducidad',
    'caducitat',
    '(?:card[\\s/]*)?expiry',
    'expira[ct]ion',
    'expires?',
  ].join('|');
  // Uno o varios rótulos seguidos («VALIDEZ / VALIDITY»): el valor va tras el último.
  const ROTULO = new RegExp(
    `(?<![a-z])(?:${UN_ROTULO_DE_VALIDEZ})(?![a-z])(?:[\\s/:.-]*(?:${UN_ROTULO_DE_VALIDEZ})(?![a-z]))*`,
    'g',
  );
  const ROTULO_DE_SEXO = /(?<![a-z])sex[oe]?(?![a-z])(?:[\s/:.-]*sex[oe]?(?![a-z]))*/g;
  const VALOR_DE_SEXO = /^[\s:/.-]*([mf])(?![a-z0-9])/;
  const RELLENO_DE_ROTULO = /\b(?:fecha|de|del|date|of|data)\b/g; // puede preceder al rótulo sin ser otro campo
  const MAX_RESTO_DE_SEXO = 60; // un rótulo seguido de más texto que esto no tiene su valor en la línea de abajo
  const CIFRA = '[0-9oilsb]'; // lo que el OCR confunde con una cifra
  const FECHA = `(${CIFRA}{1,2})[\\s./-]{1,3}(${CIFRA}{1,2})[\\s./-]{1,3}([12il]${CIFRA}{3})(?![0-9a-z])`;
  const FECHA_TRAS_ROTULO = new RegExp(`^[\\s:/.-]*${FECHA}`);
  const FECHA_CUALQUIERA = new RegExp(`(?<![0-9a-z])${FECHA}`, 'g');
  const MIN_CIFRAS_REALES = 4; // con menos de 4 de las 8 cifras de verdad, el parecido con una fecha es casualidad
  const ANIO_MINIMO = 1900;
  const ANIO_MAXIMO = 2100;
  const DIGITO_DE = Object.freeze({ o: 0, i: 1, l: 1, s: 5, b: 8 });

  /** El número de un grupo de cifras con erratas (y cuántas eran cifras de verdad), o null si trae otra letra. */
  function numeroDe(grupo) {
    let valor = 0;
    let reales = 0;
    for (const caracter of grupo) {
      const digito = /\d/.test(caracter) ? Number(caracter) : DIGITO_DE[caracter];
      if (digito === undefined) return null;
      if (/\d/.test(caracter)) reales += 1;
      valor = valor * 10 + digito;
    }
    return { valor, reales };
  }

  /** La fecha de calendario de una coincidencia de FECHA; null si no existe o el OCR «inventó» demasiadas cifras. */
  function fechaDe(coincidencia) {
    const [dia, mes, anio] = coincidencia.slice(1, 4).map(numeroDe);
    if (!dia || !mes || !anio) return null;
    if (dia.reales + mes.reales + anio.reales < MIN_CIFRAS_REALES) return null;
    if (anio.valor < ANIO_MINIMO || anio.valor > ANIO_MAXIMO) return null;
    const fecha = new Date(Date.UTC(anio.valor, mes.valor - 1, dia.valor));
    const existe = fecha.getUTCMonth() === mes.valor - 1 && fecha.getUTCDate() === dia.valor;
    return existe ? fecha : null;
  }

  /** ¿Lo que hay antes del rótulo es nada, o solo relleno («fecha de»)? Solo entonces el valor puede estar debajo. */
  const abreLaLinea = (antes) => !/[a-z0-9]/.test(antes.replace(RELLENO_DE_ROTULO, ''));

  /** La fecha de la línea siguiente cuando el rótulo está solo (o con otros rótulos) y a su derecha no hay cifras. */
  function fechaAbajo(linea, rotulo, siguiente) {
    const resto = linea.slice(rotulo.index + rotulo[0].length);
    if (!siguiente || !abreLaLinea(linea.slice(0, rotulo.index)) || /\d/.test(resto)) return null;
    const debajo = FECHA_TRAS_ROTULO.exec(siguiente);
    if (!debajo) return null;
    // Con otros rótulos a la derecha la fila de abajo trae varias fechas y no se sabe cuál es: solo vale si hay una.
    const varias = /[a-z]/.test(resto) && [...siguiente.matchAll(FECHA_CUALQUIERA)].length !== 1;
    return varias ? null : fechaDe(debajo);
  }

  /** Las fechas que siguen a un rótulo, de la misma línea o de la de abajo. */
  function fechasDeLinea(linea, siguiente) {
    const halladas = [];
    for (const rotulo of linea.matchAll(ROTULO)) {
      const pegada = FECHA_TRAS_ROTULO.exec(linea.slice(rotulo.index + rotulo[0].length));
      halladas.push(pegada ? fechaDe(pegada) : fechaAbajo(linea, rotulo, siguiente));
    }
    return halladas;
  }

  const comoTexto = (fecha) =>
    [fecha.getUTCDate(), fecha.getUTCMonth() + 1, fecha.getUTCFullYear()]
      .map((numero, i) => String(numero).padStart(i === 2 ? 4 : 2, '0'))
      .join('/');

  /**
   * La validez del anverso como «dd/mm/aaaa», o '' si no hay una sola candidata plausible. `nacimiento` es la fecha
   * ya leída («dd/mm/aaaa») o ''; `hoy`, la fecha de la lectura.
   */
  function validez(lineas, nacimiento, hoy) {
    const textos = lineas.map((linea) => clave(linea.texto));
    const nacio = fechas.leer(nacimiento ?? '');
    const fechaNacimiento = nacio.estado === ESTADO.VALIDO ? nacio.valor : null;
    const vistas = new Map();
    textos.forEach((linea, i) => {
      for (const fecha of fechasDeLinea(linea, textos[i + 1])) {
        if (fecha && buscadores.validezPlausible(fecha, fechaNacimiento, hoy))
          vistas.set(fecha.getTime(), fecha);
      }
    });
    return vistas.size === 1 ? comoTexto([...vistas.values()][0]) : '';
  }

  /** Los valores de sexo («m» o «f») que siguen a un rótulo de la línea, pegados o abajo. */
  function sexosDeLinea(linea, siguiente) {
    const valores = [];
    for (const rotulo of linea.matchAll(ROTULO_DE_SEXO)) {
      const resto = linea.slice(rotulo.index + rotulo[0].length);
      const pegado = VALOR_DE_SEXO.exec(resto);
      const abajo = pegado ? null : sexoAbajo(linea, rotulo, resto, siguiente);
      const valor = pegado ?? abajo;
      if (valor) valores.push(valor[1].toUpperCase());
    }
    return valores;
  }

  /** El valor de la línea de abajo si el rótulo abre la suya y a su derecha no hay cifras ni mucho texto. */
  function sexoAbajo(linea, rotulo, resto, siguiente) {
    if (!siguiente || !abreLaLinea(linea.slice(0, rotulo.index))) return null;
    if (/\d/.test(resto) || resto.length > MAX_RESTO_DE_SEXO) return null;
    return VALOR_DE_SEXO.exec(siguiente);
  }

  /** El sexo («M» o «F») del anverso, o '' si no hay rótulo, el valor no es una M o F sola, o salen los dos. */
  function sexo(lineas) {
    const textos = lineas.map((linea) => clave(linea.texto));
    const vistos = new Set(textos.flatMap((linea, i) => sexosDeLinea(linea, textos[i + 1])));
    return vistos.size === 1 ? [...vistos][0] : '';
  }

  raiz.App.buscadoresAnverso = { validez, sexo };
})(typeof window !== 'undefined' ? window : globalThis);
