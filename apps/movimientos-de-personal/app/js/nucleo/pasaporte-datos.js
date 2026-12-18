/**
 * App.pasaporteDatos — los valores que lleva impresos la página de datos de un pasaporte, cada uno bajo su rótulo
 * (ver App.pasaporteRotulos): nombres, sexo, país (por su código o por su nombre), número y fechas, también con el
 * mes escrito («26 ENE/JAN 1994»). Cada valor se lee solo si tiene la forma que toca; lo que no se entiende no se
 * adivina. Las fechas se comprueban entre sí. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { rotuloValor, paises, paisesNombres, pasaporteRotulos } = raiz.App;
  const { plano, valorDebajo } = rotuloValor;
  const { TIPO, rotulo, esRotulo, esPasaporte } = pasaporteRotulos;
  const { clave } = raiz.Kit.texto;

  const NOMBRE = /^[A-Z][A-Z '-]*$/;
  const MIN_LARGO_NOMBRE = 2;
  const MAX_LARGO_NOMBRE = 60;
  const NUMERO = /^[A-Z0-9]{6,9}$/;
  const FECHA_CON_MES = /^\s*(\d{1,2})\s*([A-Z]{3})[A-Z]?\.?\s*(?:\/\s*[A-Z]{3,4}\.?)?\s*(\d{4})\s*$/;
  const ANIO_MINIMO = 1900;
  const ANIO_MAXIMO = 2100;
  const PRIMER_ANIO_DE_VENCIMIENTO = 1990;
  const ANIOS_DE_VALIDEZ_MAXIMOS = 12;
  // meses abreviados en español, inglés y francés → número de mes
  const MESES = new Map(
    Object.entries({
      ENE: 1,
      JAN: 1,
      FEB: 2,
      FEV: 2,
      MAR: 3,
      ABR: 4,
      APR: 4,
      AVR: 4,
      MAY: 5,
      MAI: 5,
      JUN: 6,
      JUI: 6,
      JUL: 7,
      AGO: 8,
      AUG: 8,
      AOU: 8,
      SEP: 9,
      SET: 9,
      OCT: 10,
      NOV: 11,
      DIC: 12,
      DEC: 12,
    }),
  );

  function leerNombre(texto) {
    const limpio = mayusculas(texto).replace(/\s+/g, ' ').trim();
    const letras = (limpio.match(/[A-Z]/g) ?? []).length;
    const largo = limpio.length >= MIN_LARGO_NOMBRE && limpio.length <= MAX_LARGO_NOMBRE;
    return largo && NOMBRE.test(limpio) && letras >= MIN_LARGO_NOMBRE && !esRotulo(limpio) ? limpio : null;
  }

  const leerSexo = (texto) => (['M', 'F'].includes(plano(texto)) ? plano(texto) : null); // la «X» no la da ni la banda

  /** Un código de tres letras conocido y tal cual (sin repararlo), o ''. */
  function codigoSuelto(texto) {
    const llano = plano(texto);
    const pais = llano.length === 3 ? paises.reparar(llano) : null;
    return pais?.conocido && !pais.reparado ? pais.codigo : '';
  }

  const leerPais = (texto) => codigoSuelto(texto) || paisesNombres.codigo(texto) || null;
  const leerCodigo = (texto) => codigoSuelto(texto) || null;

  function leerNumero(texto) {
    const llano = plano(texto);
    return NUMERO.test(llano) && /\d/.test(llano) && !esRotulo(texto) ? llano : null;
  }

  /** «26011994», «26 01 1994» o «26 ENE/JAN 1994». Con el año de dos cifras no se sabe el siglo: no se toma. */
  function leerFecha(texto) {
    const numerica = rotuloValor.fecha(texto);
    if (numerica) return numerica;
    const partes = FECHA_CON_MES.exec(mayusculas(texto));
    const mes = partes && MESES.get(partes[2]);
    if (!mes) return null;
    const [dia, anio] = [Number(partes[1]), Number(partes[3])];
    const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    const posible = anio >= ANIO_MINIMO && anio <= ANIO_MAXIMO && dia >= 1 && dia <= diasDelMes;
    return posible
      ? [dia, mes, anio].map((n, i) => String(n).padStart(i === 2 ? 4 : 2, '0')).join('/')
      : null;
  }

  const comoFecha = (texto) => {
    const [dia, mes, anio] = String(texto ?? '')
      .split('/')
      .map(Number);
    return texto ? new Date(Date.UTC(anio, mes - 1, dia)) : null;
  };

  /** Quita lo que no cuadra entre las fechas: nacer antes que expedirse, y expedirse antes que vencer. */
  function coherentes({ nacimiento, vencimiento, expedicion }, hoy) {
    const nacio = comoFecha(nacimiento);
    const vence = comoFecha(vencimiento);
    const expide = comoFecha(expedicion);
    const nacimientoBueno =
      nacio && (nacio > hoy || nacio.getUTCFullYear() < ANIO_MINIMO) ? null : nacimiento;
    let bueno = vencimiento;
    const sinSentido =
      vence && (vence.getUTCFullYear() < PRIMER_ANIO_DE_VENCIMIENTO || (nacio && vence <= nacio));
    if (sinSentido) bueno = null;
    if (bueno && expide) {
      const limite = new Date(expide);
      limite.setUTCFullYear(limite.getUTCFullYear() + ANIOS_DE_VALIDEZ_MAXIMOS);
      if (vence <= expide || vence > limite) bueno = null;
    }
    return { nacimiento: nacimientoBueno, vencimiento: bueno };
  }

  const mayusculas = (texto) => clave(texto).toUpperCase();
  const es = (tipo) => (caja) => rotulo(caja.texto).tipo === tipo;
  const esAlgunRotulo = (caja) => esRotulo(caja.texto);

  const igualPlano = (a, b) => plano(a) === plano(b);

  /**
   * Lo que lleva impreso la página: { apellidos, nombres, nacimiento, sexo, nacionalidad, vencimiento, numero,
   * codigo } (los que no se leen, null), o null si no es un pasaporte o no se leyó nada. Las fechas, «dd/mm/aaaa».
   */
  function leer(cajas, hoy) {
    if (!esPasaporte(cajas)) return null;
    const valor = (tipo, lee, igual) => valorDebajo(cajas, es(tipo), lee, esAlgunRotulo, igual);
    const codigo = valor(TIPO.CODIGO, leerCodigo);
    // la nacionalidad es lo que dice su rótulo; el «Código» es el del país que emite: solo si no hay rótulo de nacionalidad
    const nacionalidad = cajas.some(es(TIPO.NACIONALIDAD)) ? valor(TIPO.NACIONALIDAD, leerPais) : codigo;
    const fechas = coherentes(
      {
        nacimiento: valor(TIPO.NACIMIENTO, leerFecha),
        vencimiento: valor(TIPO.VENCIMIENTO, leerFecha),
        expedicion: valor(TIPO.EXPEDICION, leerFecha),
      },
      hoy,
    );
    const lectura = {
      apellidos: valor(TIPO.APELLIDOS, leerNombre, igualPlano),
      nombres: valor(TIPO.NOMBRES, leerNombre, igualPlano),
      sexo: valor(TIPO.SEXO, leerSexo),
      numero: valor(TIPO.NUMERO, leerNumero),
      nacionalidad,
      codigo,
      ...fechas,
    };
    return Object.values(lectura).some(Boolean) ? lectura : null;
  }

  raiz.App.pasaporteDatos = { leer };
})(typeof window !== 'undefined' ? window : globalThis);
