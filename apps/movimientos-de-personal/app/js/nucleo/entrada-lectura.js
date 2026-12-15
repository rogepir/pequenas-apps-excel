/**
 * App.entradaLectura — qué archivos se aceptan para leer y cuántos caben en una tanda (L-02, L-03): imágenes
 * que el navegador abra (JPG, PNG, WEBP, GIF, BMP) y PDF, con un máximo de archivos, de tamaño por archivo y
 * de páginas por tanda. Cada archivo recibe un veredicto con la frase para la persona si no se puede leer.
 * Funciones puras (no abren el archivo: solo miran su nombre, su tipo y su tamaño).
 */
(function (raiz) {
  'use strict';

  const { esPdf } = raiz.App.paginasPdf;

  const MEGA = 1024 * 1024;
  const LIMITE = Object.freeze({
    ARCHIVOS: 20,
    BYTES_ARCHIVO: 30 * MEGA,
    BYTES_TANDA: 120 * MEGA,
    PAGINAS: 30,
  });
  const ES_IMAGEN = /^image\/|\.(png|jpe?g|webp|gif|bmp|avif)$/i;
  const TIPO = Object.freeze({ IMAGEN: 'imagen', PDF: 'pdf', OTRO: 'otro' });

  const MENSAJE = Object.freeze({
    noValido: 'No se puede leer: solo se admiten fotos (JPG, PNG, WEBP, GIF, BMP) y PDF.',
    vacio: 'El archivo está vacío.',
    grande: `Es demasiado grande: el máximo es de ${LIMITE.BYTES_ARCHIVO / MEGA} MB por archivo.`,
    tandaPesa: `Se ha llegado al máximo de ${LIMITE.BYTES_TANDA / MEGA} MB por tanda: quita las fotos antes de añadir más.`,
    tandaLlena: `Solo caben ${LIMITE.ARCHIVOS} archivos por tanda: quita las fotos antes de añadir más.`,
  });

  /** Imagen, PDF u otra cosa, según el tipo o la extensión del archivo. */
  function tipoDe(archivo) {
    if (esPdf(archivo)) return TIPO.PDF;
    return ES_IMAGEN.test(archivo.type ?? '') || ES_IMAGEN.test(archivo.name ?? '') ? TIPO.IMAGEN : TIPO.OTRO;
  }

  /** La frase por la que un archivo concreto no se lee, o '' si vale. */
  function problemaDe(tipo, tamano) {
    if (tipo === TIPO.OTRO) return MENSAJE.noValido;
    if (tamano === 0) return MENSAJE.vacio;
    return tamano > LIMITE.BYTES_ARCHIVO ? MENSAJE.grande : '';
  }

  /**
   * Reparte los archivos que se acaban de añadir.
   * @param {{name: string, type: string, size: number}[]} archivos
   * @param {{archivos: number, bytes: number}} tanda  lo que ya hay en pantalla
   * @returns {{ aceptados: {archivo: object, tipo: string, error: string}[], fuera: object[], aviso: string }}
   *   aceptados: los que salen en la lista (con su `error` si no se pueden leer); fuera: los que no caben en
   *   la tanda; aviso: la frase que lo explica ('' si caben todos).
   */
  function admitir(archivos, tanda) {
    const aceptados = [];
    const fuera = [];
    let { archivos: cuantos, bytes } = tanda;
    let aviso = '';
    for (const archivo of archivos) {
      if (cuantos >= LIMITE.ARCHIVOS || bytes + archivo.size > LIMITE.BYTES_TANDA) {
        aviso = cuantos >= LIMITE.ARCHIVOS ? MENSAJE.tandaLlena : MENSAJE.tandaPesa;
        fuera.push(archivo);
        continue;
      }
      const tipo = tipoDe(archivo);
      aceptados.push({ archivo, tipo, error: problemaDe(tipo, archivo.size) });
      cuantos += 1;
      bytes += archivo.size;
    }
    return {
      aceptados,
      fuera,
      aviso: fuera.length > 0 ? `${aviso} Se han dejado fuera ${fuera.length}.` : '',
    };
  }

  raiz.App.entradaLectura = { LIMITE, TIPO, admitir, tipoDe };
})(typeof window !== 'undefined' ? window : globalThis);
