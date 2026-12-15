'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cargarApp, fecha, RAIZ } = require('./ayuda');

const contexto = cargarApp();
const { App, ExcelJS } = contexto;
const { excelRonda, excelFicha, excelFiniquito } = App;
const HOY = fecha('16/03/2026');
const DEMO = path.join(RAIZ, 'apps/movimientos-de-personal/demo/ejemplo_ronda_movimientos.xlsx');

async function releer(libro) {
  const lector = new ExcelJS.Workbook();
  await lector.xlsx.load(await libro.xlsx.writeBuffer());
  return lector;
}

async function leerDemo() {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(fs.readFileSync(DEMO));
  return libro;
}

/** Las filas de entrada del ejemplo de demo, tal como las armaría la app. */
function filasDelDemo(hoja) {
  const filas = [];
  for (let fila = excelRonda.FILA_INICIAL; fila <= excelRonda.FILA_FINAL; fila++) {
    const persona = {};
    excelRonda.COLUMNAS.forEach((columna, i) => {
      if (!columna.formula) persona[columna.clave] = hoja.getCell(fila, 2 + i).value;
    });
    if (persona.motivo) filas.push(persona);
  }
  return filas;
}

const valorDeCelda = (celda) => (celda.formula ? `=${celda.formula}` : celda.value);

test('la ronda reproduce la plantilla de demo: mismas columnas, valores y fórmulas', async () => {
  const demo = (await leerDemo()).getWorksheet('Ronda');
  const generada = (await releer(excelRonda.construir(filasDelDemo(demo), HOY))).getWorksheet('Ronda');
  const diferencias = [];
  for (let fila = 2; fila <= excelRonda.FILA_FINAL + 3; fila++) {
    for (let columna = 1; columna <= demo.columnCount; columna++) {
      const esperado = valorDeCelda(demo.getCell(fila, columna));
      const real = valorDeCelda(generada.getCell(fila, columna));
      const igual = esperado instanceof Date ? +esperado === +real : esperado === real;
      if (!igual) diferencias.push(`${demo.getCell(fila, columna).address}: ${esperado} ≠ ${real}`);
    }
  }
  assert.deepEqual(diferencias, []);
  assert.equal(generada.getCell('B1').value, 'Movimientos de personal');
});

test('la ronda tiene 10 filas útiles: celdas vacías de verdad, fechas como fecha, jornada como número', async () => {
  const filas = [
    {
      motivo: 'Prórroga',
      apellidos: 'A',
      nombre: 'B',
      dni: '00001234S',
      fin: fecha('30/06/2026'),
      jornada: null,
    },
  ];
  const hoja = (await releer(excelRonda.construir(filas, HOY))).getWorksheet('Ronda');
  assert.ok(hoja.getCell('P9').value instanceof Date);
  assert.equal(hoja.getCell('N9').value, null);
  assert.equal(hoja.getCell('G9').value, null);
  assert.equal(hoja.getCell('B10').formula, 'IF(C10="","",ROW()-8)');
  assert.equal(hoja.getCell('C18').value, null);
  assert.equal(hoja.getCell('C19').value, null);
  assert.equal(hoja.getCell('P9').numFmt, 'dd/mm/yyyy');
});

test('más de 10 personas: solo caben las 10 primeras', async () => {
  const filas = Array.from({ length: 12 }, (_, i) => ({ motivo: 'Prórroga', apellidos: `P${i}` }));
  const hoja = (await releer(excelRonda.construir(filas, HOY))).getWorksheet('Ronda');
  assert.equal(hoja.getCell('D18').value, 'P9');
  assert.equal(hoja.getCell('D19').value, null);
});

test('las listas desplegables de la ronda apuntan a la hoja Listas', async () => {
  const libro = await releer(excelRonda.construir([], HOY));
  const hoja = libro.getWorksheet('Ronda');
  assert.equal(hoja.getCell('K9').dataValidation.type, 'list');
  assert.match(hoja.getCell('K9').dataValidation.formulae[0], /^Listas!\$D\$5:\$D\$12$/);
  assert.ok(libro.getWorksheet('Listas'));
  assert.equal(libro.creator, 'Demo');
});

test('el alta: código postal como número con formato 00000, fechas y celdas vacías', async () => {
  const datos = {
    motivo: 'Alta sin fin',
    apellidos: 'Valderriel',
    nombre: 'Elvirana',
    dni: '00001234S',
    cp: 1001,
    caducidad: fecha('20/05/2030'),
    telefono: null,
    jornada: 20,
  };
  const libro = await releer(excelFicha.construirAlta(datos, HOY));
  const hoja = libro.getWorksheet('Alta');
  const filas = new Map();
  hoja.eachRow((fila, numero) => filas.set(fila.getCell(2).value, numero));
  const celda = (etiqueta) => hoja.getCell(filas.get(etiqueta), 3);
  assert.equal(celda('Código postal').value, 1001);
  assert.equal(celda('Código postal').numFmt, '00000');
  assert.ok(celda('Caducidad del documento').value instanceof Date);
  assert.equal(celda('Teléfono').value, null);
  assert.equal(celda('Jornada (h/semana)').value, 20);
  assert.ok(!filas.has('Fecha de fin'), '«Alta sin fin» no tiene fila de fin');
  assert.ok(hoja.getCell(filas.get('DNI / NIE'), 4).formula.includes('TRWAGMYFPDXBNJZSQVHLCKE'));
  assert.ok(celda('Responsable').formula.includes('MATCH'));
});

test('el finiquito: líneas, totales con fórmula y listas de conceptos', async () => {
  const datos = {
    apellidos: 'Valderriel',
    nombre: 'Elvirana',
    dni: '00001234S',
    fin: fecha('31/03/2026'),
    motivoBaja: 'Fin de contrato',
    enIT: 'No',
    vacaciones: 6,
    lineas: [
      { concepto: 'Salario pendiente', tipo: 'Devengo', cantidad: 10, importe: 3000 },
      { concepto: 'Preaviso no cumplido', tipo: 'Descuento', cantidad: null, importe: 800 },
    ],
  };
  const hoja = (await releer(excelFiniquito.construir(datos, HOY))).getWorksheet('Finiquito');
  const textos = new Map();
  hoja.eachRow((fila, numero) => textos.set(fila.getCell(2).value, numero));
  const primeraLinea = textos.get('Salario pendiente');
  assert.equal(hoja.getCell(primeraLinea, 5).value, 3000);
  assert.equal(hoja.getCell(primeraLinea, 4).value, 10);
  assert.equal(hoja.getCell(primeraLinea + 1, 4).value, null);
  assert.ok(hoja.getCell(primeraLinea, 3).formula.includes('INDEX'));
  assert.match(hoja.getCell(textos.get('Devengos'), 5).formula, /^SUMIF\(C\d+:C\d+,"Devengo",E\d+:E\d+\)$/);
  assert.match(hoja.getCell(textos.get('Líquido a percibir'), 5).formula, /^E\d+-E\d+$/);
  assert.equal(hoja.getCell(primeraLinea - 1, 4).value, 'Cantidad');
});
