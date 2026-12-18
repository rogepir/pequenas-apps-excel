/**
 * App.repartoNombres — la banda MRZ lleva todas las letras del nombre, pero el OCR se come a menudo los «<<» que
 * separan los apellidos del nombre y todo queda en «apellidos». El anverso los da separados: si sus letras coinciden
 * con las de la banda, el reparto bueno es el del anverso. En verde solo lo que la banda confirma letra a letra; el
 * resto, a revisar. Con una banda llena (30 letras, puede estar cortada) se confirma lo que cabe en ella. Un anverso
 * al que le falta o le sobra un campo (demasiadas letras de diferencia con la banda) no se adopta. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { parecido, lecturaNombres } = raiz.App;
  const { clave } = raiz.Kit.texto;

  const PARECIDO_MINIMO = 0.8;
  const LETRAS_DE_BANDA_LLENA = 26; // con tantas letras la línea de nombres (30) va llena y puede estar cortada
  const RELLENO_MINIMO = 2; // un solo carácter de más al final puede ser la última letra del nombre
  const DIFERENCIA_MAXIMA = 4; // letras de más de la banda con las que un anverso que no coincide aún se toma por el mismo
  const MIN_LETRAS_DE_BANDA = 6;
  const RELLENO_LEIDO_COMO_LETRAS = /^[KCSEXL]+$/; // el «<<<» del final leído como una ristra de letras

  const NOTA = Object.freeze({
    parecido:
      'Tomado del anverso del documento: se parece a la zona de lectura (MRZ), que no separa bien los nombres. Revísalo.',
  });

  const letrasDe = (palabras) =>
    clave(palabras.join(''))
      .toUpperCase()
      .replace(/[^A-Z]/g, '');

  /** La banda sin el relleno del final leído como letras, si lo que sobra de largo es toda esa familia de letras. */
  function sinRelleno(banda, letras) {
    const sobra = banda.slice(letras.length);
    const esRelleno = banda.length - letras.length >= RELLENO_MINIMO && RELLENO_LEIDO_COMO_LETRAS.test(sobra);
    return esRelleno ? banda.slice(0, letras.length) : banda;
  }

  /** Cuántas letras del anverso, desde el principio, confirma la banda: todas si son las mismas, las de la banda si va llena. */
  function letrasConfirmadas(banda, letras) {
    if (letras === sinRelleno(banda, letras)) return letras.length;
    return banda.length >= LETRAS_DE_BANDA_LLENA && letras.startsWith(banda) ? banda.length : 0;
  }

  /** ¿Se puede tomar este anverso por la misma persona que la banda? Devuelve las letras confirmadas, o -1. */
  function confirmadasPorLaBanda(banda, letras) {
    const recortada = sinRelleno(banda, letras);
    if (parecido.ratio(letras, recortada) < PARECIDO_MINIMO) return -1;
    const confirmadas = letrasConfirmadas(banda, letras);
    return confirmadas === 0 && recortada.length - letras.length > DIFERENCIA_MAXIMA ? -1 : confirmadas;
  }

  const delAnverso = (palabras, verde) => ({
    valor: lecturaNombres.nombrePropio(palabras),
    nota: verde ? '' : NOTA.parecido,
    via: 'texto',
    coincide: verde,
  });

  /**
   * Apellidos y nombre del anverso cuando la banda los trae sin separar: { apellidos, nombre } con la forma de
   * App.identidadDocumento (valor, nota, via, coincide), o null si no hay nada que repartir o el anverso no es el mismo.
   */
  function deLaBanda(visual, zona) {
    const [apellidos, nombre] = [visual.apellidos ?? [], visual.nombre ?? []];
    if (!zona?.nombresJuntos || apellidos.length === 0 || nombre.length === 0) return null;
    const banda = letrasDe([zona.apellidos]);
    const [deApellidos, deNombre] = [letrasDe(apellidos), letrasDe(nombre)];
    const letras = deApellidos + deNombre;
    if (banda.length < MIN_LETRAS_DE_BANDA) return null;
    const confirmadas = confirmadasPorLaBanda(banda, letras);
    if (confirmadas < 0) return null;
    return {
      apellidos: delAnverso(apellidos, confirmadas >= deApellidos.length && confirmadas > 0),
      nombre: delAnverso(nombre, confirmadas >= letras.length && confirmadas > 0),
    };
  }

  raiz.App.repartoNombres = { deLaBanda };
})(typeof window !== 'undefined' ? window : globalThis);
