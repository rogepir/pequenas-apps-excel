'use strict';

/** Casos trampa: entradas hostiles, fechas de frontera, números de la Seguridad Social e IBAN de otros países. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha } = require('./ayuda');

const { App, Kit, ExcelJS } = cargarApp();
const { armado, campos, validacion, identificadores, fechas, excelRonda, excelFicha, excelFiniquito } = App;
const CAMPOS = campos.CAMPOS;
const HOY = fecha('16/03/2026');

// --- Entradas con HTML y fórmulas ---------------------------------------------------------------

const HTML = '<img src=x onerror=alert(1)><script>alert(2)</script>';
const FORMULA = '=HYPERLINK("destino","clic")';
const HOSTILES = [HTML, FORMULA, '+SUM(A1:A9)', '-2+3', '@SUM(A1)', "=cmd|' /C calc'!A0"];

async function releer(libro) {
  const lector = new ExcelJS.Workbook();
  await lector.xlsx.load(await libro.xlsx.writeBuffer());
  return lector;
}

function contarFormulas(hoja) {
  let total = 0;
  hoja.eachRow((fila) => fila.eachCell((celda) => celda.formula && total++));
  return total;
}

/** Todas las celdas de la hoja que valen exactamente `texto`, con su tipo. */
function celdasCon(hoja, texto) {
  const encontradas = [];
  hoja.eachRow((fila) => fila.eachCell((celda) => celda.value === texto && encontradas.push(celda)));
  return encontradas;
}

test('la ronda escribe HTML y =fórmulas como texto: ni se interpretan ni añaden fórmulas', async () => {
  const base = contarFormulas((await releer(excelRonda.construir([], HOY))).getWorksheet('Ronda'));
  const filas = HOSTILES.map((texto) => ({
    motivo: 'Prórroga',
    apellidos: texto,
    nombre: texto,
    observaciones: texto,
  }));
  const hoja = (await releer(excelRonda.construir(filas, HOY))).getWorksheet('Ronda');
  assert.equal(contarFormulas(hoja), base, 'no hay ninguna fórmula nueva');
  for (const texto of HOSTILES) {
    const celdas = celdasCon(hoja, texto);
    assert.ok(celdas.length >= 3, `«${texto}» debe aparecer como texto en apellidos, nombre y observaciones`);
    for (const celda of celdas) {
      assert.equal(celda.type, ExcelJS.ValueType.String);
      assert.equal(celda.formula, undefined);
    }
  }
});

test('la ficha de alta y la de finiquito también guardan lo hostil como texto', async () => {
  const alta = (
    await releer(
      excelFicha.construirAlta({ motivo: 'Alta sin fin', apellidos: FORMULA, nombre: HTML, dni: null }, HOY),
    )
  ).getWorksheet('Alta');
  const baseAlta = contarFormulas(
    (await releer(excelFicha.construirAlta({ motivo: 'Alta sin fin' }, HOY))).getWorksheet('Alta'),
  );
  assert.equal(contarFormulas(alta), baseAlta);
  assert.equal(celdasCon(alta, FORMULA)[0].type, ExcelJS.ValueType.String);
  assert.equal(celdasCon(alta, HTML).length, 1);

  const finiquito = (
    await releer(excelFiniquito.construir({ apellidos: FORMULA, nombre: HTML, lineas: [] }, HOY))
  ).getWorksheet('Finiquito');
  const baseFiniquito = contarFormulas(
    (await releer(excelFiniquito.construir({ lineas: [] }, HOY))).getWorksheet('Finiquito'),
  );
  assert.equal(contarFormulas(finiquito), baseFiniquito);
  assert.equal(celdasCon(finiquito, FORMULA)[0].type, ExcelJS.ValueType.String);
});

test('un nombre de archivo con HTML o fórmulas no se cuela: solo letras, cifras y guion bajo', () => {
  for (const texto of HOSTILES) {
    const nombre = armado.nombreArchivo('Ronda', texto, HOY);
    assert.match(nombre, /^Ronda_[A-Z0-9_]+_2026-03-16\.xlsx$/, nombre);
  }
});

test('HTML y fórmulas en los campos de texto no cambian el semáforo de los datos con formato', () => {
  for (const texto of HOSTILES) {
    assert.equal(validacion.evaluar(CAMPOS.dni, texto).estado, 'a revisar', texto);
    assert.equal(validacion.evaluar(CAMPOS.iban, texto).estado, 'a revisar', texto);
    assert.equal(validacion.evaluar(CAMPOS.nuss, texto).estado, 'a revisar', texto);
    assert.equal(validacion.evaluar(CAMPOS.inicio, texto).estado, 'a revisar', texto);
  }
});

// --- Fechas límite ------------------------------------------------------------------------------

test('29/02: existe en año bisiesto y no en los demás (2100 no es bisiesto, 2000 sí)', () => {
  const estado = (texto) => fechas.leer(texto).estado;
  assert.equal(estado('29/02/2024'), 'válido');
  assert.equal(estado('29/02/2000'), 'válido');
  assert.equal(estado('29/02/2026'), 'fecha imposible');
  assert.equal(estado('29/02/2100'), 'fecha imposible');
  assert.equal(estado('28/02/2026'), 'válido');
});

