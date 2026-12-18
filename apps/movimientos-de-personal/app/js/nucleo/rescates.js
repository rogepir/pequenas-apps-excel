/**
 * App.rescates — qué hacer cuando la primera lectura de una página no basta (L-05, L-06). Dos rescates, que
 * solo se piden si faltan esos datos:
 *  - banda de la MRZ: si la zona de lectura de un pasaporte o de la parte de atrás de una tarjeta no sale
 *    limpia, se recorta la franja de abajo y se vuelve a leer ampliada;
 *  - franjas: si en una página que debería traer el IBAN, el domicilio o el NUSS falta ese dato, se lee de
 *    nuevo la página en cuatro franjas con solape, ampliadas;
 *  - número de la calle: si el domicilio se leyó pero a la calle le falta el número, se relee ampliado solo ese
 *    trozo (App.rescateNumero), que sustituye a lo leído en esa fila.
 * Funciones puras: aquí se decide qué recortar y cómo juntar lo releído con lo ya leído; el recorte y la
 * lectura los hace la pantalla.
 */
(function (raiz) {
  'use strict';

  const { clasificador, lecturaPaginas, mrz, mrzLineas, renglones, rescateNumero } = raiz.App;
  const { TIPO } = clasificador;

  const ESCALA = 2; // los rescates se leen al doble
  const LADO_MAXIMO = 4000; // más píxeles de ancho gastan memoria y tiempo sin leer mejor
  const ALTO_BANDA_MRZ = 0.4; // la MRZ ocupa el tercio de abajo de una tarjeta y menos de un pasaporte
  const FRANJAS = 4;
  const SOLAPE = 0.15; // cada franja se alarga esta parte de su alto por arriba y por abajo
  const ALTO_MINIMO = 40; // una página más baja que esto no se relee por franjas
  const MARGEN_DE_BANDA = 0.9; // la banda de la MRZ se recorta con este margen (por el alto de una línea), de 20 píxeles como mínimo
  const MARGEN_MINIMO = 20;
  const MIN_LINEAS_DE_MRZ = 2;
  // Páginas cuya MRZ se rescata (la de una tarjeta va en el reverso; la de un pasaporte, en su página).
  const TIPOS_CON_MRZ = [TIPO.REVERSO, TIPO.PASAPORTE];
  // Qué dato puede traer cada tipo de página: si falta, se relee por franjas.
  const DATOS_DE = Object.freeze({
    [TIPO.BANCO]: ['iban'],
    [TIPO.BANCO_APP]: ['iban'],
    [TIPO.REVERSO]: ['domicilio'],
    [TIPO.SEGURIDAD_SOCIAL]: ['nuss'],
  });

  /** Cuántos controles de la MRZ cuadran (0 si no hay MRZ): sirve para decir si una lectura es mejor. */
  function controlesDeMrz(zona) {
    if (!zona) return -1;
    const controles = [
      zona.controlGlobal,
      zona.numero?.control,
      zona.nacimiento?.control,
      zona.caducidad?.control,
    ];
    return controles.filter(Boolean).length;
  }

  const CONTROLES_DE_MRZ_LIMPIA = 4;
  const mrzLimpia = (zona) => controlesDeMrz(zona) === CONTROLES_DE_MRZ_LIMPIA;

  /**
   * Qué rescates pide una página ya leída.
   * @param {{tipo: string, visual: object, mrz: object|null}} lectura  lo que devuelve App.lecturaPaginas.leer
   * @returns {{banda: boolean, franjas: string[]}}  banda: releer la MRZ; franjas: los datos que faltan
   */
  function planDe(lectura) {
    const banda = TIPOS_CON_MRZ.includes(lectura.tipo) && !mrzLimpia(lectura.mrz);
    const franjas = (DATOS_DE[lectura.tipo] ?? []).filter((dato) => !lectura.visual[dato]);
    return { banda, franjas };
  }

  /**
   * Dónde releer el número de la calle de un reverso al que le falta: `{ recorte, calle, alto }` (ver
   * App.rescateNumero) o null si no hace falta.
   * @param {object} lectura  la página leída
   * @param {object[]} palabras  las palabras del motor con su caja
   */
  const zonaDelNumero = (lectura, palabras, ancho, alto) =>
    lectura.tipo === TIPO.REVERSO ? rescateNumero.zonaDelNumero(palabras, ancho, alto) : null;

  /** La franja de abajo de una página de `ancho`×`alto` píxeles, donde va la MRZ: { x, y, ancho, alto }. */
  function bandaPorDefecto(ancho, alto) {
    const y = Math.round(alto * (1 - ALTO_BANDA_MRZ));
    return { x: 0, y, ancho, alto: alto - y };
  }

  /**
   * La banda de la MRZ. Si se sabe dónde están al menos dos de sus líneas (`palabras` con su caja), se recorta
   * justo ahí con un margen del alto de una línea; si no, la franja de abajo.
   */
  function bandaDeMrz(ancho, alto, palabras = []) {
    const lineas = renglones.comoCajas(palabras).filter((caja) => mrzLineas.parecida(caja.texto));
    if (lineas.length < MIN_LINEAS_DE_MRZ) return bandaPorDefecto(ancho, alto);
    const arriba = Math.min(...lineas.map((c) => c.y0));
    const abajo = Math.max(...lineas.map((c) => c.y1));
    // El margen se mide sobre el alto de una línea (no sobre todo el bloque): con tesseract, líneas de más arriba lo desorientan.
    const margen = Math.max(((abajo - arriba) / lineas.length) * MARGEN_DE_BANDA, MARGEN_MINIMO);
    const y = Math.max(0, Math.floor(arriba - margen));
    return { x: 0, y, ancho, alto: Math.min(alto, Math.ceil(abajo + margen)) - y };
  }

  /** Las cuatro franjas de arriba abajo, cada una con solape sobre sus vecinas. */
  function franjasDe(ancho, alto) {
    if (alto < ALTO_MINIMO) return [];
    const paso = alto / FRANJAS;
    const margen = paso * SOLAPE;
    return Array.from({ length: FRANJAS }, (_, i) => {
      const y = Math.max(0, Math.round(i * paso - margen));
      const fin = Math.min(alto, Math.round((i + 1) * paso + margen));
      return { x: 0, y, ancho, alto: fin - y };
    });
  }

  /** Cuánto ampliar un recorte: el doble, o menos si así se pasaría del ancho máximo. */
  const escalaDe = (recorte) => Math.min(ESCALA, LADO_MAXIMO / Math.max(recorte.ancho, recorte.alto));

  /** Una caja leída en un recorte ampliado, pasada a las coordenadas de la página entera. */
  function enPagina(caja, recorte, escala) {
    return {
      x0: caja.x0 / escala + recorte.x,
      y0: caja.y0 / escala + recorte.y,
      x1: caja.x1 / escala + recorte.x,
      y1: caja.y1 / escala + recorte.y,
    };
  }

  /** La lectura de la página con la MRZ de la banda releída, si la nueva cuadra en más controles. */
  function conBanda(lectura, textoDeBanda, hoy) {
    const nueva = mrz.leer(textoDeBanda, hoy);
    return controlesDeMrz(nueva) > controlesDeMrz(lectura.mrz) ? { ...lectura, mrz: nueva } : lectura;
  }

  // Lo que acompaña a un dato leído en la página (su texto sin corregir y por qué revisarlo).
  const ACOMPANANTES = ['crudos', 'notas'];

  /**
   * La lectura de la página con los datos que le faltaban sacados de las franjas. Solo se aceptan si la
   * relectura sale del mismo tipo de página y el dato pasa su comprobación (la misma que en la primera lectura).
   * Las cajas (`cajas`) no se tocan: hay que calcularlas de nuevo con las palabras de las franjas.
   */
  function conFranjas(lectura, textoDeFranjas, hoy) {
    const releida = lecturaPaginas.leer(textoDeFranjas, hoy);
    if (releida.tipo !== lectura.tipo) return lectura;
    const mejorada = { ...lectura, visual: { ...lectura.visual }, descartados: { ...lectura.descartados } };
    for (const nombre of ACOMPANANTES) mejorada[nombre] = { ...lectura[nombre] };
    let cambiada = false;
    for (const dato of planDe(lectura).franjas) {
      if (!releida.visual[dato]) continue;
      cambiada = true;
      mejorada.visual[dato] = releida.visual[dato];
      delete mejorada.descartados[dato];
      for (const nombre of ACOMPANANTES) {
        if (releida[nombre]?.[dato]) mejorada[nombre][dato] = releida[nombre][dato];
      }
    }
    return cambiada ? mejorada : lectura;
  }

  /**
   * La lectura de la página con el domicilio de `releida` (la página leída otra vez con la calle completa), si es
   * del mismo tipo y trae domicilio; sus notas y su origen sustituyen a los de antes.
   */
  function conDomicilio(lectura, releida) {
    if (releida.tipo !== lectura.tipo || !releida.visual.domicilio) return lectura;
    const mejorada = { ...lectura, visual: { ...lectura.visual }, descartados: { ...lectura.descartados } };
    mejorada.visual.domicilio = releida.visual.domicilio;
    for (const nombre of [...ACOMPANANTES, 'comprobado']) {
      mejorada[nombre] = { ...lectura[nombre] };
      if (releida[nombre]?.domicilio) mejorada[nombre].domicilio = releida[nombre].domicilio;
      else delete mejorada[nombre].domicilio;
    }
    return mejorada;
  }

  raiz.App.rescates = {
    planDe,
    mrzLimpia,
    bandaDeMrz,
    franjasDe,
    escalaDe,
    enPagina,
    conBanda,
    conFranjas,
    zonaDelNumero,
    conDomicilio,
  };
})(typeof window !== 'undefined' ? window : globalThis);
