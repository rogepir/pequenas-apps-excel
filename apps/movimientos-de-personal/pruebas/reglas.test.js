'use strict';

/**
 * Una prueba con nombre por cada regla de la ficha (M-01 … M-12). La última comprueba que ninguna regla
 * se queda sin su prueba: si se añade o se renombra una, esta lista lo avisa.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cargarApp, fecha, plano, RAIZ } = require('./ayuda');

const { App, ExcelJS } = cargarApp();
const { armado, campos, validacion, identificadores, fechas, direccion, trabajadores, excelRonda } = App;
const CAMPOS = campos.CAMPOS;
const HOY = fecha('16/03/2026');

const REGLAS = Array.from({ length: 12 }, (_, i) => `M-${String(i + 1).padStart(2, '0')}`);

async function releer(libro) {
  const lector = new ExcelJS.Workbook();
  await lector.xlsx.load(await libro.xlsx.writeBuffer());
  return lector;
}

test('M-01 no inventar: un dato solo es válido si pasa su comprobación; si no, ámbar o rojo', () => {
  const { semaforo, SEMAFORO } = validacion;
  const dniMal = validacion.evaluar(CAMPOS.dni, '00001234Q');
  assert.equal(dniMal.estado, 'a revisar');
  assert.equal(semaforo(dniMal.estado, true), SEMAFORO.AMBAR);
  const vacioObligatorio = validacion.evaluar(CAMPOS.dni, '');
  assert.equal(semaforo(vacioObligatorio.estado, true), SEMAFORO.ROJO);
  assert.equal(validacion.evaluar(CAMPOS.dni, '00001234S').estado, 'válido');
});

test('M-01 se deja generar con avisos: un dato malo no impide armar la fila y su celda queda vacía', () => {
  const { fila, avisos } = armado.filaDeRonda(
    { motivo: 'Cambio de jornada', dni: '00001234Q', jornada: 'mucha', inicio: '31/04/2026' },
    HOY,
  );
  assert.equal(fila.jornada, null);
  assert.equal(fila.inicio, null);
  assert.ok(avisos.some((aviso) => aviso.clave === 'dni'));
  assert.ok(avisos.some((aviso) => aviso.clave === 'inicio'));
});

test('M-02 DNI: la letra sale del número mod 23 y se normaliza (sin espacios ni guiones, en mayúsculas)', () => {
  const dni = identificadores.documento(' 0000-1234 s ');
  assert.equal(dni.estado, 'válido');
  assert.equal(dni.valor, '00001234S');
  assert.equal(identificadores.documento('00001234T').estado, 'a revisar');
});

test('M-02 NIE: X, Y y Z cuentan como 0, 1 y 2 delante del número', () => {
  const letra = (numero) => 'TRWAGMYFPDXBNJZSQVHLCKE'[numero % 23];
  for (const [inicial, cifra] of [
    ['X', 0],
    ['Y', 1],
    ['Z', 2],
  ]) {
    const cuerpo = '1234567';
    const nie = `${inicial}${cuerpo}${letra(Number(`${cifra}${cuerpo}`))}`;
    assert.equal(identificadores.documento(nie).estado, 'válido', nie);
  }
});

test('M-03 IBAN: mod-97 y se muestra en grupos de 4', () => {
  const iban = identificadores.iban('es88999900014612345678 90');
  assert.equal(iban.estado, 'válido');
  assert.equal(iban.valor, 'ES88 9999 0001 4612 3456 7890');
  assert.equal(identificadores.iban('ES89 9999 0001 4612 3456 7890').estado, 'a revisar');
});

test('M-04 NUSS: 12 cifras, provincia 01–53 o 66 y control mod 97', () => {
  assert.equal(identificadores.nuss('28/00000123/20').estado, 'válido');
  assert.equal(identificadores.nuss('28/00000123/21').estado, 'a revisar');
  assert.equal(identificadores.nuss('54/00000123/00').estado, 'a revisar');
  assert.equal(identificadores.nuss('2800000123').estado, 'a revisar');
  const control66 = Number((66n * 10n ** 7n + 123n) % 97n);
  const nuss66 = `66 00000123 ${String(control66).padStart(2, '0')}`;
  assert.equal(identificadores.nuss(nuss66).estado, 'válido');
});

test('M-05 caducidad: vigente, caduca pronto (0–30 días), caducado, permanente y fecha imposible', () => {
  const estado = (texto) => fechas.caducidad(texto, HOY).estado;
  assert.equal(estado('16/04/2026'), 'vigente'); // 31 días
  assert.equal(estado('15/04/2026'), 'caduca pronto'); // 30 días
  assert.equal(estado('16/03/2026'), 'caduca pronto'); // hoy
  assert.equal(estado('15/03/2026'), 'caducado');
  assert.equal(estado('17/05/2026'), 'vigente');
  assert.equal(estado('01/01/9999'), 'permanente');
  assert.equal(estado('30/02/2030'), 'fecha imposible');
});

test('M-06 código postal: 5 cifras, provincia 01–52 y coherente con la provincia elegida', () => {
  assert.equal(direccion.codigoPostal('28001', 'Madrid').estado, 'válido');
  assert.equal(direccion.codigoPostal('28001', 'Sevilla').estado, 'a revisar');
  assert.equal(direccion.codigoPostal('2800', '').estado, 'a revisar');
  assert.equal(direccion.codigoPostal('53001', '').estado, 'a revisar');
  assert.equal(direccion.codigoPostal('00001', '').estado, 'a revisar');
  assert.equal(direccion.codigoPostal('52001', '').estado, 'válido');
});

test('M-07 fechas: tres separadores, fin ≥ inicio y nacimiento con 16 años o más en la fecha de inicio', () => {
  for (const texto of ['05/03/2026', '05-03-2026', '05.03.2026'])
    assert.equal(fechas.leer(texto).estado, 'válido', texto);
  assert.equal(fechas.leer('05/03-2026').estado, 'a revisar');
  const contexto = { inicio: fecha('01/06/2026') };
  assert.equal(validacion.evaluar(CAMPOS.fin, '01/06/2026', contexto).estado, 'válido');
  assert.equal(validacion.evaluar(CAMPOS.fin, '31/05/2026', contexto).estado, 'a revisar');
  assert.equal(validacion.evaluar(CAMPOS.nacimiento, '01/06/2010', contexto).estado, 'válido'); // 16 hoy
  assert.equal(validacion.evaluar(CAMPOS.nacimiento, '02/06/2010', contexto).estado, 'a revisar'); // 15
});

test('M-08 cada motivo pide solo sus campos y el certificado va delante de las observaciones', () => {
  const { especificacion, observaciones } = App;
  const claves = (motivo) => especificacion.movimiento(motivo).map((e) => e.clave);
  assert.ok(!claves('Finiquito').includes('iban'));
  assert.ok(claves('Cambio de jornada').includes('jornada'));
  assert.ok(claves('Cambio de centro').includes('certificado'));
  assert.equal(observaciones.conCertificado('Sí', 'Traslado'), 'CERT. DELITOS SEXUALES: Sí · Traslado');
});

test('M-09 la ronda es un Excel nuevo: una fila por movimiento, columnas calculadas con fórmula', async () => {
  const filas = [
    { motivo: 'Prórroga', apellidos: 'Apellidos Demo 01', dni: '00001234S', inicio: fecha('01/04/2026') },
    { motivo: 'Cambio de centro', apellidos: 'Apellidos Demo 02', dni: '00001235Z' },
  ];
  const hoja = (await releer(excelRonda.construir(filas, HOY))).getWorksheet('Ronda');
  assert.equal(hoja.getCell('D9').value, 'Apellidos Demo 01');
  assert.equal(hoja.getCell('D10').value, 'Apellidos Demo 02');
  assert.equal(hoja.getCell('D11').value, null);
  assert.ok(hoja.getCell('B9').formula, 'el número de fila es una fórmula');
  assert.ok(hoja.getCell('X9').formula, 'el aviso es una fórmula');
  assert.equal(
    armado.nombreArchivo('Alta', 'Apellidos Demo 01', fecha('23/03/2026')),
    'Alta_APELLIDOS_DEMO_01_2026-03-23.xlsx',
  );
});

test('M-09 la ronda admite 10 personas y ni una más', async () => {
  assert.equal(App.constantes.MAX_PERSONAS, 10);
  const once = Array.from({ length: 11 }, (_, i) => ({ motivo: 'Prórroga', apellidos: `P${i + 1}` }));
  const hoja = (await releer(excelRonda.construir(once, HOY))).getWorksheet('Ronda');
  assert.equal(hoja.getCell('D18').value, 'P10');
  assert.equal(hoja.getCell('D19').value, null, 'la 11.ª no entra');
});

test('M-10 celda vacía donde el formulario está vacío; fechas, CP, importes y horas como número o fecha', () => {
  const { fila } = armado.filaDeRonda(
    { motivo: 'Cambio de jornada', jornada: '37,5', inicio: '05/03/2026' },
    HOY,
  );
  assert.equal(fila.jornada, 37.5);
  assert.ok(fila.inicio instanceof Date);
  assert.equal(fila.apellidos, null);
  assert.ok(Object.values(fila).every((valor) => valor !== ''));
  const alta = armado.alta({ motivo: 'Alta sin fin', provincia: 'Madrid', cp: '28001' }, HOY);
  assert.equal(alta.datos.cp, 28001);
  assert.equal(
    App.finiquito.lineasCompletas([{ concepto: 'Salario pendiente', cantidad: '', importe: '3000,00' }])[0]
      .importe,
    3000,
  );
});

test('M-11 se guardan 14 datos con el DNI normalizado como clave; un vacío no pisa un dato', () => {
  const valores = { dni: '0000 1234-s', apellidos: 'Apellidos Demo 01', nombre: 'Persona 01', iban: 'x' };
  const una = trabajadores.guardar(trabajadores.vacia(), valores, HOY).coleccion;
  assert.deepEqual(plano(Object.keys(una)), ['00001234S']);
  assert.equal(trabajadores.CAMPOS_GUARDADOS.length, 14);
  assert.ok(!('iban' in una['00001234S'].datos));
  const dos = trabajadores.guardar(una, { dni: '00001234S', apellidos: '', nombre: 'Persona 99' }, HOY);
  assert.equal(dos.coleccion['00001234S'].datos.apellidos, 'Apellidos Demo 01');
  assert.equal(dos.coleccion['00001234S'].datos.nombre, 'Persona 99');
});

test('M-11 cifrado: PBKDF2-SHA256 con 600.000 vueltas y contraseña de 12 o más con letras y cifras', () => {
  const { almacenCifrado, constantes } = App;
  assert.equal(constantes.PBKDF2_VUELTAS, 600000);
  assert.equal(
    almacenCifrado.problemaDeContrasena('Abcdefgh123'),
    'La contraseña necesita al menos 12 caracteres.',
  );
  assert.equal(almacenCifrado.problemaDeContrasena('Abcdefgh1234'), '');
  assert.notEqual(almacenCifrado.problemaDeContrasena('abcdefghijkl'), '');
  assert.notEqual(almacenCifrado.problemaDeContrasena('123456789012'), '');
});

test('M-12 los datos se borran a los 120 días sin usar y la página no puede salir a la red', () => {
  const guardada = trabajadores.guardar(trabajadores.vacia(), { dni: '00001234S' }, fecha('01/01/2026'));
  assert.equal(trabajadores.purgar(guardada.coleccion, fecha('30/04/2026')).borrados, 0); // 119 días
  assert.equal(trabajadores.purgar(guardada.coleccion, fecha('01/05/2026')).borrados, 1); // 120 días
  const html = fs.readFileSync(path.join(RAIZ, 'apps/movimientos-de-personal/app/index.html'), 'utf8');
  assert.match(html, /Content-Security-Policy[^>]*connect-src 'none'/);
});

test('cada regla M-01 … M-12 tiene al menos una prueba con su nombre', () => {
  const carpeta = __dirname;
  const nombres = fs
    .readdirSync(carpeta)
    .filter((archivo) => archivo.endsWith('.test.js'))
    .flatMap((archivo) => fs.readFileSync(path.join(carpeta, archivo), 'utf8').match(/^test\('.*$/gm) ?? []);
  for (const regla of REGLAS) {
    assert.ok(
      nombres.some((linea) => linea.startsWith(`test('${regla} `)),
      `ninguna prueba empieza por «${regla}»`,
    );
  }
});