test('31/04 y otros días que el mes no tiene son fecha imposible; 30/04 y 31/12 valen', () => {
  const estado = (texto) => fechas.leer(texto).estado;
  for (const texto of ['31/04/2026', '31/06/2026', '31/09/2026', '31/11/2026', '30/02/2026', '00/01/2026'])
    assert.equal(estado(texto), 'fecha imposible', texto);
  assert.equal(estado('32/01/2026'), 'fecha imposible');
  assert.equal(estado('01/13/2026'), 'fecha imposible');
  assert.equal(estado('30/04/2026'), 'válido');
  assert.equal(estado('31/12/2026'), 'válido');
});

test('un año de 2 cifras (o de 3, o de 5) no se adivina: se pide dd/mm/aaaa', () => {
  for (const texto of ['05/03/26', '5/3/26', '05/03/026', '05/03/10000', '05/03/']) {
    const resultado = fechas.leer(texto);
    assert.equal(resultado.estado, 'a revisar', texto);
    assert.equal(resultado.valor, null);
  }
});

test('el año 1899 es imposible y dice por qué; 1900 es el primero que vale', () => {
  const antes = fechas.leer('31/12/1899');
  assert.equal(antes.estado, 'fecha imposible');
  assert.match(antes.mensaje, /1900/);
  assert.equal(fechas.leer('01/01/1900').estado, 'válido');
  assert.equal(validacion.evaluar(CAMPOS.nacimiento, '31/12/1899', { inicio: HOY }).estado, 'a revisar');
});

test('el año 9999: 01/01 es «permanente» en la caducidad y 31/12 es una fecha normal y lejana', () => {
  assert.equal(fechas.caducidad('01/01/9999', HOY).estado, 'permanente');
  assert.equal(fechas.caducidad('31/12/9999', HOY).estado, 'vigente');
  assert.equal(fechas.leer('31/12/9999').estado, 'válido');
  assert.equal(Kit.fechas.corta(fechas.leer('31/12/9999').valor), '31/12/9999');
});

test('fechas escritas con espacios, ceros o separadores mezclados', () => {
  assert.equal(fechas.leer('  5/3/2026 ').estado, 'válido');
  assert.equal(Kit.fechas.corta(fechas.leer('5.3.2026').valor), '05/03/2026');
  assert.equal(fechas.leer('05/03.2026').estado, 'a revisar');
  assert.equal(fechas.leer('2026-03-05').estado, 'a revisar');
});

test('edad en frontera: nacido el 29/02 cumple 16 el 29/02/2024 y en 2026 el 01/03', () => {
  const nacido = fecha('29/02/2008');
  assert.equal(fechas.edadEn(nacido, fecha('28/02/2024')), 15);
  assert.equal(fechas.edadEn(nacido, fecha('29/02/2024')), 16);
  assert.equal(fechas.edadEn(nacido, fecha('28/02/2025')), 16);
  assert.equal(fechas.edadEn(nacido, fecha('28/02/2026')), 17);
  assert.equal(fechas.edadEn(nacido, fecha('01/03/2026')), 18);
});

// --- NUSS ---------------------------------------------------------------------------------------

/** Control calculado aparte del código de la app: (provincia·10^k + número) mod 97, con BigInt. */
const control = (provincia, numero, potencia) =>
  String(Number((BigInt(provincia) * 10n ** BigInt(potencia) + BigInt(numero)) % 97n)).padStart(2, '0');

const nuss = (provincia, numero, ctrl) =>
  `${String(provincia).padStart(2, '0')}${String(numero).padStart(8, '0')}${ctrl}`;

test('NUSS con número menor de 10.000.000: el control usa provincia·10⁷', () => {
  // Hay que elegir números donde 10⁷ y 10⁸ den controles distintos, o la prueba no distinguiría nada.
  const casos = [
    [28, 123],
    [41, 9_999_999],
    [8, 1],
    [66, 4_567_890],
  ];
  for (const [provincia, numero] of casos) {
    const bueno = control(provincia, numero, 7);
    const malo = control(provincia, numero, 8);
    assert.notEqual(bueno, malo, `caso mal elegido ${provincia}/${numero}`);
    assert.equal(
      identificadores.nuss(nuss(provincia, numero, bueno)).estado,
      'válido',
      `${provincia}/${numero}`,
    );
    assert.equal(
      identificadores.nuss(nuss(provincia, numero, malo)).estado,
      'a revisar',
      `${provincia}/${numero}`,
    );
  }
});

test('NUSS con número desde 10.000.000: el control usa provincia·10⁸', () => {
  const casos = [
    [28, 10_000_000],
    [28, 12_345_678],
    [53, 99_999_999],
    [1, 10_000_001],
  ];
  for (const [provincia, numero] of casos) {
    const bueno = control(provincia, numero, 8);
    const malo = control(provincia, numero, 7);
    assert.notEqual(bueno, malo, `caso mal elegido ${provincia}/${numero}`);
    assert.equal(
      identificadores.nuss(nuss(provincia, numero, bueno)).estado,
      'válido',
      `${provincia}/${numero}`,
    );
    assert.equal(
      identificadores.nuss(nuss(provincia, numero, malo)).estado,
      'a revisar',
      `${provincia}/${numero}`,
    );
  }
});

