'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');

const { App } = cargarApp();
const { especificacion, observaciones, armado, datos, campos } = App;
const HOY = fecha('16/03/2026');

const claves = (especificada) => especificada.map((e) => e.clave);
const requeridas = (especificada) => claves(especificada.filter((e) => e.requerido));

test('cada motivo de la lista tiene su tabla de campos (M-08) y viceversa', () => {
  const motivos = plano(datos.motivos.map((m) => m.nombre).sort());
  assert.deepEqual(plano(Object.keys(especificacion.MOVIMIENTOS).sort()), motivos);
});

test('el certificado de delitos solo se pregunta en alta, alta y baja y cambio de centro', () => {
  const preguntan = datos.motivos.filter((m) =>
    claves(especificacion.movimiento(m.nombre)).includes('certificado'),
  );
  assert.deepEqual(plano(preguntan.map((m) => m.nombre).sort()), [
    'Alta sin fin',
    'Alta y baja',
    'Cambio de centro',
  ]);
});

test('cada motivo muestra solo los campos que necesita', () => {
  const finiquito = claves(especificacion.movimiento('Finiquito'));
  assert.ok(!finiquito.includes('iban') && !finiquito.includes('nuss') && !finiquito.includes('jornada'));
  assert.ok(requeridas(especificacion.movimiento('Cambio de jornada')).includes('jornada'));
  assert.ok(requeridas(especificacion.movimiento('Prórroga')).includes('fin'));
  assert.ok(requeridas(especificacion.movimiento('Alta y baja')).includes('fin'));
  assert.ok(!claves(especificacion.movimiento('Alta sin fin')).includes('fin'));
  assert.deepEqual(plano(claves(especificacion.movimiento(''))), ['motivo', 'apellidos', 'nombre', 'dni']);
});

test('todos los campos de las especificaciones existen en App.campos', () => {
  const todas = [
    ...especificacion.alta(''),
    ...especificacion.alta('Alta y baja'),
    ...especificacion.finiquito(),
    ...Object.keys(especificacion.MOVIMIENTOS).flatMap((motivo) => especificacion.movimiento(motivo)),
  ];
  for (const { clave } of todas) assert.ok(campos.CAMPOS[clave], clave);
});

test('el alta pide la fecha de fin solo en «Alta y baja»', () => {
  assert.ok(requeridas(especificacion.alta('Alta y baja')).includes('fin'));
  assert.ok(!claves(especificacion.alta('Alta sin fin')).includes('fin'));
  assert.ok(!requeridas(especificacion.alta('')).includes('fin'));
});

test('el certificado va delante de las observaciones y no se duplica (M-08)', () => {
  const { conCertificado } = observaciones;
  assert.equal(
    conCertificado('Sí', 'Refuerzo de primavera'),
    'CERT. DELITOS SEXUALES: Sí · Refuerzo de primavera',
  );
  assert.equal(conCertificado('No', ''), 'CERT. DELITOS SEXUALES: No');
  assert.equal(conCertificado('', 'Solo observaciones'), 'Solo observaciones');
  const una = conCertificado('Sí', 'Traslado');
  assert.equal(conCertificado('Sí', una), una);
  assert.equal(conCertificado('No', una), 'CERT. DELITOS SEXUALES: No · Traslado');
});

test('observaciones de un finiquito en la ronda', () => {
  const texto = observaciones.deFiniquito({ motivoBaja: 'Fin de contrato', vacaciones: '6' });
  assert.equal(texto, 'Fin de contrato · Vacaciones pendientes: 6 días');
  assert.equal(observaciones.deFiniquito({ vacaciones: '1' }), 'Vacaciones pendientes: 1 día');
});

const PERSONA = {
  motivo: 'Alta y baja',
  apellidos: ' apellidos  demo 01 ',
  nombre: 'Persona 01',
  dni: '0000 1234-s',
  caducidad: '01/01/9999',
  nacimiento: '12/04/1994',
  nuss: '28/00000123/20',
  iban: 'es88 9999 0001 4612 3456 7890',
  centro: 'centro demo 1',
  puesto: 'Cocinero/a',
  tipoContrato: 'Indefinido',
  jornada: '37,5',
  inicio: '5/3/2026',
  fin: '28/02/2026',
  certificado: 'sí',
  observaciones: 'Refuerzo',
};

