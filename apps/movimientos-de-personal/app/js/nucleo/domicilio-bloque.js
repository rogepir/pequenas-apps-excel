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
 *  - Lo que no es dirección: la banda de la zona de lectura («ANDRES<FELIPE» no es la etiqueta «address»), un DNI/NIE
 *    con su letra buena, la oficina que expide el documento y las etiquetas de otros bloques aunque vengan mal leídas.
 * Solo devuelve las líneas del bloque tras la etiqueta; sin etiqueta (o con una etiqueta sin nada debajo) lo busca
 * App.domicilioSinEtiqueta, y repartirlas en calle, población y provincia lo hace App.domicilio. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { textoOcr, lecturaCampos, mrzLineas, parecido, identificadores } = raiz.App;
  const { ESTADO } = raiz.App.constantes;
  const { clave, limpiar } = raiz.Kit.texto;
  const { ratio } = parecido;

  const MAX_LINEAS_BLOQUE = 4;
  const MIN_LETRAS_RUIDO = 2;
  const MIN_LETRAS_PALABRA_DE_ETIQUETA = 4;
  const MIN_LETRAS_PEGADA = 7;
  const PARECIDO_ETIQUETA = 0.82;
  const PARECIDO_ETIQUETA_PEGADA = 0.85;
  const PARECIDO_ETIQUETA_DE_CAMPO = 0.8;
  const HOLGURA_LARGO_ETIQUETA = 3;
  const MIN_LETRAS_RESTO_DE_ETIQUETA = 7;
  const MAX_LETRAS_RESTO_DE_ETIQUETA = 11;
  const PARECIDO_RESTO_DE_ETIQUETA = 0.6;
  const MIN_LETRAS_ETIQUETA_MAL_LEIDA = 8;
  const HOLGURA_ETIQUETA_MAL_LEIDA = 4;
  const PARECIDO_ETIQUETA_MAL_LEIDA = 0.72;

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
    'issuingauthority',
    'autoridadexpedidora',
  ];
  // Las etiquetas de otros bloques que, mal leídas, no se reconocen por contener la palabra exacta.
  const ETIQUETAS_DE_OTRO_BLOQUE = [
    'lugardenacimiento',
    'llocdenaixement',
    'placeofbirth',
    'hijoade',
    'filliade',
    'fillade',
    'observaciones',
    'remarks',
  ];
  // Un DNI o NIE (con su rótulo, si lo lleva): lo que no es una calle aunque esté debajo de «domicilio».
  const DNI_NIE =
    /(?:(?<![A-Z])(?:N\.?\s?I\.?\s?E\.?|ETN)\s*:?\s*)?(?<![A-Z0-9])(?:[XYZ][\s-]?\d{7}|\d{8})[\s-]?[A-Z](?![A-Z0-9])/gi;
  const ROTULO_DE_DNI_NIE = /^[^XYZ0-9]*(?:N\.?\s?I\.?\s?E\.?|ETN)?[\s:]*/;
  const SEPARADORES_DE_DNI_NIE = /[\s-]/g;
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

  /**
   * La etiqueta bilingüe «DOMICILIO / DOMICILI» sale a veces con una mitad bien leída y la otra rota: esa mitad
   * rota, una palabra larga que se parece a «domicilio» sin llegar a serlo, no es parte de la calle.
   */
  function esRestoDeEtiqueta(palabra) {
    const minuscula = palabra.toLowerCase();
    if (minuscula.length < MIN_LETRAS_RESTO_DE_ETIQUETA || minuscula.length > MAX_LETRAS_RESTO_DE_ETIQUETA)
      return false;
    return ['domicilio', 'domicili'].some(
      (canonica) => ratio(minuscula, canonica) >= PARECIDO_RESTO_DE_ETIQUETA,
    );
  }

  /** Quita la etiqueta de una línea: { tiene, resto } con lo que quede escrito junto a ella. */
  function quitarEtiqueta(linea) {
    let tiene = false;
    let resto = linea.replace(PALABRA_LARGA, (palabra) => {
      if (!esPalabraDeEtiqueta(palabra)) return palabra;
      tiene = true;
      return ' ';
    });
    if (tiene)
      resto = resto.replace(PALABRA_LARGA, (palabra) => (esRestoDeEtiqueta(palabra) ? ' ' : palabra));
    return { tiene, resto: limpiar(tiene ? resto.replace(SOBRAN_AL_PRINCIPIO, '') : resto) };
  }

  // --- Lo que no es una dirección -------------------------------------------------------------------

  /** Una línea con «<» es de la banda de la zona de lectura (o un trozo): ninguna etiqueta se imprime con ese carácter. */
  const esDeLaBanda = (linea) => linea.includes('<');

  const esDniNieValido = (coincidencia) =>
    identificadores.documento(
      coincidencia.toUpperCase().replace(ROTULO_DE_DNI_NIE, '').replace(SEPARADORES_DE_DNI_NIE, ''),
    ).estado === ESTADO.VALIDO;

  /** ¿Trae la línea un DNI/NIE completo y con su letra de control buena? Es el dato de otro rótulo, no una calle. */
  const llevaDniNie = (texto) => (texto.match(DNI_NIE) ?? []).some(esDniNieValido);

  /** Lo que quedó pegado a la etiqueta, sin el DNI/NIE (y su rótulo) que lleve. */
  const quitarDniNie = (texto) =>
    limpiar(texto.replace(DNI_NIE, (coincidencia) => (esDniNieValido(coincidencia) ? ' ' : coincidencia)));

  /** ¿Es una línea que no es domicilio? Un país suelto, una hora, el código del equipo o la zona de lectura. */
  function esRuido(texto) {
    const linea = limpiar(texto);
    if (linea.length < MIN_LETRAS_RUIDO || mrzLineas.parecida(linea)) return true;
    if (!linea.includes(' ') && CODIGO_DE_EQUIPO.test(linea.toUpperCase())) return true;
    return HORA.test(linea) || PAISES.has(clave(linea).replace(/\.$/, ''));
  }

  /**
   * «LUDAR DE MACIMIENTO / LLOC DE NAKEME»: la etiqueta de otro bloque con letras mal leídas. Cada mitad de una
   * etiqueta bilingüe se compara con las conocidas.
   */
  function esEtiquetaDeOtroBloqueMalLeida(texto) {
    return texto
      .toLowerCase()
      .split('/')
      .some((mitad) => {
        const parte = mitad.replace(/[^a-z0-9]/g, '');
        return (
          parte.length >= MIN_LETRAS_ETIQUETA_MAL_LEIDA &&
          ETIQUETAS_DE_OTRO_BLOQUE.some(
            (etiqueta) =>
              Math.abs(parte.length - etiqueta.length) <= HOLGURA_ETIQUETA_MAL_LEIDA &&
              ratio(parte, etiqueta) >= PARECIDO_ETIQUETA_MAL_LEIDA,
          )
        );
      });
  }

  /** ¿Empieza aquí otro campo del reverso (o es una línea de la MRZ)? Con la M leída como W también. */
  function cierraBloque(texto) {
    const plano = sinEspacios(texto).replace(/w/g, 'm');
    if (mrzLineas.parecida(limpiar(texto)) || CIERRA_AL_EMPEZAR.some((inicio) => plano.startsWith(inicio)))
      return true;
    return FIN_DE_BLOQUE.some((fin) => plano.includes(fin)) || esEtiquetaDeOtroBloqueMalLeida(texto);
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
      if (cierraBloque(linea) || esCampoEtiquetado(linea) || llevaDniNie(linea)) break;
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
      if (esDeLaBanda(linea)) continue;
      const { tiene, resto } = quitarEtiqueta(limpiar(linea));
      if (tiene) return { indice, resto: quitarDniNie(resto) };
    }
    return null;
  }

  /**
   * El bloque del domicilio tras su etiqueta (vacío si no hay etiqueta o no tiene nada debajo: entonces no era la
   * etiqueta y se busca sin ella, con App.domicilioSinEtiqueta).
   */
  function buscarBloque(lineas) {
    const etiqueta = buscarEtiqueta(lineas);
    if (!etiqueta) return [];
    const bloque = etiqueta.resto && !esRuido(etiqueta.resto) ? [etiqueta.resto] : [];
    return [...bloque, ...recogerBloque(lineas, etiqueta.indice + 1, MAX_LINEAS_BLOQUE - bloque.length)];
  }

  raiz.App.domicilioBloque = {
    buscarBloque,
    quitarEtiqueta,
    cierraBloque,
    esRuido,
    recogerBloque,
    contieneAlguno,
    ANCLAS_DE_NACIMIENTO,
    DE_FILIACION,
  };
})(typeof window !== 'undefined' ? window : globalThis);