test('NUSS: la frontera exacta (9.999.999 y 10.000.000) y las provincias 00, 54 y 66', () => {
  assert.equal(identificadores.nuss(nuss(28, 9_999_999, control(28, 9_999_999, 7))).estado, 'válido');
  assert.equal(identificadores.nuss(nuss(28, 10_000_000, control(28, 10_000_000, 8))).estado, 'válido');
  assert.equal(identificadores.nuss(nuss(0, 123, control(0, 123, 7))).estado, 'a revisar');
  assert.equal(identificadores.nuss(nuss(54, 123, control(54, 123, 7))).estado, 'a revisar');
  assert.equal(identificadores.nuss(nuss(66, 123, control(66, 123, 7))).estado, 'válido');
  assert.equal(identificadores.nuss('28 0000012 20').estado, 'a revisar'); // 11 cifras
  assert.equal(identificadores.nuss('28 00000123 2X').estado, 'a revisar');
});

// --- IBAN ---------------------------------------------------------------------------------------

test('IBAN de otro país: los de ejemplo oficiales válidos se aceptan', () => {
  for (const iban of [
    'GB82 WEST 1234 5698 7654 32',
    'DE89 3704 0044 0532 0130 00',
    'FR14 2004 1010 0505 0001 3M02 606',
    'PT50 0002 0123 1234 5678 9015 4',
    'NL91 ABNA 0417 1643 00',
  ]) {
    assert.equal(identificadores.iban(iban).estado, 'válido', iban);
  }
});

test('IBAN de otro país con un dígito cambiado, o intercambiado, se marca «a revisar»', () => {
  for (const iban of [
    'GB82 WEST 1234 5698 7654 33',
    'DE89 3704 0044 0532 0130 01',
    'DE98 3704 0044 0532 0130 00',
    'FR14 2004 1010 0505 0001 3M02 660',
    'NL91 ABNA 0417 1643 01',
  ]) {
    assert.equal(identificadores.iban(iban).estado, 'a revisar', iban);
  }
});

test('IBAN: sin país, demasiado corto o con HTML no valen', () => {
  assert.equal(identificadores.iban('1234 5678 9012').estado, 'a revisar');
  assert.equal(identificadores.iban('GB').estado, 'a revisar');
  assert.equal(identificadores.iban('GB82').estado, 'a revisar');
  assert.equal(identificadores.iban('<script>').estado, 'a revisar');
});

test('IBAN español: 24 caracteres exactos aunque el mod-97 de uno más largo o corto saliera bien', () => {
  const bueno = 'ES88 9999 0001 4612 3456 7890';
  assert.equal(identificadores.iban(bueno).estado, 'válido');
  assert.equal(identificadores.iban(`${bueno}0`).estado, 'a revisar');
  assert.equal(identificadores.iban(bueno.slice(0, -1)).estado, 'a revisar');
  assert.equal(identificadores.iban(bueno.toLowerCase().replaceAll(' ', '-')).valor, bueno);
});

// --- Ronda de 10 personas -----------------------------------------------------------------------

test('ronda de 11 personas: caben 10, la 11.ª se deja fuera y las otras 10 mantienen su orden', async () => {
  const filas = Array.from({ length: 11 }, (_, i) => ({
    motivo: 'Prórroga',
    apellidos: `Apellidos Demo ${String(i + 1).padStart(2, '0')}`,
  }));
  const hoja = (await releer(excelRonda.construir(filas, HOY))).getWorksheet('Ronda');
  for (let i = 0; i < App.constantes.MAX_PERSONAS; i++) {
    assert.equal(
      hoja.getCell(excelRonda.FILA_INICIAL + i, 4).value,
      `Apellidos Demo ${String(i + 1).padStart(2, '0')}`,
    );
  }
  assert.equal(celdasCon(hoja, 'Apellidos Demo 11').length, 0, 'la persona 11 no aparece en ninguna celda');
  assert.equal(excelRonda.FILA_FINAL - excelRonda.FILA_INICIAL + 1, App.constantes.MAX_PERSONAS);
});

test('diasDesdeIso cuenta los días desde una fecha guardada y devuelve null si no se puede leer', () => {
  assert.equal(fechas.diasDesdeIso('2026-03-16', HOY), 0);
  assert.equal(fechas.diasDesdeIso('2025-11-16', HOY), 120);
  for (const ilegible of [undefined, null, '', 'ayer', '2026-13-45']) {
    assert.equal(fechas.diasDesdeIso(ilegible, HOY), null, String(ilegible));
  }
});

test('esCodigoPostal pide exactamente cinco cifras', () => {
  const { direccion } = App;
  assert.ok(direccion.esCodigoPostal('28001') && direccion.esCodigoPostal(28001));
  for (const malo of ['2800', '280011', '2800a', ' 28001', ''])
    assert.ok(!direccion.esCodigoPostal(malo), malo);
});
