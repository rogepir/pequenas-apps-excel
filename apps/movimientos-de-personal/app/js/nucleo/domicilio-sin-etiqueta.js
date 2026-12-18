/**
 * App.domicilioSinEtiqueta — dónde está el domicilio cuando el reverso no trae la etiqueta «DOMICILIO» (o no se
 * lee): por el lugar de nacimiento, que es el ancla del reverso.
 *  - Encima de él (documento de identidad español): calle, población y provincia justo arriba; si arriba hay la
 *    filiación («hijo/a de…»), no hay domicilio que leer.
 *  - Debajo (tarjeta de residencia): la dirección va tras el lugar de nacimiento, y justo antes de él se imprime
 *    «fecha de emisión + lugar» pegados («23072024BARCELONA»), que delata la tarjeta aunque las etiquetas no se
 *    lean. El lugar de nacimiento puede ocupar dos líneas.
 *  - Sin ningún rótulo: el orden del reverso es fijo (calle, población, provincia y, debajo, el lugar de
 *    nacimiento o la filiación), así que vale la primera terna calle + población que existe + provincia, y solo si
 *    debajo hay algo que deje claro dónde acaba. Todo lo que sale así queda para revisar.
 * Funciones puras sobre las líneas del reverso.
 */
(function (raiz) {
  'use strict';

  const { domicilioBloque, direccion, geografia, mrzLineas } = raiz.App;
  const { clave, limpiar } = raiz.Kit.texto;
  const { cierraBloque, esRuido, quitarEtiqueta, recogerBloque, contieneAlguno } = domicilioBloque;

  const MAX_LINEAS_ENCIMA = 4;
  const MIN_LINEAS_DE_DIRECCION = 3;
  const MIN_LETRAS_DE_CALLE = 4;
  const MAX_PALABRAS_DE_POBLACION = 5;
  const MAX_PALABRAS_DE_PROVINCIA = 3;
  const FILAS_QUE_SE_MIRAN_DEBAJO = 4;
  const PRIMER_ANIO = 1990;
  const ULTIMO_ANIO = 2100;
  const MESES = 12;
  const DE_FILIACION = ['hijo', 'fill', 'padres', 'pares'];
  const FECHA_Y_LUGAR = /^(\d{2})(\d{2})(\d{4})\s*[A-ZÀ-Ÿ]{3,}/i;
  const LUGAR_CON_PAIS = /-\s?[A-Z]{3}$/;
  const FILIACION_CON_BARRA = /\p{L}\s?\/\s?\p{L}/u;
  const ROTULO_DE_LUGAR = ['birth', 'nacim', 'naix', 'lugar', 'lloc', 'place', 'luoar', 'luguar'];
  // Lo que no puede ser una calle: rótulos de otros bloques y de la oficina que expide el documento.
  const NO_ES_CALLE = [
    'nacimiento',
    'naixement',
    'placeofbirth',
    ...DE_FILIACION,
    'domicil',
    'address',
    'observaciones',
    'remarks',
    'issuing',
    'autoridad',
    'equipo',
    'equip',
    'espana',
  ];
  const SENALES_DE_NACIMIENTO = ['nacimiento', 'naixement', 'placeofbirth', ...DE_FILIACION];

  const sinCifras = (texto) => !/\d/.test(texto);
  const palabras = (texto) => texto.split(' ').filter(Boolean).length;
  const plano = (texto) => clave(texto).replace(/[^a-z0-9]/g, '');
  const esProvincia = (texto) => Boolean(direccion.nombreDeProvincia(texto));

  // --- Con el lugar de nacimiento como ancla --------------------------------------------------------

  /** Encima de él: el domicilio. Si arriba hay filiación, `filiacion` y nada que leer. */
  function bloqueEncima(lineas, ancla) {
    const encima = [];
    for (let i = ancla - 1; i > Math.max(-1, ancla - MAX_LINEAS_ENCIMA - 1); i--) {
      const linea = limpiar(lineas[i]);
      if (contieneAlguno(linea, DE_FILIACION)) return { bloque: [], filiacion: true };
      if (cierraBloque(linea) || quitarEtiqueta(linea).tiene) break; // la etiqueta abre el bloque: ni ella ni lo de encima son la dirección
      if (!esRuido(linea)) encima.unshift(linea);
    }
    return { bloque: encima, filiacion: false };
  }

  /** Debajo de una línea: la dirección, que acaba en una provincia, con tres líneas al menos. */
  function bloqueDebajo(lineas, desde) {
    const bloque = recogerBloque(lineas, desde);
    return bloque.length >= MIN_LINEAS_DE_DIRECCION && esProvincia(bloque.at(-1)) ? bloque : [];
  }

  /** «23072024BARCELONA»: una fecha completa y válida (dd mm aaaa) con un lugar pegado. */
  function esFechaYLugar(texto) {
    const partes = FECHA_Y_LUGAR.exec(texto);
    if (!partes || mrzLineas.parecida(texto)) return false;
    const [dia, mes, anio] = partes.slice(1).map(Number);
    const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    return (
      anio >= PRIMER_ANIO && anio <= ULTIMO_ANIO && mes >= 1 && mes <= MESES && dia >= 1 && dia <= diasDelMes
    );
  }

  /**
   * La primera línea de la dirección de una tarjeta: tras la fecha+lugar vienen la etiqueta del lugar de
   * nacimiento (si se leyó, a veces partida en dos líneas) y el lugar. Si una línea no acaba en «-PAÍS» y la
   * siguiente (sin cifras: no es la calle) sí, el lugar ocupa dos líneas.
   */
  function despuesDelLugarDeNacimiento(lineas, fechaYLugar) {
    let i = fechaYLugar + 1;
    for (
      let n = 0;
      n < 2 && i < lineas.length && ROTULO_DE_LUGAR.some((p) => limpiar(lineas[i]).toLowerCase().includes(p));
      n++
    )
      i++;
    const acabaEnPais = (linea) => LUGAR_CON_PAIS.test(limpiar(linea ?? ''));
    if (
      i + 1 < lineas.length &&
      !acabaEnPais(lineas[i]) &&
      acabaEnPais(lineas[i + 1]) &&
      sinCifras(lineas[i + 1])
    )
      i++;
    return i + 1;
  }

  // --- Sin ningún rótulo ----------------------------------------------------------------------------

  const esPoblacion = (texto) =>
    sinCifras(texto) &&
    palabras(texto) <= MAX_PALABRAS_DE_POBLACION &&
    Boolean(geografia.buscarMunicipio(texto));
  const esProvinciaSola = (texto) =>
    sinCifras(texto) && palabras(texto) <= MAX_PALABRAS_DE_PROVINCIA && esProvincia(texto);

  /** Una línea con letras que no es un rótulo de otro bloque ni una población o provincia (el lugar de nacimiento no hace de calle). */
  function esCalle(texto) {
    const letras = plano(texto);
    if ([...letras].filter((c) => /[a-z]/.test(c)).length < MIN_LETRAS_DE_CALLE) return false;
    if (NO_ES_CALLE.some((rotulo) => letras.includes(rotulo))) return false;
    return !(sinCifras(texto) && (esPoblacion(texto) || esProvinciaSola(texto)));
  }

  /** Debajo de la provincia: el lugar de nacimiento (población + provincia), la filiación («A / B») o el rótulo de alguno. */
  function hayNacimientoDebajo(filas, desde) {
    const debajo = filas.slice(desde, desde + FILAS_QUE_SE_MIRAN_DEBAJO);
    const lugar = debajo.some(
      (fila, k) => esPoblacion(fila) && debajo[k + 1] !== undefined && esProvinciaSola(debajo[k + 1]),
    );
    return (
      lugar ||
      debajo.some(
        (fila) =>
          FILIACION_CON_BARRA.test(fila) || SENALES_DE_NACIMIENTO.some((s) => plano(fila).includes(s)),
      )
    );
  }

  /** La primera terna calle + población + provincia con el lugar de nacimiento o la filiación debajo, o []. */
  function bloqueSinRotulo(lineas) {
    const filas = lineas
      .map((linea) => limpiar(linea))
      .filter((fila) => fila.length > 1 && !mrzLineas.parecida(fila));
    if (filas.some((fila) => FECHA_Y_LUGAR.test(fila))) return []; // la tarjeta lleva la dirección debajo: otro orden
    for (let i = 2; i < filas.length; i++) {
      if (!esProvinciaSola(filas[i]) || !esPoblacion(filas[i - 1]) || !esCalle(filas[i - 2])) continue;
      return hayNacimientoDebajo(filas, i + 1) ? filas.slice(i - 2, i + 1) : [];
    }
    return [];
  }

  // --- Dónde está ------------------------------------------------------------------------------------

  /** El bloque con el lugar de nacimiento como ancla (o la fecha y lugar de la tarjeta). */
  function bloqueConAncla(lineas) {
    const ancla = lineas.findIndex((linea) =>
      contieneAlguno(limpiar(linea), domicilioBloque.ANCLAS_DE_NACIMIENTO),
    );
    const fechaYLugar = lineas.findIndex((linea) => esFechaYLugar(limpiar(linea)));
    if (fechaYLugar >= 0 && (ancla < 0 || fechaYLugar < ancla))
      return bloqueDebajo(lineas, despuesDelLugarDeNacimiento(lineas, fechaYLugar));
    if (ancla < 0) return [];
    const { bloque, filiacion } = bloqueEncima(lineas, ancla);
    if (bloque.length >= 2) return bloque;
    return filiacion ? [] : bloqueDebajo(lineas, ancla + 2);
  }

  /**
   * El bloque del domicilio de unas líneas sin su etiqueta.
   * @returns {{bloque: string[], sinRotulo: boolean}}  `sinRotulo`: lo decide solo el orden de las líneas, sin
   *   ningún rótulo que lo apoye, y hay que revisarlo todo
   */
  function buscar(lineas) {
    const conAncla = bloqueConAncla(lineas);
    if (conAncla.length > 0) return { bloque: conAncla, sinRotulo: false };
    const bloque = bloqueSinRotulo(lineas);
    return { bloque, sinRotulo: bloque.length > 0 };
  }

  raiz.App.domicilioSinEtiqueta = { buscar };
})(typeof window !== 'undefined' ? window : globalThis);
