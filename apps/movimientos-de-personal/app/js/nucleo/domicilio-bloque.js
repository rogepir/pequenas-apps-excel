/**
 * App.domicilioBloque — dónde está el domicilio en las líneas del reverso de un documento de identidad (L-16):
 *  - Etiqueta: la palabra «domicilio» (o «domicili», «address»…) se reconoce por parecido o por empezar por «domic»,
 *    aunque el OCR la pegue a otra palabra o lea una M como W.
 *  - Bloque: lo que sigue a la etiqueta hasta la siguiente (lugar de nacimiento, hijo/a de, equipo…), con un
 *    máximo de 4 líneas.
 *  - Descartes: un país suelto («ESP»), una hora, el código del equipo y las líneas de la zona de lectura (MRZ)
 *    no son domicilio.
 *  - Hacia abajo: en la tarjeta de residencia no hay etiqueta y el domicilio va debajo del lugar de nacimiento;
 *    en un documento sin etiqueta se mira también encima de él.
 * Solo devuelve las líneas del bloque; repartirlas en calle, población y provincia lo hace App.domicilio.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { textoOcr, lecturaCampos, mrzLineas, parecido, direccion } = raiz.App;
  const { clave, limpiar } = raiz.Kit.texto;
  const { ratio } = parecido;

  const MAX_LINEAS_BLOQUE = 4;
  const MAX_LINEAS_ENCIMA = 4;
  const MIN_LETRAS_RUIDO = 2;
  const MIN_LETRAS_PALABRA_DE_ETIQUETA = 4;
  const MIN_LETRAS_PEGADA = 7;
  const PARECIDO_ETIQUETA = 0.82;
  const PARECIDO_ETIQUETA_PEGADA = 0.85;
  const PARECIDO_ETIQUETA_DE_CAMPO = 0.8;
  const HOLGURA_LARGO_ETIQUETA = 3;

  const ETIQUETAS_DE_DOMICILIO = ['domicilio', 'domicili', 'address', 'adress', 'adreca'];
  const ANCLAS_DE_NACIMIENTO = [
    'lugardenacimiento',
    'llocdenaixement',
    'placeofbirth',
    'nacimiento',
    'naixement',
  ];
  const DE_FILIACION = ['hijo', 'fill', 'padres', 'pares'];
  // Dónde acaba el bloque del domicilio: lo que empieza otro campo del reverso (sin espacios ni signos).
  const FIN_DE_BLOQUE = [
    ...ANCLAS_DE_NACIMIENTO,
    ...DE_FILIACION,
    'equipo',
    'equip',
    'observaciones',
    'remarks',
    'fechadeemision',
    'dateofissue',
    'numsoporte',
  ];
  // Lo que cierra el bloque solo si va al principio de la línea («IDESP…» es la zona de lectura; «MADRID ESP» no).
  const CIERRA_AL_EMPEZAR = ['idesp'];
  // Las etiquetas de los campos de un formulario: cierran el bloque y dan su valor directamente.
  const CAMPOS_ETIQUETADOS = ['poblacion', 'provincia', 'cp'];
  const PAISES = new Set(['esp', 'espana', 'spain', 'espanya']);
  const CODIGO_DE_EQUIPO = /^\d{4,5}[A-Z][A-Z0-9]{2,}$/;
  const HORA = /^\d{1,2}:\d{2}$/;
  const PALABRA_LARGA = /[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ01]{3,}/g;
  const SOBRAN_AL_PRINCIPIO = /^[\s/:.,-]+/;

  const sinEspacios = (texto) => clave(texto).replace(/[\s/.]/g, '');

  // --- Etiqueta y bloque ---------------------------------------------------------------------------

  /** «DOWICILIO»: la palabra «domicilio» pegada a otra o con la M leída como W. */
  function esEtiquetaPegada(palabra) {
    const arreglada = palabra.toLowerCase().replace(/w/g, 'm').replace(/0/g, 'o').replace(/1/g, 'i');
    if (arreglada.includes('domicil')) return true;
    for (
      let desde = 0;
      desde + MIN_LETRAS_PEGADA <= arreglada.length && desde <= HOLGURA_LARGO_ETIQUETA;
      desde++
    ) {
      if (ratio(arreglada.slice(desde, desde + MIN_LETRAS_PEGADA), 'domicil') >= PARECIDO_ETIQUETA_PEGADA)
        return true;
    }
    return false;
  }

  function esPalabraDeEtiqueta(palabra) {
    const minuscula = palabra.toLowerCase();
    if (minuscula.length >= MIN_LETRAS_PEGADA && esEtiquetaPegada(minuscula)) return true;
    if (minuscula.startsWith('domic') && minuscula.length > MIN_LETRAS_PALABRA_DE_ETIQUETA + 1) return true;
    return ETIQUETAS_DE_DOMICILIO.some(
      (canonica) =>
        Math.abs(minuscula.length - canonica.length) <= HOLGURA_LARGO_ETIQUETA &&
        (minuscula === canonica || ratio(minuscula, canonica) >= PARECIDO_ETIQUETA),
    );
  }

  /** Quita la etiqueta de una línea: { tiene, resto } con lo que quede escrito junto a ella. */
  function quitarEtiqueta(linea) {
    let tiene = false;
    const resto = linea.replace(PALABRA_LARGA, (palabra) => {
      if (!esPalabraDeEtiqueta(palabra)) return palabra;
      tiene = true;
      return ' ';
    });
    return { tiene, resto: limpiar(tiene ? resto.replace(SOBRAN_AL_PRINCIPIO, '') : resto) };
  }

  /** ¿Es una línea que no es domicilio? Un país suelto, una hora, el código del equipo o la zona de lectura. */
  function esRuido(texto) {
    const linea = limpiar(texto);
    if (linea.length < MIN_LETRAS_RUIDO || mrzLineas.parecida(linea)) return true;
    if (!linea.includes(' ') && CODIGO_DE_EQUIPO.test(linea.toUpperCase())) return true;
    return HORA.test(linea) || PAISES.has(clave(linea).replace(/\.$/, ''));
  }

  /** ¿Empieza aquí otro campo del reverso (o es una línea de la MRZ)? Con la M leída como W también. */
  function cierraBloque(texto) {
    const plano = sinEspacios(texto).replace(/w/g, 'm');
    if (mrzLineas.parecida(limpiar(texto)) || CIERRA_AL_EMPEZAR.some((inicio) => plano.startsWith(inicio)))
      return true;
    return FIN_DE_BLOQUE.some((fin) => plano.includes(fin));
  }

  const contieneAlguno = (texto, palabras) =>
    palabras.some((palabra) => sinEspacios(texto).replace(/w/g, 'm').includes(palabra));

  /** La primera palabra de la etiqueta de cada campo suelto: «población», «localidad», «provincia», «código». */
  const PRIMERAS_PALABRAS_DE_CAMPO = CAMPOS_ETIQUETADOS.flatMap((dato) =>
    lecturaCampos.ETIQUETAS[dato].map((etiqueta) => etiqueta.split(' ')[0]),
  );

  /** ¿Empieza la línea con la etiqueta de un campo suelto («población», «provincia», «código postal»)? */
  function esCampoEtiquetado(texto) {
    const primera = textoOcr.preparar(texto)[0]?.claves[0] ?? '';
    return PRIMERAS_PALABRAS_DE_CAMPO.some(
      (palabra) => ratio(primera, palabra) >= PARECIDO_ETIQUETA_DE_CAMPO,
    );
  }

  /** Las líneas del bloque a partir de `desde`, sin ruido, hasta que algo lo cierre o lleguen a `maximo`. */
  function recogerBloque(lineas, desde, maximo = MAX_LINEAS_BLOQUE) {
    const bloque = [];
    for (const texto of lineas.slice(desde)) {
      const linea = limpiar(texto);
      if (cierraBloque(linea) || esCampoEtiquetado(linea)) break;
      if (esRuido(linea)) continue;
      bloque.push(linea);
      if (bloque.length >= maximo) break;
    }
    return bloque;
  }

  // --- Encontrar el bloque ------------------------------------------------------------------------

  /** La línea con la etiqueta del domicilio y lo que lleva escrito junto a ella: { indice, resto } o null. */
  function buscarEtiqueta(lineas) {
    for (const [indice, linea] of lineas.entries()) {
      const { tiene, resto } = quitarEtiqueta(limpiar(linea));
      if (tiene) return { indice, resto };
    }
    return null;
  }

  const esProvincia = (texto) => Boolean(direccion.nombreDeProvincia(texto));

  /** Sin etiqueta, con el lugar de nacimiento como ancla: el domicilio está justo encima de él. */
  function bloqueEncima(lineas, ancla) {
    const encima = [];
    for (let i = ancla - 1; i > Math.max(-1, ancla - MAX_LINEAS_ENCIMA - 1); i--) {
      const linea = limpiar(lineas[i]);
      if (contieneAlguno(linea, DE_FILIACION)) return { bloque: [], filiacion: true };
      if (cierraBloque(linea)) break;
      if (!esRuido(linea)) encima.unshift(linea);
    }
    return { bloque: encima, filiacion: false };
  }

  /** En la tarjeta de residencia el domicilio va debajo del lugar de nacimiento (y su valor): hacia abajo. */
  function bloqueDebajo(lineas, ancla) {
    const bloque = recogerBloque(lineas, ancla + 2);
    return bloque.length >= 3 && esProvincia(bloque[bloque.length - 1]) ? bloque : [];
  }

  function bloqueSinEtiqueta(lineas) {
    const ancla = lineas.findIndex((linea) => contieneAlguno(limpiar(linea), ANCLAS_DE_NACIMIENTO));
    if (ancla < 0) return [];
    const { bloque, filiacion } = bloqueEncima(lineas, ancla);
    if (bloque.length >= 2) return bloque;
    return filiacion ? [] : bloqueDebajo(lineas, ancla);
  }

  /** El bloque del domicilio de unas líneas: tras la etiqueta o, sin ella, junto al lugar de nacimiento. */
  function buscarBloque(lineas) {
    const etiqueta = buscarEtiqueta(lineas);
    if (!etiqueta) return bloqueSinEtiqueta(lineas);
    const bloque = etiqueta.resto && !esRuido(etiqueta.resto) ? [etiqueta.resto] : [];
    return [...bloque, ...recogerBloque(lineas, etiqueta.indice + 1, MAX_LINEAS_BLOQUE - bloque.length)];
  }

  raiz.App.domicilioBloque = { buscarBloque };
})(typeof window !== 'undefined' ? window : globalThis);
