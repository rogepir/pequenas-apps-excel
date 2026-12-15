'use strict';

/**
 * Una prueba con nombre por cada regla de la ficha de lectura de documentos (O-01 … O-07), sobre el núcleo
 * (sin navegador y sin motor): textos de OCR de ejemplo, con sus errores típicos (O↔0, I↔1, S↔5, espacios,
 * ceros de más, ruido), y los dígitos de control de la MRZ. La última comprueba que ninguna regla se queda sin
 * prueba. La lectura real, con el motor, se prueba en pantalla-documentos.prueba.js.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cargar } = require('../../../comun/pruebas/cargar');
const { cargarApp, fecha, plano, leerRespuestas, DOCUMENTOS } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const { App } = cargarApp();
const { textoOcr, lecturaCampos, mrz, clasificador, lecturaPaginas, lecturaCombinada, orientacion } = App;
const { inclinacion, nacionalidades } = App;
const { TIPO } = clasificador;
const HOY = fecha('16/03/2026');
const REGLAS = Array.from({ length: 7 }, (_, i) => `O-0${i + 1}`);

const leerPagina = (texto) => plano(lecturaPaginas.leer(texto, HOY));
const paginasDe = (caso) => Object.values(EJEMPLOS[caso]).map((texto) => lecturaPaginas.leer(texto, HOY));
const combinarCaso = (caso) => plano(lecturaCombinada.combinar(paginasDe(caso), HOY));
const avisos = (resultado, nivel) => resultado.avisos.filter((aviso) => aviso.nivel === nivel);

// --- O-01 no inventar ---------------------------------------------------------------------------

test('O-01 DNI y NIE: se corrigen O↔0, I↔1, S↔5 y una cifra en el sitio de la letra, y una letra mala se rechaza', () => {
  const { documento } = lecturaCampos;
  assert.equal(documento('00002951F'), '00002951F');
  assert.equal(documento('OOOO2951F'), '00002951F');
  assert.equal(documento('0000295IF'), '00002951F');
  assert.equal(documento('0000 2951 F'), '00002951F');
  assert.equal(documento('Y00062345'), 'Y0006234S', 'el 5 final es la S');
  assert.equal(documento('X0002681J'), 'X0002681J');
  assert.equal(documento('00002951G'), '', 'la letra no corresponde al número: no se inventa');
  assert.equal(documento('1234'), '');
});

test('O-01 fechas: solo se aceptan las que existen, aunque el OCR cambie cifras y separadores', () => {
  const { fecha: leer } = lecturaCampos;
  assert.equal(leer('14 03 1991'), '14/03/1991');
  assert.equal(leer('14/O3/1991'), '14/03/1991');
  assert.equal(leer('l4-03-l99l'), '14/03/1991');
  assert.equal(leer('14031991'), '14/03/1991');
  assert.equal(leer('31 04 2020'), '', '31 de abril no existe');
  assert.equal(leer('sin fecha'), '');
});

test('O-01 un DNI con la letra mal no se rellena: queda vacío y se avisa con lo que se leyó', () => {
  const texto = EJEMPLOS['caso-1-limpio']['identidad-anverso'].replace('00002951F', '00002951G');
  const pagina = leerPagina(texto);
  assert.equal(pagina.visual.dni, undefined);
  assert.equal(pagina.descartados.dni, '00002951G');
  const resultado = plano(lecturaCombinada.combinar([lecturaPaginas.leer(texto, HOY)], HOY));
  assert.equal(resultado.valores.dni, undefined);
  assert.match(
    avisos(resultado, 'ambar')
      .map((a) => a.texto)
      .join('|'),
    /DNI.*00002951G.*no pasa su comprobación/,
  );
});

test('O-01 IBAN: solo se lee en la página del banco, con letras por cifras y mod 97; si no cuadra, vacío y aviso', () => {
  const banco = EJEMPLOS['caso-1-limpio'].banco;
  assert.equal(leerPagina(banco).visual.iban, 'ES43 9999 0001 4199 8698 7973');
  const estropeado = banco.replace('ES43 9999 0001 4199 8698 7973', 'E543 9999 OOO1 4I99 8698 7973');
  assert.equal(leerPagina(estropeado).visual.iban, 'ES43 9999 0001 4199 8698 7973', 'S→5, O→0, I→1');
  const malo = leerPagina(banco.replace('7973', '7974'));
  assert.equal(malo.visual.iban, undefined, 'con el mod 97 mal no se rellena');
  assert.ok(malo.descartados.iban);
  const sinBanco = leerPagina(
    EJEMPLOS['caso-1-limpio']['identidad-anverso'] + '\nES43 9999 0001 4199 8698 7973',
  );
  assert.equal(sinBanco.visual.iban, undefined, 'un IBAN fuera de la página del banco no cuenta');
});

test('O-01 NUSS: pide su palabra ancla cerca y su dígito de control; sin ellos, vacío', () => {
  const social = EJEMPLOS['caso-1-limpio']['seguridad-social'];
  assert.equal(leerPagina(social).visual.nuss, '15 00005706 56');
  assert.equal(leerPagina(social.replace('00005706 56', 'OOOO57O6 56')).visual.nuss, '15 00005706 56');
  const malo = leerPagina(social.replace('00005706 56', '00005706 57'));
  assert.equal(malo.visual.nuss, undefined, 'con el control mal no se rellena');
  assert.equal(malo.descartados.nuss, '150000570657');
  const sinAncla = social
    .replace('Número de afiliación (NUSS):', 'Referencia:')
    .replace(/afiliación/g, 'alta');
  assert.equal(
    leerPagina(sinAncla).visual.nuss,
    undefined,
    'sin palabra ancla un número de 12 cifras no vale',
  );
  const torcido = combinarCaso('caso-2-torcido');
  assert.equal(torcido.valores.nuss, '53 00002250 70');
});

test('O-01 lo que no se lee no se inventa: sin MRZ ni etiqueta no sale ni el sexo ni el nombre', () => {
  const resultado = plano(
    lecturaCombinada.combinar([lecturaPaginas.leer('texto cualquiera sin nada', HOY)], HOY),
  );
  assert.deepEqual(resultado.valores, {});
  assert.deepEqual(resultado.avisos, []);
});

test('O-01 un texto de OCR vacío, en blanco o ilegible no da ningún dato ni rompe nada', () => {
  const vacios = [
    '',
    '   \n \n\t',
    null,
    undefined,
    '\f',
    '|||| ---- ____',
    '<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<',
  ];
  for (const texto of vacios) {
    const pagina = leerPagina(texto);
    assert.equal(pagina.tipo, TIPO.OTRO, JSON.stringify(texto));
    assert.deepEqual(pagina.visual, {});
    assert.equal(pagina.mrz, null);
    assert.deepEqual(plano(lecturaCombinada.combinar([lecturaPaginas.leer(texto, HOY)], HOY)), {
      valores: {},
      notas: {},
      avisos: [],
      mezcla: false,
      origenes: {},
      extras: {},
      faltantes: [],
    });
  }
  // Una página vacía junto a una buena no cambia lo leído de la buena.
  const buena = paginasDe('caso-1-limpio');
  const sola = plano(lecturaCombinada.combinar(buena, HOY));
  const conVacia = plano(lecturaCombinada.combinar([lecturaPaginas.leer('', HOY), ...buena], HOY));
  // El número de archivo de cada origen cuenta también la página vacía: es su sitio en la lista.
  const sinOrigen = (resultado) => ({ ...resultado, origenes: null });
  assert.deepEqual(sinOrigen(conVacia), sinOrigen(sola));
});

test('O-01 un IBAN que aparece fuera de la página del banco no se usa nunca', () => {
  const iban = '\nES43 9999 0001 4199 8698 7973';
  for (const pagina of ['identidad-anverso', 'identidad-reverso', 'seguridad-social']) {
    const leida = leerPagina(EJEMPLOS['caso-1-limpio'][pagina] + iban);
    assert.equal(leida.visual.iban, undefined, `en «${pagina}»`);
    assert.equal(leida.descartados.iban, undefined, `en «${pagina}» ni siquiera se avisa`);
  }
  // Sin la página del banco, el IBAN no llega al formulario aunque otra página lo traiga.
  const sinBanco = Object.values(EJEMPLOS['caso-1-limpio'])
    .filter((texto) => !texto.includes('IBAN'))
    .map((texto) => lecturaPaginas.leer(texto + iban, HOY));
  const resultado = plano(lecturaCombinada.combinar(sinBanco, HOY));
  assert.equal(resultado.valores.iban, undefined);
  assert.equal(resultado.valores.dni, '00002951F', 'lo demás se lee con normalidad');
  assert.doesNotMatch(
    resultado.avisos.map((aviso) => aviso.texto).join('|'),
    /IBAN/,
    'no se echa en falta lo que no se esperaba',
  );
});

test('O-01 papeles de personas distintas en la misma tanda no se mezclan: no se rellena nada y se avisa', () => {
  const primera = lecturaPaginas.leer(EJEMPLOS['caso-1-limpio']['identidad-anverso'], HOY);
  const segunda = lecturaPaginas.leer(EJEMPLOS['caso-2-torcido']['identidad-anverso'], HOY);
  const otras = Object.values(EJEMPLOS['caso-1-limpio']).map((texto) => lecturaPaginas.leer(texto, HOY));
  const mezcla = plano(lecturaCombinada.combinar([...otras, segunda], HOY));
  assert.equal(mezcla.mezcla, true);
  assert.deepEqual(mezcla.valores, {}, 'ni el nombre, ni el IBAN, ni el NUSS de nadie');
  assert.deepEqual(mezcla.notas, {});
  assert.equal(mezcla.avisos.length, 1);
  assert.equal(mezcla.avisos[0].nivel, 'rojo');
  assert.match(mezcla.avisos[0].texto, /personas distintas.*«00002951F».*«[0-9A-Z]{9}»/);
  // También si el segundo documento es un pasaporte, o su número solo se lee de la MRZ.
  const pasaporte = lecturaPaginas.leer(EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte, HOY);
  assert.equal(lecturaCombinada.combinar([primera, pasaporte], HOY).mezcla, true);
  const reversoAjeno = lecturaPaginas.leer(EJEMPLOS['caso-3-reves']['identidad-reverso'], HOY);
  assert.equal(lecturaCombinada.combinar([primera, reversoAjeno], HOY).mezcla, true);
  // Las dos caras de un mismo documento (texto y MRZ) y los papeles de una sola persona sí se juntan.
  const delReves = ['identidad-anverso', 'identidad-reverso'].map((pagina) =>
    lecturaPaginas.leer(EJEMPLOS['caso-3-reves'][pagina], HOY),
  );
  assert.equal(lecturaCombinada.combinar(delReves, HOY).mezcla, false);
  assert.equal(lecturaCombinada.combinar([primera, ...otras], HOY).mezcla, false);
  // Un documento sin número legible no se toma por otra persona.
  const ilegible = lecturaPaginas.leer(
    EJEMPLOS['caso-1-limpio']['identidad-anverso'].replace('00002951F', ''),
    HOY,
  );
  assert.equal(lecturaCombinada.combinar([primera, ilegible], HOY).mezcla, false);
});

// --- O-02 orientación ---------------------------------------------------------------------------

test('O-02 orientación: se prueba 0°, 180°, 90° y 270° y gana la lectura con más indicios y confianza', () => {
  assert.deepEqual(plano(orientacion.ANGULOS), [0, 180, 90, 270]);
  const derecho = EJEMPLOS['caso-3-reves']['identidad-anverso'];
  const basura = '>>>>OANNWSO>>VNH3AY1L\nvEe97\nepusjen\nouejjodwez';
  const lecturas = [
    { angulo: 0, texto: basura, confianza: 45 },
    { angulo: 180, texto: derecho, confianza: 94 },
    { angulo: 90, texto: basura, confianza: 60 },
  ];
  assert.equal(orientacion.elegir(lecturas).angulo, 180);
  assert.equal(orientacion.esSuficiente(lecturas[0]), false, 'la basura obliga a probar otro giro');
  assert.equal(
    orientacion.esSuficiente(lecturas[1]),
    true,
    'un documento reconocible ya no necesita más giros',
  );
  // Con indicios iguales manda la confianza.
  const igual = [
    { angulo: 0, texto: derecho, confianza: 70 },
    { angulo: 180, texto: derecho, confianza: 90 },
  ];
  assert.equal(orientacion.elegir(igual).angulo, 180);
});

test('O-02 inclinación: se mide cuántos grados está torcido el texto y se deja 0 si está derecho', () => {
  const ancho = 400;
  const alto = 300;
  const rayas = (grados) => {
    const gris = new Uint8Array(ancho * alto);
    const radianes = (grados * Math.PI) / 180;
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const v = -x * Math.sin(radianes) + y * Math.cos(radianes);
        gris[y * ancho + x] = ((v % 20) + 20) % 20 < 6 ? 30 : 225;
      }
    }
    return gris;
  };
  for (const grados of [0, 8, -6, 12, -12]) {
    const medida = inclinacion.estimar(rayas(grados), ancho, alto);
    assert.ok(Math.abs(medida - grados) <= 0.5, `torcida ${grados}° → medida ${medida}°`);
  }
  assert.equal(inclinacion.estimar(rayas(0.4), ancho, alto), 0, 'menos de un grado se considera derecho');
  assert.equal(inclinacion.estimar(new Uint8Array(ancho * alto).fill(200), ancho, alto), 0, 'sin texto, 0');
});

// --- O-03 MRZ -----------------------------------------------------------------------------------

test('O-03 MRZ: el dígito de control (pesos 7-3-1) da los del ejemplo oficial de la OACI', () => {
  assert.equal(mrz.control('L898902C3'), '6');
  assert.equal(mrz.control('740812'), '2');
  assert.equal(mrz.control('120415'), '9');
});

test('O-03 MRZ de pasaporte (TD3): lee todos los datos y cada control cuadra', () => {
  const leida = plano(mrz.leer(EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte, HOY));
  assert.equal(leida.formato, 'TD3');
  assert.equal(leida.apellidos, 'RUNDELAVO MARCIANO');
  assert.equal(leida.nombre, 'FERMINIO');
  assert.equal(leida.sexo, 'M');
  assert.equal(leida.nacionalidad, 'ITA');
  assert.deepEqual(leida.nacimiento, { fecha: '09/09/1984', control: true });
  assert.deepEqual(leida.caducidad, { fecha: '30/08/2025', control: true });
  assert.equal(leida.personal.valor, 'X0002681J');
  assert.equal(leida.personal.control, true);
  assert.equal(leida.controlGlobal, true);
});

test('O-03 MRZ de tarjeta (TD1): aguanta ceros de más y «<» mal leídos y sigue comprobando', () => {
  const leida = plano(mrz.leer(EJEMPLOS['caso-3-reves']['identidad-reverso'], HOY));
  assert.equal(leida.formato, 'TD1');
  assert.equal(leida.numero.valor, '00009233X');
  assert.equal(leida.numero.control, true, 'se quitó el cero repetido y el control cuadra');
  assert.equal(leida.apellidos, 'TORMENIL SAGUNTEZ');
  assert.deepEqual(leida.nacimiento, { fecha: '30/08/1979', control: true });
  assert.deepEqual(leida.caducidad, { fecha: '05/12/2030', control: true });
  assert.equal(leida.nacionalidad, 'ESP');
});

test('O-03 MRZ: si un dígito de control falla, ese dato queda en ámbar y la lectura de la MRZ no lo da por bueno', () => {
  const soloMrz = EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte.split('\n').slice(-2).join('\n');
  const mala = soloMrz.replace('8409090M', '8409080M'); // otra fecha de nacimiento con el mismo dígito
  const leida = plano(mrz.leer(mala, HOY));
  assert.equal(mrz.leer(soloMrz, HOY).nacimiento.control, true, 'la MRZ buena cuadra');
  assert.equal(leida.nacimiento.control, false);
  assert.equal(leida.caducidad.control, true, 'solo se señala lo que falla');
  // Sin texto del documento que lo contradiga, la fecha se usa pero con nota para revisarla.
  const resultado = plano(lecturaCombinada.combinar([lecturaPaginas.leer(mala, HOY)], HOY));
  assert.equal(resultado.valores.nacimiento, '08/09/1984');
  assert.match(resultado.notas.nacimiento, /dígito de control no cuadra/);
  assert.equal(resultado.valores.caducidad, '30/08/2025');
  assert.equal(resultado.notas.caducidad, undefined);
});

test('O-03 MRZ: cada dígito de control mal deja en ámbar solo su dato, en tarjeta (TD1) y en pasaporte (TD3)', () => {
  const pasaporte = EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte.split('\n').slice(-2).join('\n');
  const tarjeta = EJEMPLOS['caso-3-reves']['identidad-reverso'].split('\n').slice(-3).join('\n');
  // Número del documento: «YVP492873» con su control 3 → 4.
  const numeroMalo = plano(mrz.leer(pasaporte.replace('YVP4928733ITA', 'YVP4928734ITA'), HOY));
  assert.equal(numeroMalo.numero.control, false);
  assert.equal(numeroMalo.nacimiento.control, true, 'las fechas siguen cuadrando');
  assert.equal(numeroMalo.controlGlobal, false, 'el control global también lo nota');
  // Caducidad de la tarjeta: su control pasa de 1 a 6.
  const caducidadMala = plano(mrz.leer(tarjeta.replace('3012051ESP', '3012056ESP'), HOY));
  assert.equal(caducidadMala.caducidad.control, false);
  assert.equal(caducidadMala.nacimiento.control, true);
  assert.equal(caducidadMala.numero.control, true);
  // Control del número personal del pasaporte (el DNI/NIE del trabajador).
  const personalMalo = plano(mrz.leer(pasaporte.replace('X0002681J<<<<<14', 'X0002681J<<<<<24'), HOY));
  assert.equal(personalMalo.personal.control, false);
  assert.equal(personalMalo.personal.valor, 'X0002681J');
  // Un control ilegible (letra) también cuenta como mal, no se da por bueno.
  assert.equal(
    plano(mrz.leer(pasaporte.replace('YVP4928733ITA', 'YVP492873?ITA'), HOY)).numero.control,
    false,
  );
  // En el formulario: el DNI del texto se usa tal cual y la MRZ de número dudoso no lo contradice;
  // sin texto, el DNI de la MRZ se usa solo si la MRZ lo comprueba, y si no, queda en ámbar.
  const completo = EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte;
  const conTexto = plano(
    lecturaCombinada.combinar(
      [lecturaPaginas.leer(completo.replace('X0002681J<<<<<14', 'X0002681J<<<<<24'), HOY)],
      HOY,
    ),
  );
  assert.equal(conTexto.valores.dni, 'X0002681J');
  assert.equal(conTexto.notas.dni, undefined);
  const soloMrz = plano(
    lecturaCombinada.combinar(
      [lecturaPaginas.leer(pasaporte.replace('X0002681J<<<<<14', 'X0002681J<<<<<24'), HOY)],
      HOY,
    ),
  );
  assert.equal(soloMrz.valores.dni, 'X0002681J');
  assert.match(soloMrz.notas.dni, /dígito de control no cuadra/);
});

test('O-03 el texto del documento y la MRZ se contrastan: si discrepan gana lo comprobado o se avisa', () => {
  const caso = EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte;
  // Fecha de caducidad del texto distinta de la MRZ (cuyo control cuadra): se usa la de la MRZ y se dice.
  const distinta = caso.replace('30/08/2025', '31/08/2025');
  const resultado = plano(lecturaCombinada.combinar([lecturaPaginas.leer(distinta, HOY)], HOY));
  assert.equal(resultado.valores.caducidad, '30/08/2025');
  assert.match(resultado.notas.caducidad, /MRZ.*dígito de control/);
  // Apellido del texto distinto del de la MRZ: se deja el del texto con nota.
  const otroApellido = caso.replace('RUNDELAVO MARCIANO', 'RUNDELAVO MARCIANA');
  const dos = plano(lecturaCombinada.combinar([lecturaPaginas.leer(otroApellido, HOY)], HOY));
  assert.match(dos.notas.apellidos, /No coincide con la zona de lectura/);
});

// --- O-04 clasificador --------------------------------------------------------------------------

test('O-04 clasificador: reconoce cada tipo de página por sus palabras, también con errores de OCR', () => {
  const tipoDe = (texto) => clasificador.clasificar(texto).tipo;
  const limpio = EJEMPLOS['caso-1-limpio'];
  assert.equal(tipoDe(limpio['identidad-anverso']), TIPO.ANVERSO);
  assert.equal(tipoDe(limpio['identidad-reverso']), TIPO.REVERSO);
  assert.equal(tipoDe(EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte), TIPO.PASAPORTE);
  assert.equal(tipoDe(limpio.banco), TIPO.BANCO);
  assert.equal(tipoDe(limpio['seguridad-social']), TIPO.SEGURIDAD_SOCIAL);
  // Con letras cambiadas por el OCR.
  assert.equal(
    tipoDe(limpio['identidad-anverso'].replace('APELLIDOS', 'APELL1DOS').replace('NOMBRE', 'N0MBRE')),
    TIPO.ANVERSO,
  );
  assert.equal(tipoDe(limpio['seguridad-social'].replace('Seguridad', 'Segur1dad')), TIPO.SEGURIDAD_SOCIAL);
  // Fotos de papeles dados la vuelta, ruido o un texto cualquiera: «otro».
  assert.equal(tipoDe('>>>>OANNWSO>>VNH3AY1L\nvEe97\nepusjen'), TIPO.OTRO);
  assert.equal(tipoDe('Lista de la compra: pan, leche, huevos'), TIPO.OTRO);
  assert.equal(tipoDe(''), TIPO.OTRO);
});

test('O-04 el clasificador trabaja con las fotos difíciles de los casos de demo', () => {
  const esperado = {
    'caso-2-torcido': [TIPO.BANCO, TIPO.ANVERSO, TIPO.REVERSO, TIPO.SEGURIDAD_SOCIAL],
    'caso-3-reves': [TIPO.BANCO, TIPO.ANVERSO, TIPO.REVERSO, TIPO.SEGURIDAD_SOCIAL],
    'caso-4-oscuro-comprimido': [TIPO.BANCO, TIPO.PASAPORTE, TIPO.SEGURIDAD_SOCIAL],
  };
  for (const [caso, tipos] of Object.entries(esperado)) {
    assert.deepEqual(
      Object.values(EJEMPLOS[caso]).map((texto) => clasificador.clasificar(texto).tipo),
      tipos,
      caso,
    );
  }
});

// --- O-05 domicilio -----------------------------------------------------------------------------

test('O-05 el domicilio sale solo del reverso del documento de identidad y concuerda con su código postal', () => {
  const reverso = leerPagina(EJEMPLOS['caso-1-limpio']['identidad-reverso']);
  assert.equal(reverso.tipo, TIPO.REVERSO);
  assert.equal(reverso.visual.domicilio, 'Calle de la Prueba 12, piso tercero');
  assert.equal(reverso.visual.cp, '28912');
  assert.equal(reverso.visual.provincia, 'Madrid');
  // Un código postal de otra provincia no se acepta.
  const otro = leerPagina(EJEMPLOS['caso-1-limpio']['identidad-reverso'].replace('28912', '08912'));
  assert.equal(otro.visual.cp, undefined);
  assert.equal(otro.descartados.cp, '08912');
});

test('O-05 con pasaporte (sin reverso) el domicilio queda vacío y se avisa; con el reverso, se rellena', () => {
  const sinReverso = combinarCaso('caso-5-pasaporte-caducado');
  for (const dato of ['domicilio', 'cp', 'poblacion', 'provincia'])
    assert.equal(sinReverso.valores[dato], undefined);
  assert.match(avisos(sinReverso, 'info')[0].texto, /domicilio no se lee del pasaporte/);
  // El reverso de otra persona traería su MRZ y no se mezclaría; aquí va sin ella (como una foto cortada).
  const reversoSinMrz = EJEMPLOS['caso-1-limpio']['identidad-reverso'].split('\n').slice(0, -3).join('\n');
  const conReverso = plano(
    lecturaCombinada.combinar(
      [
        lecturaPaginas.leer(EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte, HOY),
        lecturaPaginas.leer(reversoSinMrz, HOY),
      ],
      HOY,
    ),
  );
  assert.equal(conReverso.valores.domicilio, 'Calle de la Prueba 12, piso tercero');
  assert.equal(avisos(conReverso, 'info').length, 0);
});

// --- O-06 caducado ------------------------------------------------------------------------------

test('O-06 un documento caducado da aviso rojo; uno que caduca pronto, ámbar; uno vigente, ninguno', () => {
  const caducado = combinarCaso('caso-5-pasaporte-caducado');
  assert.equal(avisos(caducado, 'rojo').length, 1);
  assert.match(avisos(caducado, 'rojo')[0].texto, /Documento caducado/);
  const anverso = EJEMPLOS['caso-1-limpio']['identidad-anverso'];
  const pronto = plano(
    lecturaCombinada.combinar([lecturaPaginas.leer(anverso.replace('22 07 2031', '10 04 2026'), HOY)], HOY),
  );
  assert.equal(avisos(pronto, 'rojo').length, 0);
  assert.match(avisos(pronto, 'ambar')[0].texto, /a punto de caducar/);
  const vigente = combinarCaso('caso-1-limpio');
  assert.deepEqual(vigente.avisos, []);
});

// --- O-07 el núcleo con textos de OCR de los casos de demo --------------------------------------

test('O-07 los textos de OCR de cada caso de demo dan los campos de RESPUESTAS.md y no rellenan lo demás', () => {
  const respuestas = leerRespuestas();
  assert.deepEqual(Object.keys(respuestas), Object.keys(EJEMPLOS));
  for (const [caso, { campos, vacios }] of Object.entries(respuestas)) {
    const { valores } = combinarCaso(caso);
    for (const [clave, esperado] of Object.entries(campos)) {
      assert.equal(valores[clave], esperado, `${caso}: «${clave}»`);
    }
    for (const clave of vacios)
      assert.equal(valores[clave], undefined, `${caso}: «${clave}» debe quedar vacío`);
  }
});

test('O-07 apoyos del texto de OCR: frases con errores, valores en la línea siguiente y nacionalidades', () => {
  const lineas = textoOcr.preparar('NÚMER0 PERSONAL a\n00009385R\nNACIONALIDAD:\n\nESP');
  assert.equal(textoOcr.valorDe(lineas, ['numero personal'], 2), '00009385R', 'una mota no es el valor');
  assert.equal(textoOcr.valorDe(lineas, ['nacionalidad']), 'ESP');
  assert.equal(textoOcr.contiene(lineas, ['fecha de nacimiento']), false);
  assert.equal(textoOcr.comoCifras('O1lSB'), '01158');
  assert.equal(textoOcr.comoLetras('5ELV0'), 'SELVO');
  assert.equal(nacionalidades.deCodigo('ARG'), 'Argentina');
  assert.equal(nacionalidades.deTexto('ESPAÑOLA'), 'Española');
  assert.equal(nacionalidades.deTexto('ZZZ'), '', 'un código que no está no se adivina');
});

test('O-07 los archivos de demo embebidos son los de demo/documentos/: imágenes sin más bloques que los suyos y el PDF tal cual', () => {
  const js = 'apps/movimientos-de-personal/app/js';
  const ventana = cargar([
    `${js}/datos-demo-casos.js`,
    'apps/movimientos-de-personal/app/lib/demo/datos-demo-documentos.js',
  ]);
  const documentos = ventana.App.documentosDemo;
  assert.deepEqual(
    documentos.map((demo) => demo.caso),
    ventana.App.casosDemo.map((demo) => demo.caso),
  );
  const tipos = new Set();
  for (const { caso, archivos } of documentos) {
    for (const { nombre, datos } of archivos) {
      const bytes = Buffer.from(datos.slice(datos.indexOf(',') + 1), 'base64');
      const original = path.join(DOCUMENTOS, caso, nombre);
      assert.ok(fs.existsSync(original), `${caso}/${nombre} existe en demo/documentos/`);
      tipos.add(datos.slice(0, datos.indexOf(';')));
      if (nombre.endsWith('.pdf')) {
        assert.equal(bytes.subarray(0, 4).toString(), '%PDF', `${caso}/${nombre}`);
        assert.deepEqual(bytes, fs.readFileSync(original), `${caso}/${nombre}: el PDF es el mismo`);
        continue;
      }
      assert.equal(bytes.subarray(1, 4).toString(), 'PNG', `${caso}/${nombre}`);
      const bloques = [];
      for (let i = 8; i < bytes.length; i += 12 + bytes.readUInt32BE(i))
        bloques.push(bytes.toString('latin1', i + 4, i + 8));
      assert.deepEqual(
        [...new Set(bloques)].sort(),
        ['IDAT', 'IEND', 'IHDR'],
        `${caso}/${nombre}: sin metadatos`,
      );
    }
  }
  assert.deepEqual([...tipos].sort(), ['data:application/pdf', 'data:image/png']);
  assert.ok(
    ventana.App.casosDemo.some((demo) => demo.caso === 'caso-8-certificado-ue-pdf'),
    'el caso 8 (con su PDF) está en el selector de demo',
  );
});

// --- Cobertura de las reglas --------------------------------------------------------------------

test('cada regla O-01 … O-07 de la ficha tiene su prueba con nombre', () => {
  const origen = fs.readFileSync(__filename, 'utf8');
  for (const regla of REGLAS) {
    assert.ok(new RegExp(`^test\\('${regla} `, 'm').test(origen), `falta una prueba «${regla} …»`);
  }
});
