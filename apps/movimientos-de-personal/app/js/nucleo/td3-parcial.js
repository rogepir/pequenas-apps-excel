/**
 * App.td3Parcial — la zona de lectura del pasaporte (TD3) cuando el OCR le ha comido parte de las líneas: el
 * relleno «<<<» del final de la línea 2, su principio (número y país) o el «P<PAÍS» de la línea de nombres. Los
 * datos de la línea 2 van delante y no dependen de su largo, y lo que da por bueno el dígito de control son las
 * dos fechas: sobre ellas se reconstruye la línea. Lo que no se puede comprobar (número, país, nombres) sale
 * vacío o para revisar. Los nombres no llevan control: solo valen palabras que están impresas en la página.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { mrzLineas, mrzDatos, paises } = raiz.App;
  const { RELLENO, comoCifras, comoLetras } = mrzLineas;
  const { clave } = raiz.Kit.texto;

  const LARGO_TD3 = 44;
  const INICIO_MINIMO = 8; // cuánto principio puede faltar: en la línea entera las fechas empiezan en el 13
  const INICIO_MAXIMO = 13;
  const MIN_RELLENOS = 3; // sin varios «<» no hay forma de fiarse del hueco
  const RELLENO_DEL_HUECO = RELLENO.repeat(INICIO_MAXIMO); // número y país, que no se pueden leer
  const PREFIJO_PAIS = 5; // «P<» y el código del país emisor
  const MAX_PREFIJO_SOBRANTE = 4;
  const MIN_LETRAS_PALABRA = 2;
  const CIFRA = '[0-9OQDILZSBGT]';
  const LARGOS_DE_PAIS = [3, 2]; // el OCR puede perder una letra del país
  const nucleoConPais = (largo) =>
    new RegExp(
      `^(?<num>[A-Z0-9<]{9})(?<cd>[0-9])(?<pais>[A-Z0-9<]{${largo}})(?<nac>[0-9A-Z]{6})(?<cdn>[0-9A-Z])(?<sexo>[MFX<])(?<cad>[0-9A-Z]{6})(?<cdc>[0-9A-Z])`,
    );
  const FECHAS = new RegExp(
    `(?<nac>${CIFRA}{6})(?<cdn>${CIFRA})(?<sexo>[MF<])(?<cad>${CIFRA}{6})(?<cdc>${CIFRA})`,
    'g',
  );

  /** ¿La cifra de `linea` en `pos` es el control de los `largo` caracteres que empiezan en `desde`? */
  const cuadra = (linea, desde, largo, pos) =>
    mrzDatos.comprobar(linea.slice(desde, desde + largo), linea[pos]);

  const lineaCon = (cabeza, cola) => (cabeza + cola).padEnd(LARGO_TD3, RELLENO);

  /**
   * La línea 2 reconstruida con lo que se reconoce delante del relleno, o null si sus dos fechas no cuadran con su
   * dígito de control. Admite el país con dos letras (se rellena) y cifras por letras en lo que va numérico.
   */
  function nucleo(linea) {
    for (const largo of LARGOS_DE_PAIS) {
      const m = nucleoConPais(largo).exec(linea);
      if (!m) continue;
      const g = m.groups;
      const fechas = comoCifras(g.nac + g.cdn) + g.sexo + comoCifras(g.cad + g.cdc);
      const reconstruida = lineaCon(g.num + g.cd + g.pais.padEnd(3, RELLENO), fechas);
      if (cuadra(reconstruida, 13, 6, 19) && cuadra(reconstruida, 21, 6, 27)) return reconstruida;
    }
    return null;
  }

  /**
   * La línea 2 sin su principio: se ancla en el único sitio fiable, las dos fechas con su control y el sexo entre
   * ellas, a la altura que les toca. Número y país no se pueden leer de lo que queda: van vacíos.
   */
  function nucleoPorFechas(linea) {
    if ([...linea].filter((c) => c === RELLENO).length < MIN_RELLENOS) return null;
    for (const m of linea.matchAll(FECHAS)) {
      if (m.index < INICIO_MINIMO || m.index > INICIO_MAXIMO) continue;
      const { nac, cdn, sexo, cad, cdc } = m.groups;
      const resto = comoCifras(nac + cdn) + sexo + comoCifras(cad + cdc);
      const reconstruida = lineaCon(RELLENO_DEL_HUECO, resto);
      if (cuadra(reconstruida, 13, 6, 19) && cuadra(reconstruida, 21, 6, 27)) return reconstruida;
    }
    return null;
  }

  /** El país impreso suelto en la página («COL» en una línea sola): el único código conocido y sin reparar, o ''. */
  function paisSuelto(lineas) {
    const codigos = lineas
      .map((linea) => linea.trim().toUpperCase())
      .filter((linea) => linea.length === 3)
      .map((linea) => paises.reparar(linea))
      .filter((pais) => pais.conocido && !pais.reparado)
      .map((pais) => pais.codigo);
    const distintos = [...new Set(codigos)];
    return distintos.length === 1 ? distintos[0] : '';
  }

  // --- Nombres de la línea 1 ------------------------------------------------------------------------

  /** Las palabras (2 letras o más) de las líneas de un texto que no son de la banda, sin acentos y en mayúsculas. */
  function palabrasImpresas(lineas) {
    const palabras = lineas
      .filter((linea) => !linea.includes('<'))
      .flatMap(
        (linea) =>
          clave(linea)
            .toUpperCase()
            .match(/[A-Z]{2,}/g) ?? [],
      );
    return new Set(palabras);
  }

  /** La primera palabra puede llevar pegado lo que quedó del «P<PAÍS»: su final más largo que esté impreso. */
  function sinElPrefijo(palabra, impresas) {
    if (impresas.has(palabra)) return palabra;
    const hasta = Math.min(MAX_PREFIJO_SOBRANTE, palabra.length - MIN_LETRAS_PALABRA);
    for (let quitar = 1; quitar <= hasta; quitar++) {
      if (impresas.has(palabra.slice(quitar))) return palabra.slice(quitar);
    }
    return '';
  }

  const SOLO_LETRAS = /^[A-Z]{2,}$/;

  /** Las palabras de un trozo de la línea de nombres, con las cifras por letras, o null si alguna no son letras. */
  function palabrasDelTrozo(trozo) {
    const palabras = comoLetras(trozo).split(RELLENO).filter(Boolean);
    return palabras.length > 0 && palabras.every((palabra) => SOLO_LETRAS.test(palabra)) ? palabras : null;
  }

  /**
   * Apellidos y nombre de una línea de nombres comida por delante (sin «P<PAÍS» o con restos de él): se aceptan
   * solo si cada palabra está impresa en la propia página. Devuelve { apellidos, nombre } con las palabras
   * separadas por espacio, o null.
   */
  function nombres(candidatas, impresas) {
    for (const cruda of candidatas.filter((linea) => linea.includes('<<'))) {
      let cuerpo = cruda.replace(/<+$/, '');
      const entera = cuerpo.startsWith('P<') && cuerpo.length > PREFIJO_PAIS;
      if (entera) cuerpo = cuerpo.slice(PREFIJO_PAIS);
      const corte = cuerpo.indexOf('<<');
      if (corte < 1) continue;
      const apellidos = palabrasDelTrozo(cuerpo.slice(0, corte));
      const dados = palabrasDelTrozo(cuerpo.slice(corte + 2));
      if (!apellidos || !dados) continue;
      if (!entera) apellidos[0] = sinElPrefijo(apellidos[0], impresas);
      if (![...apellidos, ...dados].every((palabra) => impresas.has(palabra))) continue;
      return { apellidos: apellidos.join(' '), nombre: dados.join(' ') };
    }
    return null;
  }

  raiz.App.td3Parcial = {
    nucleo,
    nucleoPorFechas,
    paisSuelto,
    palabrasImpresas,
    nombres,
  };
})(typeof window !== 'undefined' ? window : globalThis);
