/**
 * App.rotuloValor — lo común a todo lo que se lee emparejando un rótulo con el valor que lleva justo debajo (o a su
 * derecha): anverso del DNI/TIE, pasaporte, tarjeta de la UE, certificado de NIE. Se empareja por POSICIÓN y no por
 * orden de líneas, porque por orden de líneas se pierden las fechas pegadas al número de soporte y los rótulos de
 * dos columnas en la misma línea. Una «caja» es un trozo de texto de una fila separado de los demás por un hueco
 * (lo que el detector da como un renglón): { texto, x0, y0, x1, y1, alto, centroY }. Con las palabras del motor y
 * sus cajas se usa su geometría; sin ellas, cada línea de texto es una fila y las columnas se separan por dos
 * espacios o más. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { renglones, textoOcr } = raiz.App;
  const { clave } = raiz.Kit.texto;

  const DISTANCIA_MAXIMA = 2; // hasta dónde, en alturas del rótulo, puede estar el valor debajo
  const MISMA_FILA = 0.6; // dos cajas a menos de esto (en alturas) son de la misma fila
  const MARGEN_DEL_CENTRO = 0.3;
  const HUECO_ENTRE_CAJAS = 1.2; // un hueco mayor, en alturas de letra, parte una fila en dos cajas
  const MIN_PALABRAS_CON_CAJA = 3;
  const COLUMNAS_SEPARADAS = /\s{2,}/;
  const FECHA = /(\d{2})\s?[./-]?\s?(\d{2})\s?[./-]?\s?(\d{4})/g;
  const FECHA_AL_FINAL = /(\d{2})\s?[./-]?\s?(\d{2})\s?[./-]?\s?(\d{4})\D{0,2}$/;
  const SOLO_DE_FECHA = /^[\dOoIl|SsBb\s./-]+$/; // lo que el OCR confunde con cifras, sin otras palabras
  const ANIO_MINIMO = 1900;
  const ANIO_MAXIMO = 2100;
  const ANIO_SIN_FIN = 9999; // «sin caducidad» en los documentos de residencia permanente

  /** El texto en mayúsculas, sin acentos ni signos ni espacios: «Fecha de nacimiento» → «FECHADENACIMIENTO». */
  const plano = (texto) =>
    clave(texto)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

  const caja = (texto, x0, y0, x1, y1) => {
    const alto = y1 - y0;
    return { texto, x0, y0, x1, y1, alto, centroY: y0 + alto / 2 };
  };

  const unir = (trozo) =>
    caja(
      trozo.map((c) => c.texto).join(' '),
      trozo[0].x0,
      Math.min(...trozo.map((c) => c.y0)),
      trozo[trozo.length - 1].x1,
      Math.max(...trozo.map((c) => c.y1)),
    );

  /** Parte una fila de palabras (de izquierda a derecha) en cajas donde hay un hueco grande. */
  function partirFila(fila) {
    const altoMedio = fila.reduce((suma, c) => suma + c.alto, 0) / fila.length;
    const trozos = [[fila[0]]];
    for (const palabra of fila.slice(1)) {
      const ultimo = trozos[trozos.length - 1];
      if (palabra.x0 - ultimo[ultimo.length - 1].x1 > altoMedio * HUECO_ENTRE_CAJAS) trozos.push([palabra]);
      else ultimo.push(palabra);
    }
    return trozos.map(unir);
  }

  /** Las cajas de una página a partir de las palabras del motor con su posición. */
  const cajasDePalabras = (palabras) =>
    renglones.filasVisuales(renglones.comoCajas(palabras)).flatMap(partirFila);

  /** Las cajas de un texto sin posiciones: una fila por línea, las columnas separadas por dos espacios o más. */
  function cajasDeTexto(texto) {
    const cajas = [];
    String(texto ?? '')
      .split(/\r?\n/)
      .forEach((linea, fila) => {
        let desde = 0;
        for (const trozo of linea.split(COLUMNAS_SEPARADAS)) {
          const x0 = linea.indexOf(trozo, desde);
          desde = x0 + trozo.length;
          if (trozo.trim()) cajas.push(caja(trozo.trim(), x0, fila, desde, fila + 1));
        }
      });
    return cajas;
  }

  /** Las cajas de una página: por geometría si hay palabras con caja suficientes, si no por el texto. */
  function cajasDe(texto, palabras) {
    const conCaja = renglones.comoCajas(palabras);
    return conCaja.length >= MIN_PALABRAS_CON_CAJA ? cajasDePalabras(palabras) : cajasDeTexto(texto);
  }

  /** ¿La caja `c` está justo debajo del rótulo (en su columna y a poca distancia)? */
  const estaDebajo = (rotulo, c) =>
    c !== rotulo &&
    c.centroY > rotulo.centroY + rotulo.alto * MARGEN_DEL_CENTRO &&
    c.y0 - rotulo.y1 < rotulo.alto * DISTANCIA_MAXIMA &&
    Math.min(rotulo.x1, c.x1) > Math.max(rotulo.x0, c.x0);

  /**
   * El valor que hay justo debajo del rótulo: el de la primera caja que `lee` entiende, antes del siguiente rótulo
   * de la columna (`esOtroRotulo`: un rótulo sin valor no se lleva el del renglón de más abajo). Si en esa misma
   * fila hay dos valores distintos (un rótulo que abarca dos columnas), no se da ninguno. `lee` devuelve el valor
   * o null; `igual` decide cuándo dos valores son el mismo.
   */
  function valorDebajo(cajas, esRotulo, lee, esOtroRotulo = () => false, igual = (a, b) => a === b) {
    for (const rotulo of cajas.filter(esRotulo).sort((a, b) => a.centroY - b.centroY)) {
      const debajo = cajas.filter((c) => estaDebajo(rotulo, c)).sort((a, b) => a.centroY - b.centroY);
      const candidatas = [];
      for (const c of debajo) {
        if (esOtroRotulo(c)) break;
        candidatas.push(c);
      }
      const primera = candidatas.find((c) => lee(c.texto) !== null);
      if (!primera) continue;
      const de = candidatas
        .filter((c) => c.centroY - primera.centroY < primera.alto * MISMA_FILA)
        .map((c) => lee(c.texto))
        .filter((valor) => valor !== null);
      return de.every((valor) => igual(valor, de[0])) ? de[0] : null;
    }
    return null;
  }

  /**
   * El valor que va a la DERECHA del rótulo, en su misma fila («Apellidos:  ZARBELONI»): el de la caja más cercana que
   * `lee` entiende; `esOtroRotulo` corta la búsqueda.
   */
  function valorADerecha(cajas, esRotulo, lee, esOtroRotulo = () => false) {
    for (const rotulo of cajas.filter(esRotulo).sort((a, b) => a.centroY - b.centroY)) {
      const fila = cajas
        .filter(
          (c) =>
            c !== rotulo &&
            c.x0 >= rotulo.x1 - (rotulo.x1 - rotulo.x0) * 0.1 &&
            Math.abs(c.centroY - rotulo.centroY) <= rotulo.alto * MISMA_FILA,
        )
        .sort((a, b) => a.x0 - b.x0);
      const hasta = fila.findIndex(esOtroRotulo);
      const valor = (hasta < 0 ? fila : fila.slice(0, hasta))
        .map((c) => lee(c.texto))
        .find((v) => v !== null);
      if (valor !== undefined) return valor;
    }
    return null;
  }

  /** ¿Existe en el calendario (o es la fecha «sin fin» de la residencia permanente)? */
  function esFechaPosible(dia, mes, anio) {
    if (mes < 1 || mes > 12 || dia < 1) return false;
    const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    const delCalendario = anio >= ANIO_MINIMO && anio <= ANIO_MAXIMO && dia <= diasDelMes;
    return delCalendario || (anio === ANIO_SIN_FIN && dia <= 31);
  }

  /** La fecha «dd/mm/aaaa» de un texto que lleva UNA sola (con dos, no se sabe cuál es), o null. */
  function fecha(texto) {
    const escrito = String(texto ?? '').trim();
    const cifras = SOLO_DE_FECHA.test(escrito) ? textoOcr.comoCifras(escrito) : escrito;
    if ([...cifras.matchAll(FECHA)].length !== 1) return null;
    const partes = FECHA_AL_FINAL.exec(cifras);
    if (!partes) return null;
    const [dia, mes, anio] = partes.slice(1).map(Number);
    if (!esFechaPosible(dia, mes, anio)) return null;
    return [dia, mes, anio].map((n, i) => String(n).padStart(i === 2 ? 4 : 2, '0')).join('/');
  }

  raiz.App.rotuloValor = { plano, cajasDe, estaDebajo, valorDebajo, valorADerecha, fecha };
})(typeof window !== 'undefined' ? window : globalThis);
