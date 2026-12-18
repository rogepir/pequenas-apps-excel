/**
 * App.geografiaTabla — la tabla local de `lib/geo/codigos-postales.js` (`window.GeoCodigos`, de GeoNames, CC-BY 4.0):
 * cada código postal con su municipio y su provincia, leída una sola vez, y sus consultas: ¿existe este código?,
 * ¿de qué provincia es?, ¿qué municipio se llama así? (con parecido ≥ 0,86 si está escrito con una errata,
 * buscando primero entre los de su código postal, luego entre los de su provincia y por fin entre todos).
 * Sin la tabla cargada no se conoce nada. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { parecido } = raiz.App;
  const { forma, mejorParecida } = parecido;

  const PARECIDO_MUNICIPIO = 0.86;
  const MIN_LETRAS_MUNICIPIO = 4;
  const ANCHO_CODIGO_CORTO = 3; // en la tabla, un código de la provincia lleva solo sus tres últimas cifras
  const ARTICULO_DETRAS = /^(.+),\s*(el|la|los|las|l'|l|els|les|a|o|as|os|lo|es|sa|ses)$/i;

  /** `001-003 010` de la provincia 28 → 28001, 28002, 28003 y 28010 (los de cinco cifras van tal cual). */
  function codigosDe(texto, provincia) {
    return texto
      .split(' ')
      .filter(Boolean)
      .flatMap((tramo) => {
        const [desde, hasta = desde] = tramo.split('-');
        const prefijo = desde.length === ANCHO_CODIGO_CORTO ? provincia : '';
        return Array.from(
          { length: Number(hasta) - Number(desde) + 1 },
          (_, i) => `${prefijo}${String(Number(desde) + i).padStart(desde.length, '0')}`,
        );
      });
  }

  /** «Eliana, l'» → «L'Eliana»; «Roca de la Sierra, La» → «La Roca de la Sierra». */
  function legible(nombre) {
    const partes = ARTICULO_DETRAS.exec(nombre);
    if (!partes) return nombre;
    const articulo = partes[2].charAt(0).toUpperCase() + partes[2].slice(1);
    return `${articulo}${articulo.endsWith("'") ? '' : ' '}${partes[1]}`;
  }

  /** Las formas en que se puede escribir un municipio: «Peralta/Azkoien» también es «Peralta» y «Azkoien». */
  function formasDe(municipio) {
    const mitades = municipio.nombre.split('/').map((mitad) => mitad.trim());
    const nombres = mitades.length > 1 ? [municipio.nombre, ...mitades] : mitades;
    return nombres.flatMap((nombre) => {
      const mostrar = legible(nombre);
      return [...new Set([forma(nombre), forma(mostrar)])].map((clave) => ({ clave, mostrar, municipio }));
    });
  }

  const apuntar = (mapa, clave, valor) => mapa.set(clave, [...(mapa.get(clave) ?? []), valor]);

  function construirIndice() {
    const indice = { porCp: new Map(), porClave: new Map() };
    for (const [provincia, texto] of Object.entries(raiz.GeoCodigos?.provincias ?? {})) {
      for (const elemento of texto.split(';')) {
        const [nombre, codigos] = elemento.split('=');
        const municipio = { nombre, provincia, cps: codigosDe(codigos, provincia) };
        for (const cp of municipio.cps) apuntar(indice.porCp, cp, municipio);
        if (nombre)
          for (const entrada of formasDe(municipio)) apuntar(indice.porClave, entrada.clave, entrada);
      }
    }
    return indice;
  }

  let guardado = null;
  const indice = () => (guardado ??= construirIndice());

  // --- Consultas ------------------------------------------------------------------------------------

  /** Los municipios con nombre que tienen ese código postal ([] si la tabla no lo conoce). */
  const municipiosDeCp = (cp) => (indice().porCp.get(cp) ?? []).filter((municipio) => municipio.nombre);

  /** Las provincias (códigos de dos cifras) a las que la tabla da ese código postal; sin tabla, la de su prefijo. */
  function provinciasDeCp(cp = '') {
    if (!cp) return [];
    const deLaTabla = [...new Set((indice().porCp.get(cp) ?? []).map((municipio) => municipio.provincia))];
    return deLaTabla.length > 0 ? deLaTabla : [cp.slice(0, 2)];
  }

  /** ¿Conoce la tabla ese código postal? */
  const existeCp = (cp) => indice().porCp.has(cp);

  /** De varios municipios con el mismo nombre, el que tiene ese código postal y, si no, esa provincia. */
  function elegirHomonimo(entradas, cp, provincia) {
    return (
      entradas.find((entrada) => entrada.municipio.cps.includes(cp)) ??
      entradas.find((entrada) => entrada.municipio.provincia === provincia) ??
      entradas[0]
    );
  }

  /** Las formas de escribir los municipios de un ámbito: los de un código postal, los de una provincia o todos. */
  function clavesDelAmbito(cp, provincia) {
    const todas = [...indice().porClave.keys()];
    const deCp = new Set(municipiosDeCp(cp));
    const entradas = (clave) => indice().porClave.get(clave);
    return [
      todas.filter((clave) => entradas(clave).some((entrada) => deCp.has(entrada.municipio))),
      todas.filter((clave) => entradas(clave).some((entrada) => entrada.municipio.provincia === provincia)),
      todas,
    ].filter((claves) => claves.length > 0);
  }

  /**
   * El municipio que se llama así, o null: `{ nombre, municipio, exacto }` con el nombre como lo escribe la
   * tabla. Sin coincidencia exacta vale la más parecida (≥ 0,86), buscando primero entre los municipios de ese
   * código postal, luego entre los de esa provincia y por fin entre todos.
   * @param {string} texto
   * @param {{cp?: string, provincia?: string}} [contexto]  código postal y código de provincia ya conocidos
   */
  function buscarMunicipio(texto, { cp = '', provincia = '' } = {}) {
    // «Hospitalet de Llobregat, L'» y «L'Hospitalet de Llobregat» son el mismo municipio: se busca con el artículo delante.
    const buscado = forma(legible(String(texto ?? '').trim()));
    if (buscado.length < MIN_LETRAS_MUNICIPIO) return null;
    const exactas = indice().porClave.get(buscado);
    if (exactas) return { ...resumen(elegirHomonimo(exactas, cp, provincia)), exacto: true };
    for (const claves of clavesDelAmbito(cp, provincia)) {
      const parecida = mejorParecida(buscado, claves, PARECIDO_MUNICIPIO);
      if (parecida) {
        return { ...resumen(elegirHomonimo(indice().porClave.get(parecida), cp, provincia)), exacto: false };
      }
    }
    return null;
  }

  const resumen = ({ mostrar, municipio }) => ({ nombre: mostrar, municipio });

  /**
   * Los códigos postales del municipio con ese nombre, solo en esa provincia (código de dos cifras): el de otra
   * provincia con un nombre parecido no vale. Sin provincia solo si el nombre es de un único municipio. [] si no.
   */
  function cpsDelMunicipio(texto, provincia = '') {
    const encontrado = buscarMunicipio(texto, { provincia });
    if (!encontrado) return [];
    if (provincia) return encontrado.municipio.provincia === provincia ? encontrado.municipio.cps : [];
    const homonimos = new Set((indice().porClave.get(forma(legible(texto))) ?? []).map((e) => e.municipio));
    return homonimos.size === 1 ? encontrado.municipio.cps : [];
  }

  raiz.App.geografiaTabla = {
    legible,
    existeCp,
    provinciasDeCp,
    municipiosDeCp,
    buscarMunicipio,
    cpsDelMunicipio,
  };
})(typeof window !== 'undefined' ? window : globalThis);
