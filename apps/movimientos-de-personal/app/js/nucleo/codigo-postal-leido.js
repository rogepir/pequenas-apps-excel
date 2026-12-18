/**
 * App.codigoPostalLeido — el documento de identidad no imprime el código postal, pero el papel de la Seguridad
 * Social o el del banco sí. Solo se acepta uno que sea del mismo municipio que la dirección del documento (tabla
 * oficial, en su provincia) y, si hay varios, el único en el que existe esa calle en el callejero. Es seguro
 * (`mismaDireccion`) solo si la hoja trae también la dirección del documento: la misma calle y el mismo portal,
 * con ese código en su línea o en la siguiente. Una calle nombrada con otro portal (la oficina del banco), una calle
 * solo parecida o el código de otra dirección: queda para revisar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { geografia, callejero, direccion, clasificador } = raiz.App;
  const { TIPO } = clasificador;
  const { forma } = raiz.App.parecido;

  const RE_CP = /(?<!\d)\d{5}(?!\d)/g;
  const RE_CP_AL_PRINCIPIO = /^\s*(\d{5})(?!\d)/;
  const RE_PORTAL = /^(\d+)/;
  const MIN_LETRAS_DE_LA_CALLE = 4;
  // Lo que el papel pone entre la calle y su número («N.º 10») y los artículos de las calles («de la Pau» / «Pau»).
  const SOBRAN = new Set([
    'n',
    'num',
    'no',
    'de',
    'del',
    'la',
    'las',
    'lo',
    'los',
    'el',
    'els',
    'les',
    'd',
    'l',
    'dels',
  ]);
  const SIN_CODIGO = new Set([TIPO.ANVERSO, TIPO.REVERSO, TIPO.PERMISO]); // los papeles de identidad no se miran

  const palabrasDe = (texto) =>
    forma(texto)
      .split(' ')
      .filter((palabra) => palabra && !SOBRAN.has(palabra));

  /**
   * De las líneas de una página, cada código postal con su línea y la de encima: lo único que hace falta para
   * saber luego si la hoja trae la dirección de la persona junto a ese código.
   * @returns {{cp: string, linea: string, anterior: string}[]}
   */
  function recoger(lineas) {
    return lineas.flatMap((linea, i) =>
      [...new Set(linea.match(RE_CP) ?? [])].map((cp) => ({ cp, linea, anterior: lineas[i - 1] ?? '' })),
    );
  }

  /** ¿Tiene la línea las palabras de la calle seguidas y, justo detrás, el portal? */
  function llevaLaDireccion(linea, calle, portal) {
    const palabras = palabrasDe(linea);
    for (let i = 0; i + calle.length < palabras.length; i++) {
      const mismaCalle = calle.every((palabra, k) => palabras[i + k] === palabra);
      if (mismaCalle && RE_PORTAL.exec(palabras[i + calle.length])?.[1] === portal) return true;
    }
    return false;
  }

  /**
   * La calle existe en ese código y la hoja la trae, con el mismo portal, en una línea que lleva ese código o va
   * justo antes de la que empieza por él.
   */
  function trajoLaDireccion({ cp, linea, anterior }, domicilio) {
    if (!callejero.corregir(domicilio, [cp]).validada) return false;
    const partes = callejero.partir(domicilio ?? '');
    const calle = palabrasDe(partes.nombre);
    const portal = RE_PORTAL.exec(partes.resto)?.[1];
    if (
      !portal ||
      calle.length === 0 ||
      forma(partes.nombre).replace(/ /g, '').length < MIN_LETRAS_DE_LA_CALLE
    )
      return false;
    if (llevaLaDireccion(linea, calle, portal)) return true;
    return (
      !anterior.match(RE_CP) &&
      llevaLaDireccion(anterior, calle, portal) &&
      RE_CP_AL_PRINCIPIO.exec(linea)?.[1] === cp
    );
  }

  /** El único código de los hallados (si hay uno solo distinto), mejor el que trae la misma dirección. */
  function unico(hallados) {
    const distintos = new Set(hallados.map(({ cp }) => cp));
    if (distintos.size !== 1) return null;
    return hallados.find((hallado) => hallado.mismaDireccion) ?? hallados[0];
  }

  /**
   * El código postal de la persona escrito en otro papel del expediente, o null.
   * @param {{tipo: string, codigosPostales?: object[]}[]} paginas  las páginas leídas (App.lecturaPaginas)
   * @param {string} poblacion  la población del documento de identidad
   * @param {string} provincia  su provincia (el nombre)
   * @param {string} domicilio  la calle del documento de identidad, ya corregida
   * @returns {{cp: string, pagina: number, mismaDireccion: boolean}|null}
   */
  function buscar(paginas, poblacion, provincia, domicilio) {
    const posibles = new Set(
      geografia.cpsDelMunicipio(poblacion, direccion.codigoDeProvincia(provincia ?? '')),
    );
    if (posibles.size === 0) return null;
    let hallados = paginas.flatMap((pagina, posicion) =>
      (pagina.codigosPostales ?? [])
        .filter((entrada) => posibles.has(entrada.cp) && !SIN_CODIGO.has(pagina.tipo))
        .map((entrada) => ({
          cp: entrada.cp,
          pagina: posicion,
          mismaDireccion: trajoLaDireccion(entrada, domicilio),
        })),
    );
    // Un código del municipio donde esa calle no existe es el de otra dirección (la oficina del banco, la empresa).
    if (callejero.corregir(domicilio, [...posibles]).validada)
      hallados = hallados.filter(({ cp }) => callejero.corregir(domicilio, [cp]).validada);
    return unico(hallados) ?? unico(hallados.filter(({ mismaDireccion }) => mismaDireccion));
  }

  raiz.App.codigoPostalLeido = { recoger, buscar };
})(typeof window !== 'undefined' ? window : globalThis);
