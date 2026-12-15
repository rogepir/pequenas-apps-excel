/**
 * App.clasificador — qué página es un texto de OCR (O-04, L-07 a L-11): anverso o reverso de un documento de
 * identidad, pasaporte, visado, permiso de conducción, resguardo de extranjería, certificado de la UE, certificado o
 * captura del banco, papel de la Seguridad Social, nómina, volante de empadronamiento, un papel que no hace falta
 * u otra cosa. Cada página suma puntos por señales de distinto peso (App.clasificadorSenales y
 * App.clasificadorSenalesPapeles: la MRZ con sus controles, un IBAN o un NUSS válidos, títulos, rótulos, la forma
 * de la imagen), los vetos quitan lo que no puede ser a la vez, y del reparto sale el tipo y cuánta confianza
 * hay en él: P1 es lo que suma el primero y P2 lo que suma el mejor rival que no sea su otra cara, y
 * confianza = mín(1, P1/10) · mín(1, (P1 − P2)/4). Con confianza baja la página es «otro» (no se saca de ella
 * ningún dato) salvo que su tipo sea el único claro: suma 1,5 o más y saca 1 al rival. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { clasificadorTexto, clasificadorTipos, clasificadorAcumulador, clasificadorSenales } = raiz.App;
  const { clasificadorSenalesPapeles: papeles, mrz } = raiz.App;
  const { TIPO, TIPOS_DE_BANCO, ROTULO, PUNTUABLES, sonCompatibles } = clasificadorTipos;

  const NIVEL = Object.freeze({ ALTA: 'alta', MEDIA: 'media', BAJA: 'baja' });
  const PUNTOS_PARA_FIARSE = 10;
  const VENTAJA_PARA_FIARSE = 4;
  const UMBRAL_ALTA = 0.6;
  const UMBRAL_MEDIA = 0.3;
  const MINIMO_POR_LADO = 4; // una página doble lleva por cada lado al menos esto, sin el título ni la forma
  const MARGEN_ANVERSO_REVERSO = 2;
  const DECIMALES_CONFIANZA = 10_000;
  // Suelo permisivo: con confianza baja, la página sigue siendo de su tipo si es el único claro (como una cascada de «si»).
  const SUELO_PUNTOS = 1.5;
  const SUELO_VENTAJA = 1;

  const { campoNumerado } = clasificadorSenales;

  /** confianza = mín(1, P1/10) · mín(1, (P1 − P2)/4): una evidencia dura sola pasa del suelo; un montón de palabras sueltas, no. */
  const confianzaDe = (p1, p2) =>
    Math.min(1, p1 / PUNTOS_PARA_FIARSE) * Math.min(1, Math.max(0, p1 - p2) / VENTAJA_PARA_FIARSE);

  const nivelDe = (confianza) =>
    confianza >= UMBRAL_ALTA ? NIVEL.ALTA : confianza >= UMBRAL_MEDIA ? NIVEL.MEDIA : NIVEL.BAJA;

  /** Anverso y reverso a la vez: cada lado con sus propias pruebas (el título y la forma de tarjeta son de los dos). */
  const esPaginaDoble = (acumulador) =>
    acumulador.total(TIPO.ANVERSO, 'E07', 'E09') >= MINIMO_POR_LADO &&
    acumulador.total(TIPO.REVERSO, 'E07', 'E09') >= MINIMO_POR_LADO;

  /** Por qué la confianza no es alta, o un aviso («página doble», «empate A/B»). */
  function motivoDe({ primero, segundo, rival, nivel, doble }) {
    if (doble) return { motivo: 'página doble: anverso y reverso', nivel };
    if (nivel === NIVEL.BAJA) {
      const empate = rival && primero.puntos - rival.puntos < 1;
      return { motivo: empate ? `empate ${primero.tipo}/${rival.tipo}` : 'puntos insuficientes', nivel };
    }
    const casiIgual =
      segundo &&
      sonCompatibles(primero.tipo, segundo.tipo) &&
      primero.puntos - segundo.puntos < MARGEN_ANVERSO_REVERSO;
    if (casiIgual && nivel === NIVEL.ALTA)
      return { motivo: 'anverso y reverso sin distinguir', nivel: NIVEL.MEDIA };
    return { motivo: rival && nivel === NIVEL.MEDIA ? `cerca de ${rival.tipo}` : null, nivel };
  }

  const vacio = (motivo, extra = {}) => ({
    tipo: TIPO.OTRO,
    mejor: TIPO.OTRO,
    puntos: 0,
    segundo: null,
    rival: null,
    confianza: 0,
    nivel: NIVEL.BAJA,
    motivo,
    doble: false,
    geometriaUsada: false,
    clasificacion: [],
    evidencias: [],
    vetos: [],
    indicios: 0,
    ...extra,
  });

  /** El reparto de puntos por tipo, de más a menos (los empates los deshace el orden de PUNTUABLES). */
  const clasificacionDe = (acumulador) =>
    PUNTUABLES.map((tipo, orden) => ({ tipo, orden, puntos: acumulador.total(tipo) }))
      .filter((fila) => fila.puntos > 0)
      .sort((a, b) => b.puntos - a.puntos || a.orden - b.orden);

  /** ¿El primero es el único tipo claro aunque la confianza sea baja? (suma lo bastante y saca ventaja al rival) */
  const esUnicoClaro = (primero, rival) =>
    primero.tipo !== TIPO.DESCARTABLE &&
    primero.puntos >= SUELO_PUNTOS &&
    primero.puntos - (rival?.puntos ?? 0) >= SUELO_VENTAJA;

  /** El tipo que se da a la página: el del primero (o «captura de la app» si es banco de app), u «otro» si no es claro. */
  function tipoFinal({ primero, rival, nivel, contexto, acumulador }) {
    if (nivel === NIVEL.BAJA && !esUnicoClaro(primero, rival)) return TIPO.OTRO;
    const deApp = primero.tipo === TIPO.BANCO && papeles.esCapturaDeApp(contexto, acumulador);
    return deApp ? TIPO.BANCO_APP : primero.tipo;
  }

  function decidir(contexto, acumulador, vetos) {
    const clasificacion = clasificacionDe(acumulador);
    const indicios = clasificacion.reduce((suma, fila) => suma + fila.puntos, 0);
    const base = { geometriaUsada: contexto.geometriaUsada, vetos, indicios };
    if (clasificacion.length === 0) return vacio('sin evidencias', base);
    const [primero, segundo = null] = clasificacion;
    const rival = clasificacion.slice(1).find((fila) => !sonCompatibles(primero.tipo, fila.tipo)) ?? null;
    const confianza = confianzaDe(primero.puntos, rival?.puntos ?? 0);
    const doble = esPaginaDoble(acumulador);
    const { motivo, nivel } = motivoDe({ primero, segundo, rival, nivel: nivelDe(confianza), doble });
    const certeza = nivelDe(confianza) === NIVEL.BAJA ? NIVEL.BAJA : nivel;
    return {
      ...vacio(motivo, base),
      tipo: tipoFinal({ primero, rival, nivel: certeza, contexto, acumulador }),
      mejor: primero.tipo,
      puntos: primero.puntos,
      segundo: segundo?.tipo ?? null,
      rival: rival?.tipo ?? null,
      confianza: Math.round(confianza * DECIMALES_CONFIANZA) / DECIMALES_CONFIANZA,
      nivel: certeza,
      doble,
      clasificacion,
      evidencias: acumulador.lista(),
    };
  }

  /**
   * Puntúa una página. `opciones`: `hoy` (para los siglos de las fechas de la MRZ) y la geometría que ayuda a
   * distinguir tarjeta de folio y título de cuerpo: `ancho` y `alto` de la imagen y las `palabras` con su caja.
   */
  function puntuar(texto, opciones = {}) {
    const contexto = clasificadorTexto.contexto(texto, opciones);
    const acumulador = clasificadorAcumulador.crear();
    clasificadorSenales.senalesDeIdentidad(contexto, acumulador, mrz.estudiar(texto, opciones.hoy));
    papeles.senalesDePapeles(contexto, acumulador);
    const vetos = papeles.aplicarVetos(acumulador, contexto);
    papeles.aspectoDeTarjeta(contexto, acumulador);
    return decidir(contexto, acumulador, vetos);
  }

  /** El tipo de página y lo que sustenta el veredicto: { tipo, confianza, nivel, motivo, doble, evidencias, … }. */
  const clasificar = puntuar;

  /** Cuántos indicios de «esto es un documento» hay en el texto, sea del tipo que sea (sirve para orientar la foto). */
  const indicios = (texto, opciones) => puntuar(texto, opciones).indicios;

  raiz.App.clasificador = { TIPO, TIPOS_DE_BANCO, ROTULO, NIVEL, clasificar, indicios, campoNumerado };
})(typeof window !== 'undefined' ? window : globalThis);