test('la fila de la ronda lleva fechas como fecha, números como número y vacío como null (M-10)', () => {
  const { fila, avisos } = armado.filaDeRonda(PERSONA, HOY);
  assert.equal(fila.dni, '00001234S');
  assert.equal(fila.iban, 'ES88 9999 0001 4612 3456 7890');
  assert.equal(fila.nuss, '28 00000123 20');
  assert.equal(fila.apellidos, 'apellidos demo 01');
  assert.equal(fila.centro, 'Centro Demo 1');
  assert.equal(fila.jornada, 37.5);
  assert.ok(fila.inicio instanceof Date && fila.inicio.toISOString() === '2026-03-05T00:00:00.000Z');
  assert.ok(fila.caducidad instanceof Date);
  assert.equal(fila.observaciones, 'CERT. DELITOS SEXUALES: Sí · Refuerzo');
  assert.deepEqual(plano(avisos.map((a) => a.clave)), ['fin']); // el fin es anterior al inicio
});

test('los datos que no se pueden leer quedan vacíos y se avisa; nunca texto vacío', () => {
  const { fila, avisos } = armado.filaDeRonda(
    { motivo: 'Cambio de jornada', jornada: 'mucha', inicio: '2026-03-05' },
    HOY,
  );
  assert.equal(fila.jornada, null);
  assert.equal(fila.inicio, null);
  assert.equal(fila.dni, null);
  assert.equal(fila.observaciones, null);
  assert.ok(avisos.length >= 4);
  assert.ok(Object.values(fila).every((valor) => valor !== ''));
});

test('el finiquito en la ronda une motivo de baja, vacaciones y observaciones', () => {
  const { fila } = armado.filaDeRonda(
    {
      motivo: 'Finiquito',
      apellidos: 'A',
      nombre: 'B',
      dni: '00001234S',
      centro: 'Centro Demo 2',
      fin: '31/03/2026',
      motivoBaja: 'Fin de contrato',
      vacaciones: '6',
    },
    HOY,
  );
  assert.equal(fila.observaciones, 'Fin de contrato · Vacaciones pendientes: 6 días');
});

test('el código postal del alta se escribe como número (M-10) y uno imposible queda vacío', () => {
  const base = { motivo: 'Alta sin fin', provincia: 'Álava' };
  assert.equal(armado.alta({ ...base, cp: '01001' }, HOY).datos.cp, 1001);
  const mal = armado.alta({ ...base, cp: '1001' }, HOY);
  assert.equal(mal.datos.cp, null);
  assert.ok(mal.avisos.some((a) => a.clave === 'cp'));
});

test('el semáforo de aviso distingue ámbar y rojo', () => {
  const { avisos } = armado.alta({ motivo: 'Alta sin fin', dni: '00001234Q', caducidad: '15/03/2026' }, HOY);
  const porClave = Object.fromEntries(avisos.map((a) => [a.clave, a.semaforo]));
  assert.equal(porClave.dni, 'ambar');
  assert.equal(porClave.caducidad, 'rojo'); // caducado
  assert.equal(porClave.apellidos, 'rojo'); // obligatorio vacío
  assert.equal(porClave.telefono, undefined); // opcional vacío: sin aviso
});

test('nombre de archivo sin acentos ni espacios', () => {
  assert.equal(
    armado.nombreArchivo('Alta', 'Valderriel  Ostrama-Ñú', fecha('23/03/2026')),
    'Alta_VALDERRIEL_OSTRAMA_NU_2026-03-23.xlsx',
  );
  assert.equal(armado.nombreArchivo('Alta', '', fecha('23/03/2026')), 'Alta_SIN_APELLIDOS_2026-03-23.xlsx');
});

test('finiquito: tipo de línea, totales y avisos', () => {
  const { finiquito } = App;
  const lineas = [
    { concepto: 'Salario pendiente', cantidad: '10', importe: '3000,00' },
    { concepto: 'Preaviso no cumplido', cantidad: '', importe: '800,00' },
    { concepto: 'Indemnización', cantidad: '', importe: '' },
    { concepto: '', cantidad: '', importe: '' },
  ];
  assert.deepEqual(plano(finiquito.totales(lineas)), {
    devengos: 3000,
    descuentos: 800,
    liquido: 2200,
  });
  assert.deepEqual(plano(finiquito.avisos(lineas)), ['Línea 3: revisa el importe.']);
  assert.equal(finiquito.tipoDeConcepto('Preaviso no cumplido'), 'Descuento');
  assert.equal(finiquito.lineasCompletas(lineas).length, 2);
});
