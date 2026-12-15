/**
 * App.cajas — dónde está en la foto lo que se ha leído (L-19): la caja que rodea las palabras de las que sale un
 * dato, para que la pantalla recorte esa parte y la enseñe junto al campo. El motor da, además del texto, cada
 * palabra con su caja: `{ text, bbox: { x0, y0, x1, y1 } }` (también vale `texto` y `caja`), en píxeles de la
 * imagen que se le dio al motor (ya girada y enderezada). Una caja es `{ x0, y0, x1, y1 }`. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { comoCifras } = raiz.App.textoOcr;
  const { clave } = raiz.Kit.texto;

  const MAX_PALABRAS_JUNTAS = 14; // un domicilio largo ocupa varias palabras seguidas
  const MIN_LARGO_MRZ = 8;
  const LINEA_DE_MRZ = /^[A-Z0-9<]+$/;

  /** El texto como se compara: sin acentos, mayúsculas ni signos, y con las confusiones del OCR (O/0, I/1…) igualadas. */
  const plegar = (texto) => comoCifras(clave(texto)).replace(/[^A-Z0-9]/g, '');

  const textoDe = (palabra) => palabra.text ?? palabra.texto ?? '';
  const cajaDe = (palabra) => palabra.bbox ?? palabra.caja ?? null;

  /** La caja que cubre varias cajas. */
  function unir(cajas) {
    const validas = cajas.filter(Boolean);
    if (validas.length === 0) return null;
    return {
      x0: Math.min(...validas.map((c) => c.x0)),
      y0: Math.min(...validas.map((c) => c.y0)),
      x1: Math.max(...validas.map((c) => c.x1)),
      y1: Math.max(...validas.map((c) => c.y1)),
    };
  }

  /**
   * La caja de las palabras seguidas que, juntas, dicen `leido` (sin fijarse en espacios, signos ni en las
   * confusiones típicas del OCR); si es parte de una palabra más larga, la caja de esa palabra; si no, null.
   */
  function buscar(palabras, leido) {
    const objetivo = plegar(leido);
    if (!objetivo) return null;
    const claves = palabras.map((palabra) => plegar(textoDe(palabra)));
    for (let desde = 0; desde < palabras.length; desde++) {
      let junto = '';
      for (let hasta = desde; hasta < palabras.length && hasta - desde < MAX_PALABRAS_JUNTAS; hasta++) {
        junto += claves[hasta];
        if (junto === objetivo) return unir(palabras.slice(desde, hasta + 1).map(cajaDe));
        if (!objetivo.startsWith(junto)) break;
      }
    }
    const dentro = claves.findIndex(
      (palabra) => palabra.length > objetivo.length && palabra.includes(objetivo),
    );
    return dentro >= 0 ? cajaDe(palabras[dentro]) : null;
  }

  /** La caja de la zona de lectura mecánica: las palabras que son solo letras, cifras y «<», con algún «<». */
  function deLaMrz(palabras) {
    const lineas = palabras.filter((palabra) => {
      const texto = textoDe(palabra).toUpperCase();
      return texto.length >= MIN_LARGO_MRZ && texto.includes('<') && LINEA_DE_MRZ.test(texto);
    });
    return unir(lineas.map(cajaDe));
  }

  /**
   * Las cajas de lo leído en una página: { dato: caja }, y `mrz` si la página trae zona de lectura. Para cada
   * dato se busca el texto de donde salió (`crudos`) y, si no se encuentra, el propio valor.
   */
  function deLaPagina(palabras, pagina) {
    const cajas = {};
    for (const [dato, valor] of Object.entries(pagina.visual)) {
      const texto = Array.isArray(valor) ? valor.join(' ') : valor;
      const caja = buscar(palabras, pagina.crudos[dato] ?? texto) ?? buscar(palabras, texto);
      if (caja) cajas[dato] = caja;
    }
    const mrz = pagina.mrz ? deLaMrz(palabras) : null;
    if (mrz) cajas.mrz = mrz;
    return cajas;
  }

  raiz.App.cajas = { buscar, deLaPagina };
})(typeof window !== 'undefined' ? window : globalThis);
