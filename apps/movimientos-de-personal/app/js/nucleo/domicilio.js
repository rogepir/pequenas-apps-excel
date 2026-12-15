/**
 * App.domicilio — el domicilio del reverso de un documento de identidad (L-16). Se lee por geometría: con las
 * cajas de palabras del motor se rehacen las líneas del papel (App.renglones: las palabras que están a la misma
 * altura, de izquierda a derecha) y, además, se usan las líneas del texto; gana la lectura que más datos
 * reconocidos tenga. De cada una, App.domicilioBloque saca el bloque del domicilio y aquí se reparte: la última
 * línea es la provincia, la anterior la población y el resto, la calle; un código postal suelto o delante de la
 * población se aparta, y de la provincia se quitan las palabras con cifras. Si el papel trae los campos con sus
 * etiquetas («población», «provincia», «código postal»), mandan esos.
 * Con lo leído, pasa por `geografia` (código postal, población y provincia cuadran) y por `callejero` (la calle
 * existe en ese código postal) y deja en la página los datos, por qué dudar de cada uno y qué se comprobó.
 */
(function (raiz) {
  'use strict';

  const { textoOcr, lecturaCampos, renglones, direccion, geografia, callejero, domicilioBloque } = raiz.App;
  const { limpiar } = raiz.Kit.texto;

  const PROVINCIA_MIN = 1;
  const PROVINCIA_MAX = 52;
  const SOLO_CODIGO_POSTAL = /^\d{5}$/;
  const CODIGO_Y_POBLACION = /^(\d{5})\s*[,-]?\s*(.+)$/;
  const PAIS_AL_FINAL = /\s*ESP\s*$/i;

  // --- Repartir el bloque en calle, población, provincia y código postal -----------------------------

  const codigoValido = (texto) =>
    SOLO_CODIGO_POSTAL.test(texto) &&
    Number(texto.slice(0, 2)) >= PROVINCIA_MIN &&
    Number(texto.slice(0, 2)) <= PROVINCIA_MAX;

  /** La provincia sin el país que a veces va detrás y sin las palabras con cifras. */
  function limpiarProvincia(texto) {
    const limpia = limpiar(texto.replace(PAIS_AL_FINAL, ''));
    const sinCifras = limpia.split(' ').filter((palabra) => palabra && !/\d/.test(palabra));
    return sinCifras.length > 0 ? sinCifras.join(' ') : limpia;
  }

  function repartir(bloque) {
    const salida = {};
    const restantes = [...bloque];
    const posicion = restantes.findIndex((linea) => codigoValido(linea.replace(/ /g, '')));
    if (posicion >= 0) salida.cp = restantes.splice(posicion, 1)[0].replace(/ /g, '');
    let poblacion = '';
    let calle = restantes;
    if (restantes.length >= 2) {
      salida.provincia = limpiarProvincia(restantes[restantes.length - 1]);
      poblacion = restantes[restantes.length - 2];
      calle = restantes.slice(0, -2);
    }
    const conCodigo = CODIGO_Y_POBLACION.exec(poblacion);
    if (conCodigo && codigoValido(conCodigo[1])) {
      salida.cp ??= conCodigo[1];
      poblacion = conCodigo[2];
    }
    if (poblacion) salida.poblacion = limpiar(poblacion);
    if (calle.length > 0) salida.domicilio = limpiar(calle.join(' '));
    return Object.fromEntries(Object.entries(salida).filter(([, valor]) => valor));
  }

  /** Los campos que el papel trae con su propia etiqueta («población», «provincia», «código postal»). */
  function camposEtiquetados(lineas) {
    const preparadas = textoOcr.preparar(lineas.join('\n'));
    const valor = (dato) => lecturaCampos.valorDe(preparadas, dato);
    const cp = textoOcr.comoCifras(valor('cp')).replace(/\s/g, '');
    const leidos = { poblacion: valor('poblacion'), provincia: valor('provincia'), cp };
    return Object.fromEntries(Object.entries(leidos).filter(([, texto]) => texto));
  }

  /** Lo que se lee de unas líneas: el bloque repartido y, por encima, los campos con etiqueta. */
  const extraer = (lineas) => ({
    ...repartir(domicilioBloque.buscarBloque(lineas)),
    ...camposEtiquetados(lineas),
  });

  // --- Elegir la lectura y dejarla en la página ---------------------------------------------------

  const ORDEN_DE_DATOS = ['cp', 'poblacion', 'provincia'];
  const PESO_DE_UN_DATO_LEIDO = 0.1;

  /** Cuántos de la provincia, la población y el código postal existen de verdad, y cuántos datos se leyeron. */
  function puntos(leido) {
    const reconocidos = [
      leido.provincia && direccion.nombreDeProvincia(leido.provincia),
      leido.poblacion && geografia.buscarMunicipio(leido.poblacion),
      leido.cp && geografia.existeCp(leido.cp),
    ].filter(Boolean).length;
    return reconocidos + PESO_DE_UN_DATO_LEIDO * Object.keys(leido).length;
  }

  /** De varias lecturas del mismo papel, la que más datos reconocidos tiene (a igualdad, la primera). */
  const laMejor = (lecturas) =>
    lecturas.reduce((mejor, actual) => (puntos(actual) > puntos(mejor) ? actual : mejor), {});

  const FRASE = {
    calleCorregida: (leida, parecidoCalle) =>
      `Calle corregida con el callejero (se leyó «${leida}»; parecido ${parecidoCalle}).`,
    calleSinEncontrar: (cp, parecidaA) =>
      `No se ha encontrado esa calle en el callejero del código postal ${cp}${parecidaA ? `; la más parecida es «${parecidaA}», pero no se parece lo bastante para cambiarla` : ''}: revísala.`,
    numeroSinComprobar: 'calle comprobada con el callejero (el número, el piso y la puerta no los comprueba)',
  };
  const DOS_DECIMALES = 2;

  /** Pasa la calle por el callejero: devuelve { texto, nota, comprobado } (la nota solo si hay que revisarla). */
  function comprobarCalle(leida, cps) {
    const calle = callejero.corregir(leida, cps);
    if (!calle.hayVias) return { texto: leida, nota: '', comprobado: '' };
    if (!calle.validada) {
      return {
        texto: leida,
        nota: FRASE.calleSinEncontrar(cps.join(', '), calle.masParecida),
        comprobado: '',
      };
    }
    const nota = calle.cambiada ? FRASE.calleCorregida(leida, calle.parecido.toFixed(DOS_DECIMALES)) : '';
    return { texto: calle.texto, nota, comprobado: FRASE.numeroSinComprobar };
  }

  /** Pone en la página lo leído: el valor, el texto de donde salió, la nota por la que dudar y lo comprobado. */
  function dejarEnLaPagina(resultado, leido, geo, calle) {
    for (const dato of ORDEN_DE_DATOS)
      lecturaCampos.anotar(resultado, dato, leido[dato], geo.valores[dato] ?? '');
    if (leido.domicilio) lecturaCampos.poner(resultado, 'domicilio', leido.domicilio, calle.texto);
    const notas = { ...geo.notas, ...(calle.nota ? { domicilio: calle.nota } : {}) };
    const comprobado = { ...geo.comprobado, ...(calle.comprobado ? { domicilio: calle.comprobado } : {}) };
    Object.assign(resultado.notas, notas);
    resultado.comprobado = { ...resultado.comprobado, ...comprobado };
  }

  /**
   * Lee el domicilio de las líneas de un reverso y lo deja en `resultado` (el de App.lecturaPaginas): domicilio,
   * código postal, población y provincia, ya revisados con la geografía y el callejero.
   * @param {object} resultado  la página que se está leyendo
   * @param {{texto: string}[]} lineas  las líneas del texto del OCR (App.textoOcr.preparar)
   * @param {object[]} [palabras]  las palabras del motor con su caja, si se tienen: las líneas se rehacen con ellas
   */
  function leer(resultado, lineas, palabras = []) {
    const deTexto = lineas.map((linea) => linea.texto);
    const lecturas = [renglones.lineasVisuales(palabras), deTexto]
      .filter((lista) => lista.length > 0)
      .map(extraer);
    const leido = laMejor(lecturas);
    const geo = geografia.revisar({ cp: leido.cp, poblacion: leido.poblacion, provincia: leido.provincia });
    const calle = leido.domicilio
      ? comprobarCalle(leido.domicilio, geo.cps)
      : { texto: '', nota: '', comprobado: '' };
    dejarEnLaPagina(resultado, leido, geo, calle);
  }

  raiz.App.domicilio = { repartir, extraer, leer };
})(typeof window !== 'undefined' ? window : globalThis);
