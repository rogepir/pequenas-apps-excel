'use strict';

/**
 * Pasa por las validaciones TODOS los casos de demo/CASOS_VALIDACION.md (generados por herramientas/casos.py).
 * El documento es la fuente de verdad: si se añade un caso allí, esta prueba lo ejecuta sin tocar nada.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cargarApp, fecha } = require('./ayuda');

const { App } = cargarApp();
const { validacion, direccion, campos } = App;
const CAMPOS = campos.CAMPOS;
const HOY = fecha('16/03/2026'); // fecha de referencia del documento de casos
const VACIO = '(vacío)';

function leerCasos() {
  const texto = fs.readFileSync(path.join(__dirname, '..', 'demo', 'CASOS_VALIDACION.md'), 'utf8');
  const secciones = {};
  let actual = null;
  for (const linea of texto.split('\n')) {
    if (linea.startsWith('## ')) {
      actual = linea.slice(3);
      secciones[actual] = [];
    } else if (actual && /^\| `/.test(linea)) {
      const [, entrada, esperado] = /^\| `(.*?)`\s*\| (.*?)\s*\|/.exec(linea);
      secciones[actual].push({ entrada: entrada === VACIO ? '' : entrada, esperado });
    }
  }
  return secciones;
}

const SECCIONES = leerCasos();
const seccion = (prefijo) => {
  const titulo = Object.keys(SECCIONES).find((nombre) => nombre.startsWith(prefijo));
  assert.ok(titulo, `falta la sección «${prefijo}» en CASOS_VALIDACION.md`);
  return SECCIONES[titulo];
};

function comprobarCasos(prefijo, evaluar) {
  test(`casos de «${prefijo}»`, () => {
    const casos = seccion(prefijo);
    assert.ok(casos.length > 0);
    for (const { entrada, esperado } of casos) {
      assert.equal(evaluar(entrada), esperado, `${prefijo}: «${entrada}»`);
    }
  });
}

const estadoDe = (definicion, contexto) => (entrada) =>
  validacion.evaluar(definicion, entrada, contexto).estado;

comprobarCasos('DNI y NIE', estadoDe(CAMPOS.dni));
comprobarCasos('IBAN', estadoDe(CAMPOS.iban));
comprobarCasos('Número de la Seguridad Social', estadoDe(CAMPOS.nuss));
comprobarCasos('Caducidad del documento', estadoDe(CAMPOS.caducidad, { hoy: HOY }));
comprobarCasos('Formato de fecha', estadoDe(CAMPOS.inicio));

comprobarCasos('Código postal y provincia', (entrada) => {
  const [cp, provincia] = entrada.split(' · ');
  return direccion.codigoPostal(cp === VACIO ? '' : cp, provincia).estado;
});

comprobarCasos('Fin igual o posterior', (entrada) => {
  const [, inicio, fin] = /inicio (\S+) · fin (\S+)/.exec(entrada);
  const contexto = { inicio: fecha(inicio) };
  return validacion.evaluar(CAMPOS.fin, fin === 'vacío' ? '' : fin, contexto).estado === 'a revisar'
    ? 'a revisar'
    : 'válido';
});

comprobarCasos('Edad mínima', (entrada) => {
  const [, nacimiento, inicio] = /nacimiento (\S+) · inicio (\S+)/.exec(entrada);
  return validacion.evaluar(CAMPOS.nacimiento, nacimiento, { inicio: fecha(inicio) }).estado;
});

test('los valores se devuelven normalizados', () => {
  assert.equal(validacion.evaluar(CAMPOS.dni, '0000 1234-s').valor, '00001234S');
  assert.equal(
    validacion.evaluar(CAMPOS.iban, 'es88 9999 0001 4612 3456 7890').valor,
    'ES88 9999 0001 4612 3456 7890',
  );
  assert.equal(validacion.evaluar(CAMPOS.nuss, '28/00000123/20').valor, '28 00000123 20');
  assert.equal(validacion.evaluar(CAMPOS.inicio, '5/3/2026').valor, '05/03/2026');
});

test('un IBAN extranjero válido por mod-97 se acepta; uno español de longitud errónea, no', () => {
  assert.equal(validacion.evaluar(CAMPOS.iban, 'GB82 WEST 1234 5698 7654 32').estado, 'válido');
  assert.equal(validacion.evaluar(CAMPOS.iban, 'GB82 WEST 1234 5698 7654 33').estado, 'a revisar');
});

test('el semáforo: verde, ámbar, rojo y neutro', () => {
  const { semaforo, SEMAFORO } = validacion;
  assert.equal(semaforo('válido', true), SEMAFORO.VERDE);
  assert.equal(semaforo('permanente', false), SEMAFORO.VERDE);
  assert.equal(semaforo('a revisar', true), SEMAFORO.AMBAR);
  assert.equal(semaforo('caduca pronto', false), SEMAFORO.AMBAR);
  assert.equal(semaforo('caducado', false), SEMAFORO.ROJO);
  assert.equal(semaforo('vacío', true), SEMAFORO.ROJO);
  assert.equal(semaforo('vacío', false), SEMAFORO.NEUTRO);
});

test('jornada: de 0 a 40 horas por semana, con coma o con punto', () => {
  const estado = (texto) => validacion.evaluar(CAMPOS.jornada, texto).estado;
  assert.equal(estado('20'), 'válido');
  assert.equal(estado('37,5'), 'válido');
  assert.equal(estado('0'), 'válido');
  assert.equal(estado('40'), 'válido');
  assert.equal(estado('41'), 'a revisar');
  assert.equal(estado('-1'), 'a revisar');
  assert.equal(estado('veinte'), 'a revisar');
  assert.equal(estado(''), 'vacío');
});

test('teléfono, correo y listas', () => {
  const estado = (definicion, texto) => validacion.evaluar(definicion, texto).estado;
  assert.equal(estado(CAMPOS.telefono, '+34 600 11 22 33'), 'válido');
  assert.equal(estado(CAMPOS.telefono, '12345'), 'a revisar');
  assert.equal(estado(CAMPOS.correo, 'persona01@ejemplo.es'), 'válido');
  assert.equal(estado(CAMPOS.correo, 'persona01@'), 'a revisar');
  assert.equal(estado(CAMPOS.centro, 'centro demo 3'), 'válido');
  assert.equal(validacion.evaluar(CAMPOS.centro, 'centro demo 3').valor, 'Centro Demo 3');
  assert.equal(estado(CAMPOS.centro, 'Centro Inventado'), 'a revisar');
});

test('la provincia del código postal se deduce del código', () => {
  assert.equal(direccion.provinciaDeCp('28001'), 'Madrid');
  assert.equal(direccion.provinciaDeCp('2800'), '');
});
