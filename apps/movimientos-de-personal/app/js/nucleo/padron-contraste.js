/**
 * App.padronContraste — el volante de empadronamiento contra el domicilio del documento de identidad. Solo avisa,
 * no cambia nada: si el volante trae otra población (un municipio de la tabla distinto) o una calle sin ninguna
 * palabra en común con la del documento, el domicilio, la población, la provincia y el código postal van a revisar,
 * porque uno de los dos papeles no está al día. Del volante solo se lee lo que está escrito entero en una línea
 * («Municipi: Leganés», «Calle de la Prueba 12»): la rejilla de etiquetas y valores sueltos no se empareja.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { geografia, callejero, clasificador } = raiz.App;
  const { forma } = raiz.App.parecido;

  const SEPARADOR_DE_VALOR = /[:\-–—]/;
  // Palabras que no distinguen una calle de otra: el tipo de vía, los artículos y «sin número».
  const PALABRAS_DE_VIA = new Set(
    'c cl calle carrer av avda avenida avinguda pz pl plaza placa paseo passeig pg camino cami ctra carretera ronda travessera de del la las los les el els sn'.split(
      ' ',
    ),
  );

  const palabrasDeLaCalle = (texto) =>
    (forma(texto).match(/[a-z]{3,}/g) ?? []).filter((palabra) => !PALABRAS_DE_VIA.has(palabra));

  /** Los trozos de una línea que pueden ser un municipio: la línea entera y lo que va tras un «:» o un guion. */
  const candidatos = (linea) => [linea, ...linea.split(SEPARADOR_DE_VALOR).slice(1)].map((t) => t.trim());

  /** Las poblaciones de la tabla escritas enteras en alguna línea del volante (nombre como la tabla). */
  function poblacionesDe(lineas) {
    const nombres = lineas
      .flatMap(candidatos)
      .map((texto) => geografia.buscarMunicipio(texto))
      .filter((encontrado) => encontrado?.exacto)
      .map((encontrado) => encontrado.nombre);
    return [...new Set(nombres)];
  }

  /** Las palabras de la calle de la primera línea del volante que empieza por un tipo de vía y trae algo detrás. */
  function calleDe(lineas) {
    for (const linea of lineas) {
      const partes = callejero.partir(linea);
      const palabras = partes.tipo ? palabrasDeLaCalle(partes.nombre) : [];
      if (palabras.length > 0) return palabras;
    }
    return [];
  }

  /**
   * Lo que se lee de las líneas de un volante de empadronamiento: `{ poblaciones, calle }`.
   * @param {string[]} lineas
   */
  function leer(lineas) {
    return { poblaciones: poblacionesDe(lineas), calle: calleDe(lineas) };
  }

  /**
   * ¿Trae algún volante otro domicilio que el documento de identidad?
   * @param {{tipo: string, padron?: {poblaciones: string[], calle: string[]}}[]} paginas  las páginas leídas
   * @param {{poblacion?: string, domicilio?: string}} valores  lo leído del documento de identidad
   */
  function difiere(paginas, { poblacion = '', domicilio = '' }) {
    const suya = forma(geografia.buscarMunicipio(poblacion)?.nombre ?? '');
    const palabras = palabrasDeLaCalle(domicilio);
    return paginas
      .filter((pagina) => pagina.tipo === clasificador.TIPO.EMPADRONAMIENTO && pagina.padron)
      .some(({ padron }) => {
        const otraPoblacion =
          suya && padron.poblaciones.length > 0 && !padron.poblaciones.some((p) => forma(p) === suya);
        const otraCalle =
          palabras.length > 0 && padron.calle.length > 0 && !padron.calle.some((p) => palabras.includes(p));
        return otraPoblacion || otraCalle;
      });
  }

  raiz.App.padronContraste = { leer, difiere };
})(typeof window !== 'undefined' ? window : globalThis);
