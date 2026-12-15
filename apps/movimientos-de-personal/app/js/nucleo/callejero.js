/**
 * App.callejero — comprobar la calle de un domicilio con el callejero de su código postal y corregirla si se
 * parece lo bastante (L-18). Reglas:
 *  - La calle se compara con las vías de ese código postal (o de los códigos posibles de la población) sin
 *    tildes, mayúsculas ni signos, y también sin su artículo («de la», «el»…).
 *  - Con un parecido de 0,86 o más se da por buena; si además se escribe distinta, se corrige con el nombre del
 *    callejero y se dice (se conserva el tipo de vía y el número, el piso y la puerta tal como se leyeron).
 *  - Por debajo de 0,86 **nunca** se cambia nada: la calle queda como se leyó y se avisa de cuál era la más parecida.
 *  - Un nombre pegado y con una cifra en medio («PINAR1SECO»: el OCR lee la «I» como «1» y junta las palabras)
 *    se arregla si, sin espacios, se parece 0,92 o más a una vía.
 *  - El callejero solo conoce la calle: el número, el piso y la puerta no se comprueban, y se dice.
 * Cómo se parte una dirección está en App.callejeroVia. Los datos están en `window.CallejeroDatos` (ver `lib/geo/callejero-demo.js` para el formato). Sin datos para
 * esos códigos postales no se comprueba nada. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { forma, ratio } = raiz.App.parecido;
  const { TIPOS, sinEspacios, limpiarDireccion, separarTipo, partir: partirVia } = raiz.App.callejeroVia;
  const { limpiar } = raiz.Kit.texto;

  const UMBRAL = 0.86;
  const UMBRAL_GARABATO = 0.92;
  const MIN_LETRAS_NOMBRE = 3;
  const MIN_LETRAS_GARABATO = 5;
  const MIN_LETRAS_PARA_QUITAR_LA_INICIAL = 4;
  const ANCHO_CODIGO_POSTAL = 5;
  const ARTICULO = /^(de les|de la|de los|de las|de l|dels|del|de|d|el|la|els|les|los|las)\s+/;
  const NUMERO_DE_PORTAL = /^(?:S\/?N|\d+[A-Za-z]{0,2}\.?)$/i;
  const CIFRA_Y_LETRAS = /^\d[A-Za-zÀ-ÿ]{3,}$/;
  const PISO_PEGADO = /(?<!\w)(\d+)([A-Za-z]{2,3})\b/g;
  const ARTICULO_ENTRE_PARENTESIS = /^(.*?)\s*\(([^)]+)\)\s*$/;

  // --- Los datos -------------------------------------------------------------------------------------

  /** «Prueba (de la)» → «de la Prueba»: el callejero oficial pone el artículo detrás, entre paréntesis. */
  function legibleIne(nombre) {
    const partes = ARTICULO_ENTRE_PARENTESIS.exec(nombre.trim());
    return partes ? `${partes[2].trim()} ${partes[1].trim()}`.trim() : nombre.trim();
  }

  let guardado = null;

  /** Cada código postal con sus vías, `{ tipo, oficial, norm }`, a partir de `window.CallejeroDatos.vias`. */
  function indice() {
    if (guardado) return guardado;
    guardado = new Map();
    for (const [cp, vias] of Object.entries(raiz.CallejeroDatos?.vias ?? {})) {
      const lista = vias.map((via) => {
        const [tipo, nombre] = via.split('|');
        const oficial = legibleIne(nombre);
        return { tipo, oficial, norm: forma(oficial) };
      });
      guardado.set(cp.padStart(ANCHO_CODIGO_POSTAL, '0'), lista);
    }
    return guardado;
  }

  /** Las vías de esos códigos postales, sin repetir. */
  function candidatas(cps) {
    const vistas = new Map();
    for (const cp of cps) {
      for (const via of indice().get(cp.padStart(ANCHO_CODIGO_POSTAL, '0')) ?? []) {
        if (!vistas.has(via.norm)) vistas.set(via.norm, via);
      }
    }
    return [...vistas.values()];
  }

  /** ¿Tiene el callejero cargado alguna vía de esos códigos postales? */
  const hayVias = (cps) => candidatas(cps).length > 0;

  /** Los tipos de vía que usa el propio callejero cargado (así vale cualquier tipo, no solo los de la tabla). */
  function tiposDelCallejero() {
    const tipos = [...indice().values()].flat().map((via) => via.tipo);
    return new Map(tipos.map((tipo) => [sinEspacios(tipo), tipo]));
  }

  /** Parte una dirección en `{ tipo, leido, nombre, resto }` (ver App.callejeroVia), admitiendo los tipos del callejero. */
  const partir = (texto) => partirVia(texto, tiposDelCallejero());

  // --- Corregir ------------------------------------------------------------------------------------

  const sinArticulo = (normalizado) => normalizado.replace(ARTICULO, '').trim();
  const unir = (...trozos) => trozos.filter(Boolean).join(' ');

  /**
   * Los textos con los que se busca la vía: el nombre, el nombre sin su artículo, nombre y resto juntos (por si
   * el nombre lleva un número, «Calle 8 de Marzo») y con el tipo de vía dentro (por si es parte del nombre).
   */
  function objetivos(texto) {
    const partes = partir(texto);
    const normal = forma(partes.nombre);
    const lista = [];
    if (normal) {
      lista.push({ norm: normal, partes, articulo: '' });
      const desnudo = sinArticulo(normal);
      if (desnudo && desnudo !== normal) {
        const articulo = normal.slice(0, normal.length - desnudo.length).trim();
        lista.push({ norm: desnudo, partes, articulo });
      }
    }
    const entero = forma(unir(partes.nombre, partes.resto));
    if (entero && entero !== normal) {
      lista.push({ norm: entero, partes: { ...partes, nombre: entero, resto: '' }, articulo: '' });
    }
    if (partes.tipo) {
      const nombre = unir(partes.leido, partes.nombre);
      lista.push({ norm: forma(nombre), partes: { ...partes, tipo: '', leido: '', nombre }, articulo: '' });
    }
    return lista.filter((objetivo) => objetivo.norm.length >= MIN_LETRAS_NOMBRE);
  }

  /**
   * La vía que más se parece a alguno de los objetivos: { via, objetivo, parecido }. Cada vía se prueba con y
   * sin su artículo, y `preparar` cambia el texto de la vía antes de compararlo.
   */
  function masParecida(lista, vias, preparar = (texto) => texto) {
    let mejor = { via: null, objetivo: null, parecido: 0 };
    for (const objetivo of lista) {
      for (const via of vias) {
        for (const candidata of new Set([via.norm, sinArticulo(via.norm)].map(preparar))) {
          const parecido = ratio(objetivo.norm, candidata);
          if (parecido > mejor.parecido) mejor = { via, objetivo, parecido };
        }
      }
    }
    return mejor;
  }

  /** El tipo de vía con que se escribe el resultado: el que se leyó o, si no había, el del callejero. */
  const tipoDeSalida = (partes, via) => partes.leido || TIPOS.get(sinEspacios(via.tipo)) || via.tipo;

  /**
   * Un nombre pegado con una cifra por una letra («PINAR1SECO»): si hay una palabra con cifra y letras antes
   * del número de portal, se arregla la cifra y se compara sin espacios (también sin la letra inicial, que
   * podría ser el tipo de vía pegado). Devuelve { via, parecido, leido, resto } o null.
   */
  function garabato(texto, vias) {
    const limpio = limpiarDireccion(texto);
    const { leido, palabras } = separarTipo(limpio.split(' ').filter(Boolean), tiposDelCallejero());
    const portal = palabras.findIndex((palabra, i) => i >= 1 && NUMERO_DE_PORTAL.test(palabra));
    const nombre = palabras.slice(0, portal < 0 ? palabras.length : portal);
    if (!nombre.some((palabra) => CIFRA_Y_LETRAS.test(palabra))) return null;
    const pegado = nombre
      .map((palabra) => palabra.replace(/1/g, 'I').replace(/0/g, 'O').replace(/5/g, 'S'))
      .join('');
    const buscados = [pegado];
    if (pegado.length > MIN_LETRAS_PARA_QUITAR_LA_INICIAL) buscados.push(pegado.slice(1));
    const lista = buscados
      .map(sinEspacios)
      .filter((norm) => norm.length >= MIN_LETRAS_GARABATO)
      .map((norm) => ({ norm, partes: {}, articulo: '' }));
    const mejor = masParecida(lista, vias, sinEspacios);
    if (!mejor.via) return null;
    const resto = palabras.slice(nombre.length).join(' ').replace(PISO_PEGADO, '$1 $2');
    return { via: mejor.via, parecido: mejor.parecido, leido, resto };
  }

  /** El resultado cuando la calle se da por buena. */
  const buena = (texto, datos) => ({ texto, validada: true, hayVias: true, masParecida: '', ...datos });

  /** La calle ya se sabe buena: se escribe con el nombre del callejero solo si estaba escrita distinta. */
  function corregida(texto, { via, objetivo, parecido }) {
    const { partes, articulo } = objetivo;
    const oficial =
      articulo && !forma(via.oficial).startsWith(articulo) ? unir(articulo, via.oficial) : via.oficial;
    const cambiada = forma(oficial) !== forma(partir(texto).nombre);
    const salida = cambiada ? unir(tipoDeSalida(partes, via), oficial, partes.resto) : texto;
    return buena(salida, { cambiada, oficial, parecido, resto: partes.resto });
  }

  /**
   * Comprueba y corrige la calle de un domicilio con las vías de esos códigos postales.
   * @param {string} domicilio  tal como se leyó («Calle de la Luna 12, piso tercero»)
   * @param {string[]} cps  el código postal leído, o los de la población si no se leyó
   * @returns {{texto: string, validada: boolean, cambiada: boolean, oficial: string, parecido: number,
   *   resto: string, hayVias: boolean, masParecida: string}}
   *   `texto` es el domicilio resultante: igual al leído salvo que `cambiada` (parecido ≥ 0,86 pero escrito
   *   distinto); `masParecida` es la vía más cercana cuando no llega al umbral (y no se ha cambiado nada).
   */
  function corregir(domicilio, cps = []) {
    const texto = limpiar(domicilio);
    const vias = candidatas(cps);
    const lista = objetivos(texto);
    const sinCorregir = {
      texto,
      validada: false,
      cambiada: false,
      oficial: '',
      parecido: 0,
      resto: '',
      hayVias: true,
    };
    if (vias.length === 0 || lista.length === 0)
      return { ...sinCorregir, hayVias: vias.length > 0, masParecida: '' };
    const mejor = masParecida(lista, vias);
    const pegada = garabato(texto, vias);
    if (pegada && pegada.parecido > mejor.parecido && pegada.parecido >= UMBRAL_GARABATO) {
      const salida = unir(tipoDeSalida(pegada, pegada.via), pegada.via.oficial, pegada.resto);
      return buena(salida, {
        cambiada: true,
        oficial: pegada.via.oficial,
        parecido: pegada.parecido,
        resto: pegada.resto,
      });
    }
    if (mejor.parecido < UMBRAL) {
      return { ...sinCorregir, parecido: mejor.parecido, masParecida: mejor.via?.oficial ?? '' };
    }
    return corregida(texto, mejor);
  }

  raiz.App.callejero = { UMBRAL, UMBRAL_GARABATO, partir, hayVias, corregir };
})(typeof window !== 'undefined' ? window : globalThis);
