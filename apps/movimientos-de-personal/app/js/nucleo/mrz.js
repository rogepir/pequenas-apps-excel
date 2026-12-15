/**
 * App.mrz — la zona de lectura mecánica (las dos o tres líneas de letras, cifras y «<» al pie de un pasaporte, un
 * visado o una tarjeta de identidad), con sus dígitos de control (O-03). Se busca entre las líneas de un texto de
 * OCR por orden de fiabilidad: la tarjeta (TD1) con sus líneas elegidas por puntos, el visado, el pasaporte (TD3) y,
 * si nada cuadra, la tarjeta reparada (App.mrzRepara). Si nada es creíble pero hay líneas con el largo de una zona,
 * se devuelve tal cual con sus controles a `false`, para señalar en ámbar lo que falla en vez de tirar la lectura.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { mrzLineas, mrzFormatos, mrzDatos, mrzRepara } = raiz.App;

  const LINEAS = { TD1: 3, TD3: 2 };
  const HOLGURA_LARGO = 3; // el OCR pierde o añade algún carácter: se admite esa diferencia
  const MIN_RELLENOS = 3; // una zona «por el largo» necesita varios «<», porque no se ha podido comprobar nada
  // Por el largo de sus líneas: 28-33 es una tarjeta, 34-38 un visado y 40-48 un pasaporte.
  const LARGOS = Object.freeze({ tarjeta: [28, 33], visado: [34, 38], pasaporte: [40, 48] });
  const ULTIMO_CALCULO = { clave: '', valor: null };

  const cabeLinea = (linea, formato) => Math.abs(linea.length - mrzFormatos.LARGO[formato]) <= HOLGURA_LARGO;

  /** ¿Se puede creer esta lectura? Su DNI/NIE tiene la letra bien o sus dos fechas cuadran con su dígito. */
  function esCreible(zona) {
    if (!zona) return false;
    const fechas = [zona.nacimiento, zona.caducidad];
    return Boolean(zona.documento.valor) || fechas.every((dato) => dato.fecha && dato.control);
  }

  /** La primera zona creíble de un estudio (tarjeta, visado, pasaporte o tarjeta reparada), o null. */
  const zonaCreible = ({ td1, visado, td3, reparada }) => td1 ?? visado ?? td3 ?? reparada ?? null;

  /** La tarjeta (TD1) con las tres líneas mejor puntuadas entre las candidatas, o null si no hay tres. */
  function tarjetaPorPuntos(candidatas, hoy) {
    const triple = mrzLineas.elegirTd1(candidatas);
    if (!triple) return null;
    return mrzDatos.leerFormato(
      'TD1',
      triple.map((linea, i) => mrzDatos.ajustarLinea(linea, 'TD1', i)),
      hoy,
    );
  }

  /** Las líneas seguidas con el largo de una zona de pasaporte o de tarjeta, por si nada cuadra (como se leyeron). */
  function zonaPorLargo(candidatas, hoy) {
    const lineas = candidatas.filter((linea) => (linea.match(/</g) ?? []).length >= MIN_RELLENOS);
    for (const formato of ['TD3', 'TD1']) {
      const n = LINEAS[formato];
      for (let desde = 0; desde + n <= lineas.length; desde++) {
        const grupo = lineas.slice(desde, desde + n);
        if (!grupo.every((linea) => cabeLinea(linea, formato))) continue;
        const ajustadas = grupo.map((linea, i) => mrzDatos.ajustarLinea(linea, formato, i));
        return mrzDatos.leerFormato(formato, ajustadas, hoy);
      }
    }
    return null;
  }

  /** Cuántas líneas «parecidas a MRZ» hay y cuántas con el largo de cada formato (sin que cuadre nada). */
  function largosDe(candidatas) {
    const largos = candidatas.map((linea) => linea.length);
    const entre = ([min, max]) => largos.filter((largo) => largo >= min && largo <= max).length;
    return {
      parecidas: largos.length,
      tarjeta: entre(LARGOS.tarjeta),
      visado: entre(LARGOS.visado),
      pasaporte: entre(LARGOS.pasaporte),
    };
  }

  function estudiarSinMemoria(texto, hoy) {
    const candidatas = mrzLineas.candidatas(texto);
    const estudio = {
      td1: null,
      visado: null,
      td3: null,
      reparada: null,
      largos: largosDe(candidatas),
      candidatas,
    };
    if (candidatas.length === 0) return estudio;
    const tarjeta = tarjetaPorPuntos(candidatas, hoy);
    estudio.td1 = esCreible(tarjeta) ? tarjeta : null;
    estudio.visado = mrzRepara.leerVisado(texto, hoy);
    estudio.td3 = mrzRepara.leerTd3(texto, hoy);
    if (!estudio.td1) estudio.reparada = mrzRepara.repararTd1(texto, hoy);
    return estudio;
  }

  /**
   * Lo que hay de zona de lectura en un texto: { td1, visado, td3, reparada, largos } con cada zona leída y creíble
   * (o null) y, en `largos`, cuántas líneas parecen MRZ y de qué largo (para el clasificador de páginas).
   */
  function estudiar(texto, hoy = new Date()) {
    const clave = `${hoy.getTime()}|${texto}`;
    if (ULTIMO_CALCULO.clave !== clave) {
      ULTIMO_CALCULO.valor = estudiarSinMemoria(String(texto ?? ''), hoy);
      ULTIMO_CALCULO.clave = clave;
    }
    return ULTIMO_CALCULO.valor;
  }

  /**
   * Lee la MRZ de un texto de OCR. Devuelve null si no hay, o
   * { formato, apellidos, nombre, sexo, nacionalidad, paisReparado, numero, nacimiento, caducidad, personal,
   *   controlGlobal, documento, reparada }.
   * `numero`, `personal`: { valor, control }. `nacimiento`, `caducidad`: { fecha: 'dd/mm/aaaa'|null, control }.
   * `documento`: { valor, comprobado } el DNI/NIE que trae. `reparada`: salió de una reparación.
   */
  function leer(texto, hoy = new Date()) {
    const estudio = estudiar(texto, hoy);
    return zonaCreible(estudio) ?? zonaPorLargo(estudio.candidatas, hoy);
  }

  /** ¿Hay en el texto una zona de lectura creíble (de tarjeta, visado o pasaporte)? */
  const hayZona = (texto, hoy = new Date()) => zonaCreible(estudiar(texto, hoy)) !== null;

  raiz.App.mrz = { control: mrzDatos.control, estudiar, leer, hayZona };
})(typeof window !== 'undefined' ? window : globalThis);
