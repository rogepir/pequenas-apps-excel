/**
 * App.hojaConVarios — una hoja o página que trae dos documentos (las dos caras de un DNI escaneadas juntas, dos
 * reversos, una tarjeta junto a otro papel) se parte en un trozo por documento y cada trozo se lee como si
 * hubiera llegado en su propio archivo; leída entera, la hoja se tomaría por una sola tarjeta y se mezclarían los
 * rótulos de una cara con los valores de la otra. Solo se parte con prueba: los renglones se separan por un hueco
 * grande Y a los dos lados hay caras distintas de documentos de identidad (anverso y reverso, dos reversos, dos
 * anversos). Un padrón, una nómina o un certificado no se parten: se perdería la relación entre rótulos y valores.
 * Y si al partir se lee peor, se queda la hoja entera. Funciones puras sobre las cajas de las palabras (en los
 * píxeles de la imagen ya girada y enderezada); recortar y leer los trozos lo hace la pantalla.
 */
(function (raiz) {
  'use strict';

  const { clasificador, mrzLineas, mrz, renglones } = raiz.App;
  const { clave } = raiz.Kit.texto;
  const { TIPO } = clasificador;

  // Solo se parten las hojas ya clasificadas como un documento de identidad (con banda MRZ también: sale «reverso»).
  const TIPOS_QUE_SE_PARTEN = [TIPO.ANVERSO, TIPO.REVERSO, TIPO.PERMISO, TIPO.EXTRANJERIA];
  const TIPOS_DE_OTRA_COSA = [
    TIPO.NOMINA,
    TIPO.BANCO,
    TIPO.BANCO_APP,
    TIPO.SEGURIDAD_SOCIAL,
    TIPO.EMPADRONAMIENTO,
  ];
  const MIN_RENGLONES_DE_HOJA = 4;
  const MIN_RENGLONES_PARA_DIVIDIR = 6;
  const LETRAS_MINIMAS_DE_UNA_ZONA = 12; // con menos texto no es un documento
  const ANCHO_MAXIMO_DE_TARJETA = 0.68; // un bloque más ancho que esto de la hoja es un papel, no una tarjeta
  const HUECO_VERTICAL = 2.5; // alturas de letra que separan dos bloques candidatos, entre filas
  const HUECO_HORIZONTAL = 3; // y entre columnas
  const HUECO_DENTRO_DEL_RENGLON = 2; // dos palabras de una misma fila más lejos que esto son renglones distintos
  const MAX_ZONAS = 4;
  const MAX_CORTES = 6;
  const MAX_PROFUNDIDAD = 3;
  const MARGEN_DEL_TEXTO = 1.5; // alturas de letra que se dejan alrededor de cada trozo
  const SOLAPE_MAXIMO = 0.25; // dos zonas encima una de otra (más de esto de la menor): algo no cuadra
  const LETRAS_DE_BANDA_DE_PASAPORTE = 40;
  const TEXTO_MINIMO_DE_VARIOS = 0.9; // al partir se admite un 10 % menos de texto (el ruido del fondo cuenta en la entera)
  const CONFIANZA_MINIMA = 40; // por palabra, de 0 a 100: lo que lee peor no cuenta como texto

  const ROTULOS_DEL_REVERSO = Object.freeze([
    ['domicili', 1],
    ['lugardenac', 2],
    ['llocdenaix', 2],
    ['hijoade', 4],
    ['filladae', 4],
    ['equipo', 8],
  ]); // un bit por rótulo: dos bloques que repiten el mismo no son de la misma tarjeta
  const ROTULOS_DE_ANVERSO = ['apellidos', 'surname', 'cognoms'];

  const plano = (texto) => clave(texto).replace(/[^a-z0-9]/g, '');
  const letrasDe = (texto) => (String(texto).match(/[\p{L}\p{N}]/gu) ?? []).length;
  const letrasDeVarias = (cajas) => cajas.reduce((suma, caja) => suma + letrasDe(caja.texto), 0);

  const mediana = (numeros) => {
    const ordenados = [...numeros].sort((a, b) => a - b);
    const medio = ordenados.length / 2;
    if (ordenados.length === 0) return 0;
    return ordenados.length % 2 === 1
      ? ordenados[Math.floor(medio)]
      : (ordenados[medio - 1] + ordenados[medio]) / 2;
  };

  /** La altura de letra de un grupo de cajas: la mediana del lado más corto de cada una. */
  const alturaDeLetra = (cajas) =>
    mediana(cajas.map((c) => Math.min(c.alto, c.x1 - c.x0)).filter((lado) => lado > 0));

  // ---- los renglones ------------------------------------------------------------------------------

  const unir = (palabras) => ({
    texto: palabras.map((p) => p.texto).join(' '),
    x0: Math.min(...palabras.map((p) => p.x0)),
    y0: Math.min(...palabras.map((p) => p.y0)),
    x1: Math.max(...palabras.map((p) => p.x1)),
    y1: Math.max(...palabras.map((p) => p.y1)),
  });

  const conAlto = (caja) => ({ ...caja, alto: caja.y1 - caja.y0, centroY: (caja.y0 + caja.y1) / 2 });

  /** Una fila de palabras, partida donde dos palabras seguidas quedan muy separadas (dos tarjetas lado a lado). */
  function tramosDeFila(fila) {
    const hueco = HUECO_DENTRO_DEL_RENGLON * mediana(fila.map((p) => p.alto));
    const tramos = [[fila[0]]];
    for (const palabra of fila.slice(1)) {
      const tramo = tramos[tramos.length - 1];
      if (palabra.x0 - tramo[tramo.length - 1].x1 > hueco) tramos.push([palabra]);
      else tramo.push(palabra);
    }
    return tramos;
  }

  /** Los renglones de la página: cada fila de palabras, partida por sus huecos grandes, como una sola caja. */
  function renglonesDe(palabras) {
    const filas = renglones.filasVisuales(renglones.comoCajas(palabras));
    return filas.flatMap((fila) => tramosDeFila(fila).map((tramo) => conAlto(unir(tramo))));
  }

  // ---- ¿son documentos distintos? -----------------------------------------------------------------

  /** Qué rótulos de documento de identidad lleva un bloque de renglones. */
  function rasgosDe(cajas) {
    const planos = cajas.map((caja) => plano(caja.texto));
    const bandas = cajas.filter((caja) => mrzLineas.parecida(caja.texto));
    const reverso = ROTULOS_DEL_REVERSO.reduce(
      (bits, [rotulo, bit]) => (planos.some((p) => p.includes(rotulo)) ? bits | bit : bits),
      0,
    );
    const texto = renglones.lineasVisuales(cajas.map(({ texto, ...caja }) => ({ texto, caja }))).join('\n');
    return {
      apellidos: planos.some((p) => ROTULOS_DE_ANVERSO.some((rotulo) => p.includes(rotulo))),
      reverso,
      banda: bandas.length >= 2,
      pasaporte: bandas.some((b) => b.texto.replace(/\s/g, '').length >= LETRAS_DE_BANDA_DE_PASAPORTE),
      otraCosa: TIPOS_DE_OTRA_COSA.includes(clasificador.clasificar(texto).tipo),
    };
  }

  const ancho = (cajas) =>
    cajas.length === 0 ? 0 : Math.max(...cajas.map((c) => c.x1)) - Math.min(...cajas.map((c) => c.x0));

  /** ¿Es un bloque con el dorso de un documento (rótulos del reverso o banda) y no un anverso? */
  const esDorso = (rasgos) => rasgos.reverso !== 0 || rasgos.banda;

  // Cada prueba mira a los dos bloques; con una que se cumpla, son documentos distintos.
  const PRUEBAS = Object.freeze([
    (x, y) => x.apellidos && y.apellidos, // dos anversos
    (x, y) => x.banda && y.banda, // dos bandas
    (x, y) => (x.reverso & y.reverso) !== 0, // el mismo rótulo del reverso a los dos lados
    (x, y) => x.apellidos && !esDorso(x) && esDorso(y) && !y.apellidos, // anverso y reverso
    (x, y) => y.apellidos && !esDorso(y) && esDorso(x) && !x.apellidos,
    (x, y) => (x.apellidos || esDorso(x)) && !(y.apellidos || esDorso(y)) && y.otraCosa, // un documento junto a otro papel
    (x, y) => (y.apellidos || esDorso(y)) && !(x.apellidos || esDorso(x)) && x.otraCosa,
  ]);

  /** Prueba de que dos bloques son documentos distintos: no basta con que haya un hueco entre ellos. */
  function sonDocumentosDistintos(anchoHoja, a, b) {
    const pocoTexto = [a, b].some((bloque) => letrasDeVarias(bloque) < LETRAS_MINIMAS_DE_UNA_ZONA);
    const esUnPapel = [a, b].some((bloque) => ancho(bloque) > ANCHO_MAXIMO_DE_TARJETA * anchoHoja);
    if (pocoTexto || esUnPapel) return false;
    const [x, y] = [rasgosDe(a), rasgosDe(b)];
    if (x.pasaporte || y.pasaporte) return false; // en la hoja de datos del pasaporte rótulos y banda van juntos
    return PRUEBAS.some((prueba) => prueba(x, y));
  }

  // ---- dónde cortar -------------------------------------------------------------------------------

  /** Los huecos candidatos entre renglones (vertical) o entre columnas, del mayor al menor: { vertical, corte }. */
  function cortesDe(cajas, altura) {
    const candidatos = [];
    for (const vertical of [true, false]) {
      const tramos = cajas.map((c) => (vertical ? [c.y0, c.y1] : [c.x0, c.x1])).sort((a, b) => a[0] - b[0]);
      const minimo = (vertical ? HUECO_VERTICAL : HUECO_HORIZONTAL) * altura;
      let fin = tramos[0][1];
      for (const [inicio, final] of tramos.slice(1)) {
        if (inicio - fin >= minimo) {
          candidatos.push({ vertical, corte: (inicio + fin) / 2, hueco: (inicio - fin) / altura });
        }
        fin = Math.max(fin, final);
      }
    }
    return candidatos.sort((a, b) => b.hueco - a.hueco);
  }

  /** Reparte los renglones a un lado y otro de un corte, por su centro. */
  function repartir(cajas, { vertical, corte }) {
    const antes = [];
    const despues = [];
    for (const caja of cajas) {
      const centro = vertical ? (caja.y0 + caja.y1) / 2 : (caja.x0 + caja.x1) / 2;
      (centro < corte ? antes : despues).push(caja);
    }
    return [antes, despues];
  }

  /** Los bloques de documentos distintos en que se parte este grupo de renglones (él mismo si no hay prueba). */
  function dividir(anchoHoja, cajas, profundidad) {
    if (profundidad >= MAX_PROFUNDIDAD || cajas.length < MIN_RENGLONES_PARA_DIVIDIR) return [cajas];
    const altura = alturaDeLetra(cajas);
    if (altura <= 0) return [cajas];
    for (const corte of cortesDe(cajas, altura).slice(0, MAX_CORTES)) {
      const [antes, despues] = repartir(cajas, corte);
      if (!sonDocumentosDistintos(anchoHoja, antes, despues)) continue;
      return [...dividir(anchoHoja, antes, profundidad + 1), ...dividir(anchoHoja, despues, profundidad + 1)];
    }
    return [cajas];
  }

  // ---- las zonas ----------------------------------------------------------------------------------

  /** El rectángulo que envuelve estos renglones con un margen, sin salirse de la hoja: { x, y, ancho, alto } en píxeles. */
  function alrededorDelTexto(cajas, anchoHoja, altoHoja) {
    const margen = MARGEN_DEL_TEXTO * alturaDeLetra(cajas);
    const x0 = Math.max(0, Math.floor(Math.min(...cajas.map((c) => c.x0)) - margen));
    const y0 = Math.max(0, Math.floor(Math.min(...cajas.map((c) => c.y0)) - margen));
    const x1 = Math.min(anchoHoja, Math.ceil(Math.max(...cajas.map((c) => c.x1)) + margen));
    const y1 = Math.min(altoHoja, Math.ceil(Math.max(...cajas.map((c) => c.y1)) + margen));
    return { x: x0, y: y0, ancho: Math.max(1, x1 - x0), alto: Math.max(1, y1 - y0) };
  }

  const seSolapan = (a, b) => {
    const horizontal = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x);
    const vertical = Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y);
    const menor = Math.min(a.ancho * a.alto, b.ancho * b.alto);
    return horizontal > 0 && vertical > 0 && horizontal * vertical > SOLAPE_MAXIMO * menor;
  };

  const hayZonasSolapadas = (zonas) =>
    zonas.some((zona, i) => zonas.slice(i + 1).some((otra) => seSolapan(zona, otra)));

  /**
   * Las zonas en que partir la hoja ya leída, de arriba abajo y de izquierda a derecha; null si se queda entera.
   * @param {{tipo: string, ancho: number, alto: number, palabras: object[]}} hoja  el tipo de la hoja, el tamaño de
   *   la imagen en que están medidas las cajas y las palabras del motor con su caja
   * @returns {{x: number, y: number, ancho: number, alto: number}[]|null}
   */
  function proponer({ tipo, ancho: anchoHoja, alto: altoHoja, palabras }) {
    if (!TIPOS_QUE_SE_PARTEN.includes(tipo) || !(anchoHoja > 0) || !(altoHoja > 0)) return null;
    const cajas = renglonesDe(palabras);
    if (cajas.length < MIN_RENGLONES_DE_HOJA) return null;
    const bloques = dividir(anchoHoja, cajas, 0);
    if (bloques.length < 2 || bloques.length > MAX_ZONAS) return null;
    const zonas = bloques
      .map((bloque) => alrededorDelTexto(bloque, anchoHoja, altoHoja))
      .sort((a, b) => a.y - b.y || a.x - b.x);
    return hayZonasSolapadas(zonas) ? null : zonas;
  }

  // ---- ¿se lee mejor partida? ---------------------------------------------------------------------

  /** Cuánto texto de fiar hay en una lectura: las letras y cifras de las palabras que el motor lee con confianza. */
  function puntosDe({ palabras }) {
    return palabras
      .filter((palabra) => (palabra.confianza ?? 100) >= CONFIANZA_MINIMA)
      .reduce((suma, palabra) => suma + letrasDe(palabra.texto), 0);
  }

  /**
   * ¿Leídos por separado se lee al menos como la hoja entera? Si se pierde la banda MRZ o hay menos texto de
   * fiar (un 10 % menos se admite), no vale la pena partir.
   * @param {{texto: string, palabras: object[]}} entera
   * @param {{texto: string, palabras: object[]}[]} trozos
   */
  function leeMejorPartida(entera, trozos) {
    if (mrz.hayZona(entera.texto) && !trozos.some((trozo) => mrz.hayZona(trozo.texto))) return false;
    const ahora = trozos.reduce((suma, trozo) => suma + puntosDe(trozo), 0);
    return ahora >= TEXTO_MINIMO_DE_VARIOS * puntosDe(entera);
  }

  raiz.App.hojaConVarios = { proponer, leeMejorPartida, sonDocumentosDistintos, renglonesDe };
})(typeof window !== 'undefined' ? window : globalThis);
