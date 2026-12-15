/**
 * App.nombresMrz — los apellidos y el nombre de la zona de lectura mecánica (MRZ) no llevan dígito de control y
 * el OCR los estropea: una «K» por el «<» que separa dos apellidos, una letra de más o de menos. Se contrastan con
 * las palabras que se ven en el resto del papel (fuera de la banda): una palabra que aparece tal cual está
 * confirmada; si falta o sobra una letra y hay UNA sola palabra visible a distancia 1, se corrige; un «K» suelto al
 * final es el relleno mal leído. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { textoOcr } = raiz.App;
  const { clave } = raiz.Kit.texto;

  const MIN_LETRAS = 3; // las palabras más cortas no se contrastan (partículas, iniciales)
  const MIN_PALABRAS_VISIBLES = 4; // sin texto visible no hay con qué contrastar
  const PALABRA_VISIBLE = /[A-ZÑ]{3,}/g;
  const RELLENO_MAL_LEIDO = 'K';

  const mayusculas = (texto) => clave(texto).toUpperCase();
  const plano = (texto) => mayusculas(texto).replace(/[^A-Z0-9]/g, '');

  /** Las palabras (3 letras o más) de un texto, en mayúsculas y sin acentos. */
  const palabrasDe = (texto) => mayusculas(texto).match(PALABRA_VISIBLE) ?? [];

  /** Las palabras visibles de las líneas de un texto que no son de la MRZ (sin «<» ni forma de MRZ). */
  function palabrasVisibles(lineas, esDeMrz) {
    return [
      ...new Set(lineas.filter((linea) => !esDeMrz(linea) && !linea.includes('<')).flatMap(palabrasDe)),
    ];
  }

  /** Una palabra visible a distancia 1 de `palabra` (con el largo igual o ±1), si es la única. */
  function parecidaUnica(palabra, visibles) {
    const cerca = visibles.filter(
      (candidata) =>
        Math.abs(candidata.length - palabra.length) <= 1 && textoOcr.distancia(candidata, palabra) === 1,
    );
    return cerca.length === 1 ? cerca[0] : '';
  }

  /** Una palabra de la MRZ contrastada con las visibles: ella misma, la corregida o la misma sin confirmar. */
  function contrastar(palabra, visibles) {
    const llana = plano(palabra);
    if (llana.length < MIN_LETRAS || visibles.has(llana)) return palabra;
    return parecidaUnica(llana, [...visibles]) || palabra;
  }

  /** El texto de la MRZ (apellidos o nombre) sin el «K» final de relleno y con sus palabras contrastadas. */
  function contrastarTexto(texto, visibles) {
    const palabras = texto.split(' ').filter(Boolean);
    if (palabras.length > 1 && palabras[palabras.length - 1] === RELLENO_MAL_LEIDO) palabras.pop();
    return palabras.map((palabra) => contrastar(palabra, visibles)).join(' ');
  }

  /** «PRIMERKSEGUNDO» → «PRIMER SEGUNDO» si las dos mitades están en el texto visible: la «K» era un «<». */
  function separarApellidos(apellidos, visibles) {
    if (apellidos.includes(' ') || apellidos.length < MIN_LETRAS) return apellidos;
    for (let i = 1; i < apellidos.length - 1; i++) {
      if (apellidos[i] !== RELLENO_MAL_LEIDO) continue;
      const [izquierda, derecha] = [apellidos.slice(0, i), apellidos.slice(i + 1)];
      if (visibles.has(izquierda) && visibles.has(derecha)) return `${izquierda} ${derecha}`;
    }
    return apellidos;
  }

  /**
   * La zona con los apellidos y el nombre contrastados con `palabras` (las visibles de todos los papeles), y en
   * `corregidos` cuáles de los dos se han cambiado por no coincidir con el texto visible (hay que revisarlos).
   * Devuelve la misma zona si no hay texto con que contrastar o no hay nada que arreglar.
   */
  function depurar(zona, palabras) {
    if (!zona || palabras.length < MIN_PALABRAS_VISIBLES) return zona;
    const visibles = new Set(palabras);
    const separados = separarApellidos(zona.apellidos ?? '', visibles);
    const apellidos = contrastarTexto(separados, visibles);
    const nombre = contrastarTexto(zona.nombre ?? '', visibles);
    const corregidos = [apellidos !== separados && 'apellidos', nombre !== zona.nombre && 'nombre'].filter(
      Boolean,
    );
    return apellidos === zona.apellidos && nombre === zona.nombre
      ? zona
      : { ...zona, apellidos, nombre, corregidos };
  }

  raiz.App.nombresMrz = { palabrasVisibles, depurar };
})(typeof window !== 'undefined' ? window : globalThis);
