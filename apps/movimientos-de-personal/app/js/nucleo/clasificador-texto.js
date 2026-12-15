/**
 * App.clasificadorTexto — el texto de una página como lo mira el clasificador: normalizado (sin acentos ni
 * signos, también «plano», sin espacios, para las palabras que el OCR pega), las familias de palabras que
 * apuntan a lo mismo y el contexto de la página (cabecera, aspecto de la imagen). Funciones puras.
 *
 * Cómo casa un término de una familia (para que «ing» o «cuenta» no sumen solos en un texto largo):
 *  - acaba en «*»: prefijo de palabra («afiliaci*» casa «afiliacion» pero no «desafiliacion»);
 *  - acaba en «!»: palabra entera aunque sea larga;
 *  - 8 letras o más (o varias palabras): se busca en el texto plano, que tolera palabras pegadas;
 *  - si no: palabra entera.
 * Si no casa exactamente y el término tiene 5 letras o más, se prueba con la tolerancia a erratas de
 * App.textoOcr (el OCR de esta app confunde letras y cifras: «afi1iacion», palabras pegadas…).
 */
(function (raiz) {
  'use strict';

  const { textoOcr, renglones } = raiz.App;
  const { clave } = raiz.Kit.texto;

  const LETRAS_PARA_SUBCADENA = 8;
  const LETRAS_PARA_ERRATAS = 5;
  const TRAMO_CABECERA = 0.3; // sin cajas, la cabecera son el 30 % de las primeras líneas
  const SALIDA_DE_HOJA = 1.05; // unas cajas que se salen de la imagen más que esto: la medida no es de fiar
  const ASPECTO_MIN_TARJETA = 1.45;
  const ASPECTO_MAX_TARJETA = 1.75;
  const ASPECTO_MAX_VERTICAL = 0.62;
  const GRADO_PRIMERO = 1;
  const GRADO_CADA_OTRO = 0.5;
  const TOPE_GRADO = 3;

  const espaciar = (texto) =>
    clave(texto)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** El texto listo para comparar: { espaciado, plano, preparadas } (las líneas preparadas de App.textoOcr). */
  function normal(texto) {
    const espaciado = espaciar(texto);
    return { espaciado, plano: espaciado.replace(/ /g, ''), preparadas: textoOcr.preparar(texto) };
  }

  function terminoDe(crudo) {
    const prefijo = crudo.endsWith('*');
    const entero = crudo.endsWith('!');
    const base = prefijo || entero ? crudo.slice(0, -1) : crudo;
    const espaciado = espaciar(base);
    const plano = espaciado.replace(/ /g, '');
    const subcadena = !prefijo && !entero && plano.length >= LETRAS_PARA_SUBCADENA;
    const regex = subcadena ? null : new RegExp(`\\b${escapar(espaciado)}${prefijo ? '' : '\\b'}`);
    return { regex, plano, frase: base, conErratas: !entero && plano.length >= LETRAS_PARA_ERRATAS };
  }

  function casa(termino, texto) {
    const exacto = termino.regex ? termino.regex.test(texto.espaciado) : texto.plano.includes(termino.plano);
    return exacto || (termino.conErratas && textoOcr.contiene(texto.preparadas, [termino.frase]));
  }

  /** Una familia de palabras o frases que apuntan a lo mismo; cada término cuenta una vez por página. */
  function familia(...crudos) {
    const terminos = crudos.map(terminoDe).filter((termino) => termino.plano.length > 0);
    const cuenta = (texto) => terminos.filter((termino) => casa(termino, texto)).length;
    const hay = (texto) => terminos.some((termino) => casa(termino, texto));
    /** 1 punto el primero, +0,5 por cada otro, hasta un tope. */
    const grado = (texto, tope = TOPE_GRADO) => {
      const n = cuenta(texto);
      return n === 0 ? 0 : Math.min(tope, GRADO_PRIMERO + GRADO_CADA_OTRO * (n - 1));
    };
    return { cuenta, hay, grado };
  }

  /** El aspecto (ancho/alto) de la imagen, o null si no se sabe o las cajas se salen de ella. */
  function aspectoDe({ ancho = 0, alto = 0, palabras } = {}) {
    if (!(ancho > 0) || !(alto > 0)) return null;
    const medida = renglones.extension(palabras);
    if (medida.ancho > ancho * SALIDA_DE_HOJA || medida.alto > alto * SALIDA_DE_HOJA) return null;
    return ancho / alto;
  }

  /** Líneas de la cabecera: por geometría si hay cajas; si no, las primeras líneas. */
  function lineasDeCabecera(lineas, palabras) {
    const porGeometria = renglones.cabecera(palabras);
    if (porGeometria) return porGeometria;
    return lineas.slice(0, Math.max(1, Math.ceil(lineas.length * TRAMO_CABECERA)));
  }

  /**
   * Todo lo que se sabe de una página al puntuarla: `lineas` (texto), `todo` y `cabecera` (normalizados),
   * `aspecto` y si es de tarjeta o vertical (null si no hay medida: nada se puntúa por geometría).
   */
  function contexto(texto, geometria = {}) {
    const lineas = textoOcr.preparar(texto).map((linea) => linea.texto);
    const aspecto = aspectoDe(geometria);
    return {
      lineas,
      todo: normal(lineas.join('\n')),
      cabecera: normal(lineasDeCabecera(lineas, geometria.palabras).join('\n')),
      aspecto,
      geometriaUsada: aspecto !== null,
      esTarjeta: aspecto !== null && aspecto >= ASPECTO_MIN_TARJETA && aspecto <= ASPECTO_MAX_TARJETA,
      esVertical: aspecto !== null && aspecto < ASPECTO_MAX_VERTICAL,
    };
  }

  raiz.App.clasificadorTexto = { normal, familia, contexto };
})(typeof window !== 'undefined' ? window : globalThis);
