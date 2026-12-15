/**
 * Constructores de zonas de lectura mecánica (MRZ) de ejemplo para las pruebas: calculan los dígitos de control
 * con App.mrz.control, de modo que cada prueba puede estropear justo lo que quiere probar. Todo inventado.
 */
'use strict';

function constructores(App) {
  const control = (texto) => String(App.mrz.control(texto));
  const rellenar = (texto, largo) => (texto + '<'.repeat(largo)).slice(0, largo);

  /** Tarjeta de identidad (TD1): tres líneas de 30. */
  function td1({
    documento = 'AAA000111',
    opcional = '00002951F',
    nacimiento = '910314',
    sexo = 'F',
    caducidad = '310722',
    nacionalidad = 'ESP',
    apellidos = 'VALDERRIEL<OSTRAMA',
    nombre = 'ELVIRANA',
  } = {}) {
    const numero = rellenar(documento, 9);
    const linea1 = `IDESP${numero}${control(numero)}${rellenar(opcional, 15)}`;
    const base2 = `${nacimiento}${control(nacimiento)}${sexo}${caducidad}${control(caducidad)}${nacionalidad}${rellenar('', 11)}`;
    const compuesto = linea1.slice(5) + base2.slice(0, 7) + base2.slice(8, 15) + base2.slice(18, 29);
    return [linea1, base2 + control(compuesto), rellenar(`${apellidos}<<${nombre}`, 30)];
  }

  /** Pasaporte (TD3): dos líneas de 44. */
  function td3({
    pais = 'ITA',
    apellidos = 'RUNDELAVO<MARCIANO',
    nombre = 'FERMINIO',
    numero = 'YVP492873',
    nacimiento = '840909',
    sexo = 'M',
    caducidad = '250830',
    personal = 'X0002681J',
  } = {}) {
    const doc = rellenar(numero, 9);
    const pers = rellenar(personal, 14);
    const linea1 = rellenar(`P<${pais}${apellidos}<<${nombre}`, 44);
    const base = `${doc}${control(doc)}${pais}${nacimiento}${control(nacimiento)}${sexo}${caducidad}${control(caducidad)}${pers}${control(pers)}`;
    const compuesto = base.slice(0, 10) + base.slice(13, 20) + base.slice(21, 43);
    return [linea1, base + control(compuesto)];
  }

  /** Visado (MRZ-A): dos líneas de 36. */
  function visado({
    pais = 'PER',
    apellidos = 'QUILLANTE',
    nombre = 'DORISELDA<ANA',
    numero = 'L898902C3',
    nacimiento = '740812',
    sexo = 'F',
    validez = '291204',
  } = {}) {
    const linea1 = rellenar(`V<${pais}${apellidos}<<${nombre}`, 36);
    const linea2 = `${numero}${control(numero)}${pais}${nacimiento}${control(nacimiento)}${sexo}${validez}${control(validez)}${rellenar('', 8)}`;
    return [linea1, linea2];
  }

  /** La letra del DNI/NIE de un número de 8 cifras (en un NIE, con la X, Y o Z ya cambiada por 0, 1 o 2). */
  const letraDni = (numero) =>
    App.identificadores.LETRAS_DNI[Number(numero) % App.identificadores.LETRAS_DNI.length];

  return { control, rellenar, td1, td3, visado, letraDni };
}

module.exports = { constructores };
