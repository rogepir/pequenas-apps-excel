/**
 * App.mrzRepara — las zonas de lectura mecánica (MRZ) que no se leen a la primera: la tarjeta (TD1) a la que el
 * OCR se comió o inventó un carácter o confundió letras con cifras, el pasaporte (TD3, 2 líneas de 44) y el visado
 * (2 líneas de 36). Solo se acepta una lectura si cuadran los dígitos de control de lo importante (nacimiento,
 * caducidad y, si se puede, número y letra del DNI): por azar es casi imposible que cuadren. Si no cuadran, no se
 * toca nada. Los nombres y la nacionalidad no llevan dígito de control: tras reparar, siempre se revisan.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { mrzLineas, mrzDatos, mrzFormatos, td3Parcial, paises } = raiz.App;
  const { RELLENO, candidatas, limpiarLinea, ajustar, comoCifras, comoLetras } = mrzLineas;
  const { control, leerFormato } = mrzDatos;
  const { LARGO } = mrzFormatos;

  // Plantilla por posición: D = cifra, L = letra, el resto vale cualquier cosa (la «S» del sexo no se toca).
  const PLANTILLA = Object.freeze({
    linea1: `LLL${'A'.repeat(11)}D${'A'.repeat(15)}`, // 0-2 tipo y país, 14 dígito de control del número
    linea2: `DDDDDDDSDDDDDDDLLL${'A'.repeat(11)}D`, // nacimiento+cd, sexo, caducidad+cd, nacionalidad, cd compuesto
    linea3: 'A'.repeat(LARGO.TD1),
  });
  const LARGO_VISADO = 36;
  const MAX_CANDIDATAS = 6;
  const MENOS_LARGA = 28; // una línea de tarjeta con 28 a 34 caracteres se puede reparar
  const MAS_LARGA = 34;
  const TD3_MENOS = 36; // y una de pasaporte, con 36 a 48
  const TD3_MAS = 48;
  const MAX_CIFRAS_EN_NOMBRES = 3;
  const MIN_NUCLEO = 28; // una línea 2 de pasaporte sin relleno ni principio: número, país, fechas y controles
  const INICIO_BUSQUEDA_RELLENO = 20; // desde dónde se prueba a alargar una línea de pasaporte
  const POSICIONES_NUMERICAS_TD3 = [9, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 24, 25, 26, 27, 42, 43];
  const PUNTOS = Object.freeze({
    control: 3,
    controlSuelto: 1,
    pista: 1,
    compuesto: 3,
    nombres: 2,
    sinCifras: 2,
  });
  const LINEA_1_VISADO = /^V[A-Z<][A-Z]{3}[A-Z<]/;
  const LINEA_2_VISADO = /^.{10}[A-Z<]{3}\d{6}.[MF<]\d{6}/;

  /** Las variantes de 30 caracteres de una línea cruda: pone o quita los «<» que el OCR perdió o inventó. */
  function variantes(linea) {
    const n = linea.length;
    const insertar = (texto, i) => texto.slice(0, i) + RELLENO + texto.slice(i);
    if (n === LARGO.TD1) return [linea];
    if (n === LARGO.TD1 - 1) return Array.from({ length: n + 1 }, (_, i) => insertar(linea, i));
    if (n === LARGO.TD1 + 1)
      return Array.from({ length: n }, (_, i) => linea.slice(0, i) + linea.slice(i + 1));
    if (n > LARGO.TD1 + 1 && n <= MAS_LARGA)
      return Array.from({ length: n - LARGO.TD1 + 1 }, (_, i) => linea.slice(i, i + LARGO.TD1));
    if (n !== LARGO.TD1 - 2) return [];
    const resultado = [];
    for (let i = 0; i <= n; i++)
      for (let j = i; j <= n + 1; j++) {
        const una = insertar(linea, i);
        resultado.push(insertar(una, Math.min(j + 1, una.length)));
      }
    return resultado;
  }

  /** Cifras donde la plantilla pide cifras y letras donde pide letras. */
  const aplicar = (linea, plantilla) =>
    [...linea]
      .map((caracter, i) => {
        if (plantilla[i] === 'D') return comoCifras(caracter);
        return plantilla[i] === 'L' ? comoLetras(caracter) : caracter;
      })
      .join('');

  /** ¿El carácter de la posición `posicion` es el dígito de control de lo que hay en `desde` con `largo` letras? */
  const cuadra = (linea, desde, largo, posicion) =>
    /\d/.test(linea[posicion] ?? '') && control(linea.slice(desde, desde + largo)) === linea[posicion];

  const puntosDeLinea1 = (l) =>
    PUNTOS.control * Number(cuadra(l, 5, 9, 14)) + Number(l[0] === 'I') + Number(l.slice(2, 5) === 'ESP');
  const puntosDeLinea2 = (l) =>
    PUNTOS.control * Number(cuadra(l, 0, 6, 6)) +
    PUNTOS.control * Number(cuadra(l, 8, 6, 14)) +
    Number('MF<'.includes(l[7])) +
    Number(/^[A-Z]{3}$/.test(l.slice(15, 18)));
  const puntosDeLinea3 = (l) =>
    (l.replace(/<+$/, '').includes('<<') ? PUNTOS.nombres : 0) + (/\d/.test(l) ? 0 : PUNTOS.sinCifras);

  /** De las variantes de una línea cruda, la que más puntos saca con su plantilla (a igualdad, la primera). */
  function mejorVariante(cruda, plantilla, puntos) {
    let mejor = '';
    let mejorPuntos = -1;
    for (const variante of variantes(cruda)) {
      const arreglada = aplicar(variante, plantilla);
      const total = puntos(arreglada);
      if (total > mejorPuntos) {
        mejorPuntos = total;
        mejor = arreglada;
      }
    }
    return mejor;
  }

  /** El dígito de control compuesto de la línea 2 de una tarjeta, que cubre campos de las dos primeras líneas. */
  function compuestoCuadra(linea1, linea2) {
    const cubierto = linea1.slice(5, 30) + linea2.slice(0, 7) + linea2.slice(8, 15) + linea2.slice(18, 29);
    return /\d/.test(linea2[29]) && control(cubierto) === linea2[29];
  }

  /** ¿Sirve la lectura reparada? El nacimiento debe cuadrar y, además, el DNI/NIE o la caducidad. */
  function aceptable(zona) {
    if (!zona.nacimiento.fecha || !zona.nacimiento.control) return false;
    return Boolean(zona.documento.valor) || Boolean(zona.caducidad.fecha && zona.caducidad.control);
  }

  /** La tarjeta (TD1) reparada con la mejor combinación de líneas, o null si ninguna cuadra. */
  function repararTd1(texto, hoy) {
    const crudas = candidatas(texto)
      .filter((linea) => linea.length >= MENOS_LARGA && linea.length <= MAS_LARGA)
      .slice(-MAX_CANDIDATAS);
    if (crudas.length < 3) return null;
    const por = (plantilla, puntos) => crudas.map((cruda) => mejorVariante(cruda, plantilla, puntos));
    const [primeras, segundas, terceras] = [
      por(PLANTILLA.linea1, puntosDeLinea1),
      por(PLANTILLA.linea2, puntosDeLinea2),
      por(PLANTILLA.linea3, puntosDeLinea3),
    ];
    let mejor = null;
    let mejorPuntos = -1;
    for (const [i, primera] of primeras.entries())
      for (const [j, segunda] of segundas.entries())
        for (const [k, tercera] of terceras.entries()) {
          if (i === j || i === k || j === k || ![primera, segunda, tercera].every((l) => l.length === 30))
            continue;
          const puntos =
            puntosDeLinea1(primera) +
            puntosDeLinea2(segunda) +
            puntosDeLinea3(tercera) +
            (compuestoCuadra(primera, segunda) ? PUNTOS.compuesto : 0);
          if (puntos <= mejorPuntos) continue;
          const zona = leerFormato('TD1', [primera, segunda, tercera], hoy);
          if (!aceptable(zona)) continue;
          mejor = { ...zona, reparada: true };
          mejorPuntos = puntos;
        }
    return mejor;
  }

  // --- Pasaporte (TD3) -----------------------------------------------------------------------------

  /** Lleva una línea de pasaporte a 44 caracteres alargando su racha de «<» más larga, o recortando. */
  function variantesTd3(linea) {
    if (linea.length === LARGO.TD3) return [linea];
    if (linea.length < TD3_MENOS || linea.length > TD3_MAS) return [];
    if (linea.length > LARGO.TD3)
      return Array.from({ length: linea.length - LARGO.TD3 + 1 }, (_, i) => linea.slice(i, i + LARGO.TD3));
    const falta = RELLENO.repeat(LARGO.TD3 - linea.length);
    const rachas = [...linea.matchAll(/<{2,}/g)].sort((a, b) => b[0].length - a[0].length);
    const resultado =
      rachas.length > 0 ? [linea.slice(0, rachas[0].index) + falta + linea.slice(rachas[0].index)] : [];
    for (let i = INICIO_BUSQUEDA_RELLENO; i <= linea.length; i++)
      resultado.push(linea.slice(0, i) + falta + linea.slice(i));
    return resultado;
  }

  /** Cifras en las posiciones de la línea 2 de un pasaporte que solo pueden ser cifras. */
  function aplicarTd3(linea) {
    const caracteres = [...linea];
    for (const i of POSICIONES_NUMERICAS_TD3) caracteres[i] = comoCifras(caracteres[i]);
    return caracteres.join('');
  }

  const puntosTd3 = (l) =>
    Number(cuadra(l, 0, 9, 9)) +
    PUNTOS.control * Number(cuadra(l, 13, 6, 19)) +
    PUNTOS.control * Number(cuadra(l, 21, 6, 27)) +
    Number(cuadra(l, 28, 14, 42)) +
    Number('MF<'.includes(l[20])) +
    Number(/^[A-Z]{3}$/.test(l.slice(10, 13)));

  /** La línea de nombres de un pasaporte: «P<…<<…» con a lo sumo unas cifras mal leídas (la línea 2 puede empezar por P). */
  const esLineaDeNombres = (linea) =>
    linea.startsWith('P') &&
    linea.includes('<<') &&
    (linea.match(/\d/g) ?? []).length <= MAX_CIFRAS_EN_NOMBRES;

  /** La mejor línea 2 de pasaporte entre las candidatas (con relleno alargado o recortado), o null. */
  function mejorSegunda(crudas) {
    let segunda = null;
    let mejorPuntos = -1;
    for (const cruda of crudas)
      for (const variante of variantesTd3(cruda)) {
        const arreglada = aplicarTd3(variante);
        const puntos = puntosTd3(arreglada);
        if (puntos > mejorPuntos) {
          mejorPuntos = puntos;
          segunda = arreglada;
        }
      }
    return segunda && cuadra(segunda, 13, 6, 19) && cuadra(segunda, 21, 6, 27) ? segunda : null;
  }

  /** Todas las líneas del texto como líneas de zona de lectura: a una sin relleno ya no se le nota que lo es. */
  const todasLimpias = (texto) => String(texto).split(/\r?\n/).map(limpiarLinea);

  /**
   * La línea 2 cuando el OCR le ha comido el relleno (que no llega al largo mínimo) o el principio: los datos van
   * delante y mandan los controles de las dos fechas. `sinPrincipio`: el número y el país no se pueden leer.
   */
  function segundaParcial(texto) {
    const largas = todasLimpias(texto).filter((linea) => linea.length >= MIN_NUCLEO);
    const entera = largas.map(td3Parcial.nucleo).find(Boolean);
    if (entera) return { segunda: entera, sinPrincipio: false };
    const sinInicio = largas.map(td3Parcial.nucleoPorFechas).find(Boolean);
    return { segunda: sinInicio ?? null, sinPrincipio: Boolean(sinInicio) };
  }

  /** Completa una zona de pasaporte: el país suelto si el de la banda no se entiende, y los nombres de lo impreso. */
  function completarTd3(zona, texto, crudas, sinPrincipio) {
    const lineas = String(texto).split(/\r?\n/);
    const completa = { ...zona, reparada: true };
    if (zona.paisReparado && !paises.reparar(zona.nacionalidad).conocido) {
      const suelto = td3Parcial.paisSuelto(lineas);
      if (suelto) completa.nacionalidad = suelto;
    }
    if (zona.apellidos || zona.nombre) return completa;
    const impresas = td3Parcial.palabrasImpresas(lineas);
    const hallados = td3Parcial.nombres(sinPrincipio ? candidatas(texto) : crudas, impresas);
    return hallados ? { ...completa, ...hallados } : completa;
  }

  /**
   * El pasaporte (TD3): la línea 2 que cuadra en las dos fechas y, si hay, la línea de nombres. Null si no cuadran.
   * Si no cuadra entera se prueba con la línea 2 sin su relleno o sin su principio (ver App.td3Parcial).
   */
  function leerTd3(texto, hoy) {
    const lineas = candidatas(texto);
    const crudas = lineas.filter((linea) => linea.length >= TD3_MENOS && linea.length <= TD3_MAS);
    let hallada = { segunda: mejorSegunda(crudas), sinPrincipio: false };
    if (!hallada.segunda) hallada = segundaParcial(texto);
    if (!hallada.segunda) return null;
    const primera = crudas.find(esLineaDeNombres) ?? '';
    const zona = leerFormato('TD3', [ajustar(primera, LARGO.TD3), hallada.segunda], hoy);
    return zona.nacimiento.fecha ? completarTd3(zona, texto, crudas, hallada.sinPrincipio) : null;
  }

  // --- Visado --------------------------------------------------------------------------------------

  /** El visado (2 líneas de 36): se acepta solo si cuadran los controles del nacimiento y de la validez. */
  function leerVisado(texto, hoy) {
    const lineas = candidatas(texto).map((linea) => ajustar(linea, LARGO_VISADO));
    for (let i = 0; i + 1 < lineas.length; i++) {
      const [primera, segunda] = [lineas[i], lineas[i + 1]];
      if (!LINEA_1_VISADO.test(primera) || !primera.replace(/<+$/, '').includes('<<')) continue;
      if (!LINEA_2_VISADO.test(segunda) || !cuadra(segunda, 13, 6, 19) || !cuadra(segunda, 21, 6, 27))
        continue;
      const zona = leerFormato('VISADO', [primera, segunda], hoy);
      if (zona.nacimiento.fecha && zona.caducidad.fecha) return { ...zona, reparada: true };
    }
    return null;
  }

  raiz.App.mrzRepara = { repararTd1, leerTd3, leerVisado, variantes };
})(typeof window !== 'undefined' ? window : globalThis);
