/**
 * App.mrzDatos — los datos que lleva cada línea de una zona de lectura mecánica (MRZ), en los formatos TD1
 * (tarjeta, 3 líneas de 30) y TD3 (pasaporte, 2 de 44), con sus dígitos de control (O-03); dónde está cada dato
 * lo dice App.mrzFormatos. Parte de líneas ya
 * elegidas (App.mrzLineas) y las corrige según lo que toca en cada sitio (cifra o letra). Cada dato lleva
 * `control`: si su dígito de control cuadra; un dato sin control (nombres, sexo, nacionalidad) no se puede dar
 * por comprobado. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { comoCifras, comoLetras } = raiz.App.textoOcr;
  const { fechas, paises, mrzLineas } = raiz.App;
  const { corta: fechaATexto } = raiz.Kit.fechas;
  const { RELLENO } = mrzLineas;
  const { LARGO, DISPOSICION, trozo, datoDe } = raiz.App.mrzFormatos;

  const PESOS = [7, 3, 1];
  const BASE_LETRAS = 10; // en el control «A» vale 10 y «Z» vale 35
  const MODULO = 10;
  const RELLENO_MAL_LEIDO = /[KCE<]{4,}/g;
  const SIGLO = 2000;
  const ANIO_DOS_CIFRAS = 100;
  const ANIOS_DE_VALIDEZ_POR_DELANTE = 50; // una caducidad hasta 50 años adelante es del siglo XXI; más allá, del XX
  const ANIO = [0, 2]; // «aammdd»: qué letras son el año, el mes y el día
  const MES = [2, 4];
  const DIA = [4, 6];
  const LARGO_DOCUMENTO = 9;
  const NO_ESPANOLA_CON_CIFRA = /^[012]\d{7}[A-Z]$/; // un NIE con la X, Y o Z leída como cifra
  const INICIALES_NIE = 'XYZ';
  const ESPANA = 'ESP';

  function valor(caracter) {
    if (/\d/.test(caracter)) return Number(caracter);
    return caracter === RELLENO ? 0 : caracter.charCodeAt(0) - 'A'.charCodeAt(0) + BASE_LETRAS;
  }

  /** Dígito de control de un campo (pesos 7-3-1, módulo 10), como carácter. */
  function control(campo) {
    const suma = [...campo].reduce(
      (total, caracter, i) => total + valor(caracter) * PESOS[i % PESOS.length],
      0,
    );
    return String(suma % MODULO);
  }

  /** ¿El dígito (leído como cifra) es el de control del campo? */
  const comprobar = (campo, digito) => control(campo) === comoCifras(digito);

  /** Lo mismo para un campo numérico: sus letras se leen como cifras (O→0, I→1…). */
  const cuadra = (campo, digito) => comprobar(comoCifras(campo), digito);

  const fechasCuadran = (lineas, formato) =>
    ['nacimiento', 'caducidad'].every((dato) =>
      cuadra(
        datoDe(lineas, formato, dato),
        datoDe(lineas, formato, `control${dato[0].toUpperCase()}${dato.slice(1)}`),
      ),
    );

  const numeroCuadra = (lineas, formato) =>
    numero(datoDe(lineas, formato, 'numero'), datoDe(lineas, formato, 'controlNumero')).control;

  // Qué se comprueba en cada línea de cada formato: el número y las fechas están en líneas distintas en TD1.
  const COMPROBACIONES = {
    TD1: [numeroCuadra, fechasCuadran, () => false],
    TD3: [() => false, (lineas, formato) => numeroCuadra(lineas, formato) && fechasCuadran(lineas, formato)],
  };

  /** ¿Cuadran los dígitos de control de esta línea (la 1.ª o 2.ª de TD1, la 2.ª de TD3)? */
  function lineaCuadra(linea, formato, indice) {
    // `datoDe` busca cada dato por el número de su línea: basta una lista con solo esa línea en su sitio.
    const lineas = [];
    lineas[indice] = linea;
    return COMPROBACIONES[formato][indice](lineas, formato);
  }

  const ceroSobrante = (linea, i) => /[O0]/.test(linea[i]) && i > 0 && /[O0]/.test(linea[i - 1]);

  /**
   * Lleva una línea al largo de su formato. El OCR a veces repite un cero de una tanda de ceros: si los controles
   * de la línea no cuadran, se prueba a quitar uno de esos ceros repetidos y se acepta solo si entonces cuadran.
   */
  function ajustarLinea(linea, formato, indice) {
    const ajustada = mrzLineas.ajustar(linea, LARGO[formato]);
    if (lineaCuadra(ajustada, formato, indice)) return ajustada;
    for (let i = 1; i < linea.length; i++) {
      if (!ceroSobrante(linea, i)) continue;
      const candidata = mrzLineas.ajustar(linea.slice(0, i) + linea.slice(i + 1), LARGO[formato]);
      if (lineaCuadra(candidata, formato, indice)) return candidata;
    }
    return ajustada;
  }

  const sinRellenos = (campo) => campo.replace(/</g, ' ').trim();

  /** «VALDERRIEL<OSTRAMA<<ELVIRANA<<<<» → { apellidos: 'VALDERRIEL OSTRAMA', nombre: 'ELVIRANA' }. */
  function nombres(texto) {
    const [apellidos = '', resto = ''] = comoLetras(texto).replace(RELLENO_MAL_LEIDO, '<<').split('<<');
    return { apellidos: sinRellenos(apellidos), nombre: sinRellenos(resto) };
  }

  /** Año completo de un «aa»: un nacimiento no es del futuro; una caducidad es del siglo XXI salvo que quede muy lejos. */
  function anioCompleto(anio2, esNacimiento, hoy) {
    if (esNacimiento)
      return SIGLO + anio2 > hoy.getUTCFullYear() ? SIGLO + anio2 - ANIO_DOS_CIFRAS : SIGLO + anio2;
    const limite = hoy.getUTCFullYear() - SIGLO + ANIOS_DE_VALIDEZ_POR_DELANTE;
    return anio2 <= limite ? SIGLO + anio2 : SIGLO + anio2 - ANIO_DOS_CIFRAS;
  }

  /** Fecha «aammdd» con su dígito de control. */
  function fecha(campo, digito, esNacimiento, hoy) {
    const cifras = comoCifras(campo);
    const anio = anioCompleto(Number(cifras.slice(...ANIO)), esNacimiento, hoy);
    const leida = fechas.leer(`${cifras.slice(...DIA)}/${cifras.slice(...MES)}/${anio}`);
    return {
      fecha: leida.valor ? fechaATexto(leida.valor) : null,
      control: cuadra(campo, digito) && leida.valor !== null,
    };
  }

  /** Campo alfanumérico (número de documento) con su dígito: se prueba tal cual y con letras leídas como cifras. */
  function numero(campo, digito) {
    const limpio = campo.replace(/</g, '');
    const fin = limpio.slice(-1);
    const variantes = [
      limpio,
      limpio.charAt(0) + comoCifras(limpio.slice(1, -1)) + fin,
      comoCifras(limpio.slice(0, -1)) + fin,
    ];
    const acertada = variantes.find((variante) => comprobar(variante.padEnd(campo.length, RELLENO), digito));
    return { valor: acertada ?? limpio, control: acertada !== undefined };
  }

  /** Un NIE con la X, Y o Z leída como cifra (misma letra de control: la X vale 0, la Y 1 y la Z 2). */
  function nieConLetraInicial(documento, nacionalidad) {
    if (nacionalidad === ESPANA || !NO_ESPANOLA_CON_CIFRA.test(documento)) return documento;
    const candidato = INICIALES_NIE[Number(documento[0])] + documento.slice(1);
    const { identificadores, constantes } = raiz.App;
    return identificadores.documento(candidato).estado === constantes.ESTADO.VALIDO ? candidato : documento;
  }

  // lectura-campos se carga después de este módulo: se le pide en el momento de usarlo
  const documentoValido = (texto) => raiz.App.lecturaCampos.documento(texto);

  /** El primer DNI/NIE con su letra de control correcta entre los trozos de nueve caracteres de un texto. */
  function documentoEn(texto) {
    for (let desde = 0; desde + LARGO_DOCUMENTO <= texto.length; desde++) {
      const valido = documentoValido(texto.slice(desde, desde + LARGO_DOCUMENTO));
      if (valido) return valido;
    }
    return '';
  }

  /**
   * El DNI/NIE que lleva la zona: el del campo opcional (en una tarjeta basta que su letra de control cuadre; en
   * un pasaporte, el número personal, con su propio dígito) o, en una tarjeta, el número del documento.
   */
  function documentoDe(zona) {
    const delOpcional = documentoEn(zona.personal?.valor ?? '');
    let hallado = { valor: '', comprobado: false };
    if (delOpcional) {
      hallado = { valor: delOpcional, comprobado: zona.formato === 'TD1' || zona.personal.control };
    } else if (zona.formato === 'TD1') {
      hallado = { valor: documentoValido(zona.numero.valor), comprobado: zona.numero.control };
    }
    return { ...hallado, valor: nieConLetraInicial(hallado.valor, zona.nacionalidad) };
  }

  /** Datos comunes a TD1 y TD3, a partir de los trozos ya separados de las líneas. */
  function datos(trozos, hoy) {
    const personal = (trozos.personal ?? '').replace(RELLENO_MAL_LEIDO, (relleno) =>
      RELLENO.repeat(relleno.length),
    );
    const opcional = sinRellenos(personal).replace(/\s/g, '');
    const pais = paises.reparar(trozos.nacionalidad.replace(/</g, ''));
    const zona = {
      formato: trozos.formato,
      nacionalidad: pais.codigo,
      paisReparado: pais.reparado || !pais.conocido,
      sexo: /^[FM]$/.test(trozos.sexo) ? trozos.sexo : '',
      ...nombres(trozos.nombres),
      numero: numero(trozos.numero, trozos.controlNumero),
      nacimiento: fecha(trozos.nacimiento, trozos.controlNacimiento, true, hoy),
      caducidad: fecha(trozos.caducidad, trozos.controlCaducidad, false, hoy),
      personal: opcional ? { valor: opcional, control: comprobar(personal, trozos.controlPersonal) } : null,
      controlGlobal: trozos.controlGlobal,
      reparada: false,
    };
    return { ...zona, documento: documentoDe(zona) };
  }

  /** Los datos de las líneas de una MRZ, según la disposición de su formato. */
  function leerFormato(formato, lineas, hoy) {
    const dato = (nombre) => (nombre in DISPOSICION[formato] ? datoDe(lineas, formato, nombre) : RELLENO);
    const cubierto = DISPOSICION[formato].cubierto.map((parte) => trozo(lineas, parte)).join('');
    return datos(
      {
        formato,
        numero: dato('numero'),
        controlNumero: dato('controlNumero'),
        personal: dato('personal'),
        controlPersonal: dato('controlPersonal'),
        nacimiento: dato('nacimiento'),
        controlNacimiento: dato('controlNacimiento'),
        sexo: dato('sexo'),
        caducidad: dato('caducidad'),
        controlCaducidad: dato('controlCaducidad'),
        nacionalidad: dato('nacionalidad'),
        nombres: dato('nombres'),
        controlGlobal: comprobar(cubierto, dato('controlGlobal')),
      },
      hoy,
    );
  }

  raiz.App.mrzDatos = { control, comprobar, cuadra, ajustarLinea, leerFormato };
})(typeof window !== 'undefined' ? window : globalThis);
