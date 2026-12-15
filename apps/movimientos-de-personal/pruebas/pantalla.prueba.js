'use strict';

/**
 * Prueba de pantalla de principio a fin con Chrome real y app/index.html abierto desde el disco (file://).
 * Sale con código distinto de 0 si algo falla, si hay un error o aviso de consola o si la página intenta
 * salir a la red. El reloj del navegador está simulado (16/03/2026) para que los resultados no dependan del día.
 *
 * Necesita Chrome (la ruta se da con la variable CHROME_PATH) y playwright-core (se instala con npm install).
 *
 *   node apps/movimientos-de-personal/pruebas/pantalla.prueba.js      (desde la raíz del repositorio)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { RAIZ } = require('./ayuda');
const { abrirNavegador } = require('../../../comun/pruebas/navegador');
const ExcelJS = require(path.join(RAIZ, 'comun/lib/exceljs.min.js'));

const PAGINA = 'file://' + path.join(RAIZ, 'apps/movimientos-de-personal/app/index.html');
const CLAVE_ALMACEN = 'movimientos-personal.v1';
const CONTRASENA = 'Contrasena Demo 2026';
const HOY = new Date('2026-03-16T10:00:00');
const MS_POR_DIA = 86_400_000;
const MAX_PERSONAS = 10;
const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
const HTML_HOSTIL = '<img src=x onerror="window.__xss=1">';
const FORMULA_HOSTIL = '=HYPERLINK("destino","clic")';

const problemas = [];

const dniValido = (numero) => `${String(numero).padStart(8, '0')}${LETRAS_DNI[numero % 23]}`;
const enDias = (dias) => new Date(HOY.getTime() + dias * MS_POR_DIA);

// --- Utilidades ---------------------------------------------------------------------------------

/** Página nueva con el reloj en `hoy`, con un almacenamiento vacío, y vigilada: consola, excepciones y red. */
async function nuevaPagina(navegador, etiqueta) {
  const contexto = await navegador.newContext({ acceptDownloads: true });
  const pagina = await contexto.newPage();
  pagina.on('console', (mensaje) => {
    if (['error', 'warning'].includes(mensaje.type()))
      problemas.push(`[${etiqueta}] ${mensaje.type()}: ${mensaje.text()}`);
  });
  pagina.on('pageerror', (error) => problemas.push(`[${etiqueta}] excepción: ${error.message}`));
  pagina.on('request', (peticion) => {
    if (!/^(file|data|blob):/.test(peticion.url()))
      problemas.push(`[${etiqueta}] petición a la red: ${peticion.url()}`);
  });
  await pagina.clock.install({ time: HOY });
  await pagina.goto(PAGINA);
  return pagina;
}

async function rellenar(pagina, prefijo, valores) {
  for (const [clave, valor] of Object.entries(valores)) {
    const control = pagina.locator(`#${prefijo}-${clave}`);
    const esLista = (await control.evaluate((el) => el.tagName)) === 'SELECT';
    if (esLista) await control.selectOption(valor);
    else await control.fill(valor);
    await control.blur();
  }
}

async function descargar(pagina, boton) {
  const [descarga] = await Promise.all([pagina.waitForEvent('download'), pagina.click(boton)]);
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(fs.readFileSync(await descarga.path()));
  return { nombre: descarga.suggestedFilename(), libro };
}

const semaforo = (pagina, id) => pagina.locator(`.campo:has(#${id})`).getAttribute('data-semaforo');
const resumen = (pagina) => pagina.textContent('#sesion-resumen');

async function esperarResumen(pagina, patron) {
  await pagina.waitForFunction(
    (texto) => new RegExp(texto).test(document.querySelector('#sesion-resumen').textContent),
    patron.source,
  );
}

async function abrirPanel(pagina) {
  if ((await pagina.locator('#sesion').getAttribute('open')) === null) await pagina.click('#sesion summary');
}

async function crearGuardado(pagina, contrasena = CONTRASENA) {
  await abrirPanel(pagina);
  await pagina.fill('#crear-contrasena', contrasena);
  await pagina.fill('#crear-repetida', contrasena);
  await pagina.click('#sesion-crear button[type=submit]');
  await esperarResumen(pagina, /abierto/);
}

async function abrirGuardado(pagina, contrasena = CONTRASENA) {
  await abrirPanel(pagina);
  await pagina.fill('#abrir-contrasena', contrasena);
  await pagina.click('#sesion-abrir button[type=submit]');
}

const mensajeDeSesion = (pagina) => pagina.textContent('#sesion-mensaje');
const leerAlmacen = (pagina) => pagina.evaluate((clave) => localStorage.getItem(clave), CLAVE_ALMACEN);

/** Tabla «etiqueta → valor» de una ficha (alta): etiqueta en la columna B, dato en la C. */
function valoresDeFicha(hoja) {
  const valores = new Map();
  hoja.eachRow((fila) => valores.set(fila.getCell(2).value, fila.getCell(3).value));
  return valores;
}

// --- Alta ---------------------------------------------------------------------------------------

const ALTA = {
  motivo: 'Alta sin fin',
  apellidos: 'Apellidos Demo 01',
  nombre: 'Persona 01',
  dni: '0000 1234-s',
  caducidad: '20/05/2030',
  nacimiento: '12/04/1994',
  sexo: 'Mujer',
  nacionalidad: 'Española',
  domicilio: FORMULA_HOSTIL,
  cp: '28001',
  poblacion: 'Madrid',
  nuss: '28/00000123/20',
  iban: 'es88 9999 0001 4612 3456 7890',
  centro: 'Centro Demo 1',
  puesto: 'Cocinero/a',
  tipoContrato: 'Indefinido',
  jornada: '20',
  inicio: '23/03/2026',
  convenio: 'Convenio Demo A (servicios)',
  certificado: 'No',
  observaciones: HTML_HOSTIL,
};

async function pruebaAlta(pagina) {
  assert.equal(await semaforo(pagina, 'alta-dni'), 'neutro', 'un obligatorio sin tocar no se pone en rojo');
  await rellenar(pagina, 'alta', ALTA);
  assert.equal(await pagina.locator('#alta-dni').inputValue(), '00001234S', 'el DNI se normaliza');
  assert.equal(await semaforo(pagina, 'alta-dni'), 'verde');
  assert.equal(await pagina.locator('#alta-provincia').inputValue(), 'Madrid', 'la provincia sale del CP');
  assert.equal(await pagina.locator('#alta-fin').count(), 0, 'Alta sin fin no pide fecha de fin');
  assert.equal(await pagina.evaluate(() => window.__xss), undefined, 'el HTML escrito no se ejecuta');
  assert.equal(await pagina.locator('#vista-alta img').count(), 0, 'el HTML escrito no crea elementos');
  const { nombre, libro } = await descargar(pagina, '#alta-descargar');
  assert.equal(nombre, 'Alta_APELLIDOS_DEMO_01_2026-03-23.xlsx');
  const valores = valoresDeFicha(libro.getWorksheet('Alta'));
  assert.equal(valores.get('DNI / NIE'), '00001234S');
  assert.equal(valores.get('Código postal'), 28001);
  assert.ok(valores.get('Caducidad del documento') instanceof Date);
  assert.equal(valores.get('Correo electrónico') ?? null, null, 'celda vacía de verdad');
  assert.equal(valores.get('Domicilio'), FORMULA_HOSTIL, 'una =fórmula se escribe como texto');
  assert.equal(valores.get('Observaciones'), `CERT. DELITOS SEXUALES: No · ${HTML_HOSTIL}`);
  let formulaEnDomicilio = false;
  libro.getWorksheet('Alta').eachRow((fila) => {
    if (fila.getCell(2).value === 'Domicilio') formulaEnDomicilio = Boolean(fila.getCell(3).formula);
  });
  assert.ok(!formulaEnDomicilio);
}

/** Todo control tiene nombre (etiqueta o aria-label) y la frase que lo describe existe. */
async function pruebaNombresAccesibles(pagina) {
  const controlesSinNombre = await pagina.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')]
      .filter((control) => !control.labels.length && !control.getAttribute('aria-label'))
      .map((control) => control.id),
  );
  assert.deepEqual(controlesSinNombre, [], 'todos los controles tienen nombre accesible');
  const descripcionesRotas = await pagina.evaluate(() =>
    [...document.querySelectorAll('[aria-describedby]')]
      .filter((control) => !document.getElementById(control.getAttribute('aria-describedby')))
      .map((control) => control.id),
  );
  assert.deepEqual(descripcionesRotas, []);
  const nombre = await pagina.locator('#alta-dni').evaluate((el) => el.labels[0].textContent);
  assert.equal(nombre, 'DNI / NIE', 'el nombre del campo no arrastra su frase de estado');
}

/** Fechas de frontera en el campo de caducidad: lo que la pantalla enseña en cada caso. */
async function pruebaFechasLimite(pagina) {
  const casos = [
    ['29/02/2028', 'verde', /vigente|^$/i],
    ['29/02/2027', 'rojo|ambar', /existe/i],
    ['31/04/2026', 'rojo|ambar', /existe/i],
    ['05/03/26', 'rojo|ambar', /dd\/mm\/aaaa/],
    ['31/12/1899', 'rojo|ambar', /1900/],
    ['01/01/9999', 'verde', /sin caducidad/i],
    ['15/03/2026', 'rojo|ambar', /caducó/i],
    ['16/04/2026', 'verde', /^$|vigente/i],
    ['15/04/2026', 'ambar', /caduca/i],
  ];
  for (const [texto, esperado, mensaje] of casos) {
    await pagina.fill('#alta-caducidad', texto);
    await pagina.locator('#alta-caducidad').blur();
    assert.match(await semaforo(pagina, 'alta-caducidad'), new RegExp(`^(${esperado})$`), texto);
    const frase = await pagina.textContent('#alta-caducidad-estado');
    assert.match(frase, mensaje, `«${texto}» → «${frase}»`);
    assert.equal(
      await pagina.textContent('#alta-campos > [role=status]'),
      `Caducidad del documento: ${frase}`,
      'el lector de pantalla oye al terminar el campo lo mismo que se ve',
    );
  }
  await pagina.fill('#alta-caducidad', '20/05/2030');
  await pagina.locator('#alta-caducidad').blur();
}

/** NUSS, IBAN extranjero y DNI en pantalla: el semáforo sigue a las reglas. */
async function pruebaIdentificadores(pagina) {
  const casos = [
    ['alta-nuss', '28/00000123/20', 'verde'],
    ['alta-nuss', '28/00000123/21', 'ambar'],
    ['alta-nuss', '28 12345678 14', 'ambar|verde'],
    ['alta-iban', 'GB82 WEST 1234 5698 7654 32', 'verde'],
    ['alta-iban', 'GB82 WEST 1234 5698 7654 33', 'ambar'],
    ['alta-dni', '00001234Q', 'ambar'],
    ['alta-dni', 'X1234567L', 'verde'],
    ['alta-dni', '<script>', 'ambar'],
  ];
  for (const [id, texto, esperado] of casos) {
    await pagina.fill(`#${id}`, texto);
    await pagina.locator(`#${id}`).blur();
    assert.match(await semaforo(pagina, id), new RegExp(`^(${esperado})$`), `${id}: ${texto}`);
  }
  await rellenar(pagina, 'alta', { dni: '0000 1234-s', nuss: '28/00000123/20', iban: ALTA.iban });
}

// --- Guardado cifrado ---------------------------------------------------------------------------

async function pruebaContrasenasDebiles(pagina) {
  await abrirPanel(pagina);
  await pagina.fill('#crear-contrasena', 'corta1');
  assert.equal(
    await pagina.locator('#crear-contrasena').evaluate((el) => el.validity.tooShort),
    true,
    'el navegador ya avisa de una contraseña de menos de 12 caracteres',
  );
  const intentos = [
    ['sololetrasaquimucho', 'sololetrasaquimucho', /letras y cifras/],
    [CONTRASENA, 'Otra contrasena 1234', /no coinciden/],
  ];
  for (const [clave, repetida, esperado] of intentos) {
    await pagina.fill('#crear-contrasena', clave);
    await pagina.fill('#crear-repetida', repetida);
    await pagina.click('#sesion-crear button[type=submit]');
    assert.match(await mensajeDeSesion(pagina), esperado);
    assert.equal(await leerAlmacen(pagina), null, 'una contraseña mala no crea nada');
  }
}

async function pruebaGuardado(pagina) {
  await pruebaContrasenasDebiles(pagina);
  await crearGuardado(pagina);
  await pagina.click('#alta-guardar');
  await pagina.waitForSelector('#alta-mensaje:not(:empty)');
  assert.equal(await pagina.textContent('#alta-mensaje'), 'Trabajador guardado.');
  const guardado = await leerAlmacen(pagina);
  for (const secreto of ['Apellidos', '00001234S', 'Madrid', '4612', CONTRASENA]) {
    assert.ok(!guardado.includes(secreto), `«${secreto}» no puede estar en claro en localStorage`);
  }
  assert.equal(
    await pagina.locator('#tra-filas > tr').count(),
    1,
    'con el guardado abierto, la tabla tiene datos',
  );
  await pagina.click('#btn-cerrar-sesion');
  assert.equal(
    await pagina.locator('#tra-filas > tr').count(),
    0,
    'al cerrar la sesión no queda ningún dato en la página',
  );
  assert.equal(
    await pagina.evaluate(() => document.activeElement.id),
    'abrir-contrasena',
    'el foco no se pierde',
  );
  await abrirGuardado(pagina, 'Otra contrasena 1234');
  await pagina.waitForFunction(() =>
    /no es correcta/.test(document.querySelector('#sesion-mensaje').textContent),
  );
  assert.equal(await leerAlmacen(pagina), guardado, 'una contraseña errónea no toca lo guardado');
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · 1 trabajador/);
}

// --- Finiquito ----------------------------------------------------------------------------------

async function pruebaFiniquito(pagina) {
  await pagina.click('[data-vista=finiquito]');
  await pagina.selectOption('#fin-guardados', '00001234S');
  assert.equal(await pagina.locator('#fin-apellidos').inputValue(), 'Apellidos Demo 01');
  await rellenar(pagina, 'fin', {
    fin: '31/03/2026',
    motivoBaja: 'Fin de contrato',
    enIT: 'No',
    vacaciones: '6',
  });
  const linea = (n) => `#vista-finiquito tbody tr:nth-child(${n})`;
  await pagina.selectOption(`${linea(1)} select`, 'Salario pendiente');
  await pagina.fill(`${linea(1)} input[aria-label^="Cantidad"]`, '10');
  await pagina.fill(`${linea(1)} input[aria-label^="Importe"]`, '3000');
  await pagina.selectOption(`${linea(2)} select`, 'Preaviso no cumplido');
  await pagina.fill(`${linea(2)} input[aria-label^="Importe"]`, '800');
  assert.match(await pagina.textContent('#fin-devengos'), /3\.?000,00/);
  assert.match(await pagina.textContent('#fin-descuentos'), /800,00/);
  assert.match(await pagina.textContent('#fin-liquido'), /2\.?200,00/);
  const { nombre, libro } = await descargar(pagina, '#fin-descargar');
  assert.equal(nombre, 'Finiquito_APELLIDOS_DEMO_01_2026-03-31.xlsx');
  const hoja = libro.getWorksheet('Finiquito');
  let formulas = 0;
  hoja.eachRow((fila) => fila.eachCell((celda) => celda.formula && formulas++));
  assert.ok(formulas >= 5, 'los totales son fórmulas');
}

// --- Ronda --------------------------------------------------------------------------------------

async function anadirPersona(pagina, numero, valores) {
  if (numero > 1) await pagina.click('#mov-anadir');
  await rellenar(pagina, `mov${numero}`, { motivo: valores.motivo });
  await rellenar(pagina, `mov${numero}`, valores);
}

async function pruebaRonda(pagina) {
  await pagina.click('[data-vista=movimientos]');
  await pagina.fill('#mov-fecha', '16/03/2026');
  await pagina.locator('#mov-fecha').blur();
  await anadirPersona(pagina, 1, {
    motivo: 'Cambio de jornada',
    apellidos: 'Apellidos Demo 04',
    nombre: 'Persona 04',
    dni: '00001234Q',
    centro: 'Centro Demo 4',
    jornada: '30',
    inicio: '01/04/2026',
  });
  await anadirPersona(pagina, 2, {
    motivo: 'Cambio de centro',
    apellidos: 'Apellidos Demo 05',
    nombre: 'Persona 05',
    dni: '00001234S',
    centro: 'Centro Demo 5',
    inicio: '15/04/2026',
    certificado: 'Sí',
  });
  await anadirPersona(pagina, 3, {
    motivo: 'Prórroga',
    apellidos: HTML_HOSTIL,
    nombre: FORMULA_HOSTIL,
    dni: dniValido(1300),
    fin: '30/06/2026',
  });
  for (let numero = 4; numero <= MAX_PERSONAS; numero++) {
    await anadirPersona(pagina, numero, {
      motivo: 'Prórroga',
      apellidos: `Apellidos Demo ${numero}`,
      nombre: `Persona ${numero}`,
      dni: dniValido(2000 + numero),
      fin: '30/06/2026',
    });
  }
  assert.equal(await pagina.textContent('#mov-contador'), '10 de 10 personas');
  assert.ok(await pagina.locator('#mov-anadir').isDisabled(), 'con 10 personas no se puede añadir la 11.ª');
  await pagina.locator('#mov-anadir').dispatchEvent('click');
  assert.equal(await pagina.locator('#mov-personas article').count(), MAX_PERSONAS, 'la 11.ª se rechaza');
  assert.equal(await pagina.evaluate(() => window.__xss), undefined);
  assert.equal(
    await pagina.locator('#vista-movimientos img').count(),
    0,
    'el HTML escrito no crea elementos',
  );
  const { nombre, libro } = await descargar(pagina, '#mov-descargar');
  assert.equal(nombre, 'Ronda_2026-03-16.xlsx');
  const hoja = libro.getWorksheet('Ronda');
  assert.equal(hoja.getCell('C9').value, 'Cambio de jornada');
  assert.equal(hoja.getCell('N9').value, 30);
  assert.equal(hoja.getCell('G9').value, null, 'lo que el motivo no necesita queda vacío');
  assert.equal(hoja.getCell('Q10').value, 'CERT. DELITOS SEXUALES: Sí');
  assert.ok(hoja.getCell('X9').formula, 'la columna de aviso es una fórmula');
  assert.equal(hoja.getCell('D11').value, HTML_HOSTIL, 'el HTML se escribe como texto');
  assert.equal(hoja.getCell('E11').value, FORMULA_HOSTIL, 'una =fórmula se escribe como texto');
  assert.equal(hoja.getCell('E11').formula, undefined);
  assert.equal(hoja.getCell('D18').value, `Apellidos Demo ${MAX_PERSONAS}`);
  assert.equal(hoja.getCell('D19').value, null, 'no hay fila 11');
  assert.match(await pagina.textContent('#mov-revision'), /La letra no cuadra/);
  assert.match(await pagina.textContent('#mov-revision'), /10 movimientos/);
}

async function pruebaGuardarRonda(pagina) {
  await pagina.click('#mov-guardar');
  await pagina.waitForSelector('#mov-mensaje:not(:empty)');
  await esperarResumen(pagina, /abierto · \d+ trabajadores/);
}

async function pruebaTrabajadores(pagina) {
  await pagina.click('[data-vista=trabajadores]');
  const filas = pagina.locator('#tra-filas > tr:not(.detalle)');
  const total = await filas.count();
  assert.ok(total >= 3, 'se han guardado a las personas de la ronda con DNI válido');
  assert.equal(await pagina.locator('#tra-filas img').count(), 0, 'el nombre con HTML se ve como texto');
  assert.ok(
    (await pagina.textContent('#tra-filas')).includes(HTML_HOSTIL),
    await pagina.textContent('#tra-filas'),
  );
  await pagina.fill('#tra-buscar', 'demo 05');
  assert.equal(await filas.count(), 1);
  await pagina.fill('#tra-buscar', '');
  await pagina.locator('#tra-filas button:has-text("Ver")').first().click();
  assert.ok(!(await pagina.textContent('#tra-filas .detalle')).includes('ES88'), 'el IBAN no se guarda');
  await pagina.locator('#tra-filas button:has-text("Borrar")').first().click();
  await pagina.click('#tra-filas button:has-text("Sí, borrar")');
  await pagina.waitForFunction(
    (n) => document.querySelectorAll('#tra-filas > tr:not(.detalle)').length === n,
    total - 1,
  );
}

async function pruebaPersistencia(pagina) {
  await pagina.reload();
  await abrirPanel(pagina);
  assert.match(await resumen(pagina), /cerrado/, 'tras recargar el guardado está cerrado');
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · \d+ trabajadores/);
  await pagina.click('[data-vista=trabajadores]');
  await pagina.click('#tra-borrar-todos');
  await pagina.click('#tra-si-borrar-todos');
  await pagina.waitForSelector('#tra-vacio:not(.oculto)');
  assert.equal(await pagina.locator('#tra-borrar-todos').isDisabled(), true);
}

// --- Almacén: datos manipulados, rotos y caducados ----------------------------------------------

/** Un guardado con una persona, ya cerrado, en una página nueva. */
async function guardadoCerrado(navegador, etiqueta) {
  const pagina = await nuevaPagina(navegador, etiqueta);
  await rellenar(pagina, 'alta', ALTA);
  await crearGuardado(pagina);
  await pagina.click('#alta-guardar');
  await pagina.waitForSelector('#alta-mensaje:not(:empty)');
  await pagina.click('#btn-cerrar-sesion');
  return pagina;
}

async function pruebaDatosManipulados(navegador) {
  const pagina = await guardadoCerrado(navegador, 'manipulado');
  await pagina.evaluate((clave) => {
    const sobre = JSON.parse(localStorage.getItem(clave));
    const bytes = Uint8Array.from(atob(sobre.datos.cifrado), (c) => c.charCodeAt(0));
    bytes[bytes.length - 1] ^= 1; // un solo bit de la etiqueta de autenticación
    sobre.datos.cifrado = btoa(String.fromCharCode(...bytes));
    localStorage.setItem(clave, JSON.stringify(sobre));
  }, CLAVE_ALMACEN);
  await pagina.reload();
  await abrirGuardado(pagina);
  await pagina.waitForFunction(() =>
    /no se pueden leer/.test(document.querySelector('#sesion-mensaje').textContent),
  );
  assert.match(await resumen(pagina), /cerrado/, 'no se abre con datos alterados');
  await pagina.click('[data-vista=trabajadores]');
  assert.equal(await pagina.locator('#tra-filas > tr').count(), 0, 'no se enseña ningún dato');
  // la salida: «He olvidado la contraseña» borra y se puede empezar de nuevo
  await abrirPanel(pagina);
  await pagina.click('#btn-olvide');
  await pagina.click('#btn-si-borrar');
  await esperarResumen(pagina, /sin activar/);
  assert.equal(await leerAlmacen(pagina), null);
  await pagina.context().close();
}

async function pruebaAlmacenamientoLleno(navegador) {
  const pagina = await nuevaPagina(navegador, 'almacenamiento-lleno');
  await rellenar(pagina, 'alta', ALTA);
  await crearGuardado(pagina);
  await pagina.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('cuota llena: detalle interno');
    };
  });
  await pagina.click('#alta-guardar');
  await pagina.waitForSelector('#alta-mensaje:not(:empty)');
  const mensaje = await pagina.textContent('#alta-mensaje');
  assert.match(mensaje, /no deja guardar/);
  assert.ok(!mensaje.includes('detalle interno'), 'el mensaje no cuenta detalles del navegador');
  assert.equal(await pagina.locator('#alta-guardados option').count(), 1, 'no aparece como guardado');
  await esperarResumen(pagina, /abierto · 0 trabajadores/);
  await pagina.context().close();
}

async function pruebaJsonRoto(navegador) {
  const pagina = await nuevaPagina(navegador, 'json-roto');
  await pagina.evaluate(
    (clave) => localStorage.setItem(clave, '{"version":1,"kdf":{"algoritmo":"PBKDF2-SH'),
    CLAVE_ALMACEN,
  );
  await pagina.reload();
  await esperarResumen(pagina, /sin activar/);
  assert.equal(await pagina.locator('#alta-guardar').isEnabled(), true);
  await crearGuardado(pagina); // se puede empezar de nuevo encima del texto roto
  assert.ok(JSON.parse(await leerAlmacen(pagina)).datos);
  await pagina.context().close();
}

async function irADia(pagina, dias) {
  await pagina.clock.setSystemTime(enDias(dias));
  await pagina.reload();
}

async function pruebaCaducidadA120Dias(navegador) {
  const pagina = await guardadoCerrado(navegador, 'reloj');
  await irADia(pagina, 119);
  await esperarResumen(pagina, /cerrado/);
  assert.notEqual(await leerAlmacen(pagina), null, 'a los 119 días sigue guardado');
  await irADia(pagina, 120);
  await esperarResumen(pagina, /sin activar/);
  assert.equal(await leerAlmacen(pagina), null, 'a los 120 días se borra solo');
  assert.match(await mensajeDeSesion(pagina), /120 días/);
  assert.notEqual(
    await pagina.locator('#sesion').getAttribute('open'),
    null,
    'el aviso se ve sin abrir el panel',
  );
  await pagina.context().close();
}

async function pruebaAbrirReiniciaElPlazo(navegador) {
  const pagina = await guardadoCerrado(navegador, 'reloj-abrir');
  await irADia(pagina, 100);
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · 1 trabajador/);
  await pagina.click('#btn-cerrar-sesion');
  await irADia(pagina, 219); // 119 días desde el último uso: el guardado sigue, la persona (219 días) ya no
  await esperarResumen(pagina, /cerrado/);
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · 0 trabajadores/);
  assert.match(await mensajeDeSesion(pagina), /Se han borrado 1 trabajadores/);
  await pagina.context().close();
}

async function pruebaSinCrypto(navegador) {
  const pagina = await navegador.newPage({ acceptDownloads: true });
  pagina.on(
    'console',
    (m) => ['error', 'warning'].includes(m.type()) && problemas.push(`[sin-crypto] ${m.text()}`),
  );
  pagina.on('pageerror', (error) => problemas.push(`[sin-crypto] excepción: ${error.message}`));
  await pagina.addInitScript(() => {
    Object.defineProperty(window.crypto, 'subtle', { value: undefined });
  });
  await pagina.goto(PAGINA);
  assert.match(await resumen(pagina), /no disponible/);
  await pagina.click('#alta-guardar');
  assert.match(await pagina.textContent('#alta-mensaje'), /no permite guardar/);
  await pagina.click('#alta-descargar'); // sin guardado, todo lo demás funciona
  await pagina.waitForSelector('#alta-revision:not(:empty)');
  await pagina.close();
}

// --- Cerrar la sesión vacía lo autorrellenado ---------------------------------------------------

const textoDeLosControles = (pagina) =>
  pagina.evaluate(() =>
    [...document.querySelectorAll('input, select, textarea')].map((control) => control.value).join('|'),
  );

/** Alta: lo escrito a mano se queda al cerrar; lo traído de un trabajador guardado se vacía. */
async function comprobarAltaAlCerrar(pagina) {
  await pagina.click('#btn-cerrar-sesion');
  assert.equal(
    await pagina.locator('#alta-apellidos').inputValue(),
    'Apellidos Demo 01',
    'lo escrito a mano se queda',
  );
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · 1 trabajador/);
  await pagina.click('#alta-vaciar');
  await pagina.selectOption('#alta-guardados', '00001234S');
  assert.equal(await pagina.locator('#alta-apellidos').inputValue(), 'Apellidos Demo 01');
  await pagina.click('#btn-cerrar-sesion');
  for (const campo of ['apellidos', 'nombre', 'dni', 'nuss', 'nacimiento']) {
    assert.equal(await pagina.locator(`#alta-${campo}`).inputValue(), '', `alta: «${campo}» queda vacío`);
  }
  assert.equal(await semaforo(pagina, 'alta-dni'), 'neutro', 'el semáforo vuelve a neutro');
}

/** Finiquito: se vacían los datos del trabajador; las líneas de importes, escritas a mano, se quedan. */
async function comprobarFiniquitoAlCerrar(pagina) {
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · 1 trabajador/);
  await pagina.click('[data-vista=finiquito]');
  await pagina.selectOption('#fin-guardados', '00001234S');
  await pagina.fill('#vista-finiquito tbody tr:nth-child(1) input[aria-label^="Importe"]', '100,00');
  await pagina.click('#btn-cerrar-sesion');
  assert.equal(await pagina.locator('#fin-apellidos').inputValue(), '', 'finiquito: apellidos vacíos');
  assert.equal(await pagina.locator('#fin-dni').inputValue(), '', 'finiquito: DNI vacío');
  assert.equal(
    await pagina.locator('#vista-finiquito tbody tr:nth-child(1) input[aria-label^="Importe"]').inputValue(),
    '100,00',
    'las líneas escritas a mano se quedan',
  );
}

/** Movimientos: la persona rellenada desde el guardado queda en blanco; la que se escribió a mano, no. */
async function comprobarRondaAlCerrar(pagina) {
  await abrirGuardado(pagina);
  await esperarResumen(pagina, /abierto · 1 trabajador/);
  await pagina.click('[data-vista=movimientos]');
  const traer = '#mov-personas article:nth-child(1) select[aria-label^="Rellenar"]';
  await rellenar(pagina, 'mov1', { motivo: 'Cambio de jornada' });
  await pagina.selectOption(traer, '00001234S');
  assert.equal(await pagina.locator('#mov1-apellidos').inputValue(), 'Apellidos Demo 01');
  await anadirPersona(pagina, 2, { motivo: 'Cambio de jornada', apellidos: 'Apellidos Demo 02' });
  await pagina.click('#btn-cerrar-sesion');
  assert.equal(await pagina.locator('#mov1-motivo').inputValue(), '', 'persona 1: el motivo se quita');
  assert.equal(await pagina.locator('#mov1-apellidos').inputValue(), '', 'persona 1: sus datos ya no están');
  assert.equal(
    await pagina.locator('#mov2-apellidos').inputValue(),
    'Apellidos Demo 02',
    'persona 2: a mano, se queda',
  );
  assert.match(await pagina.textContent('#mov-personas article:nth-child(1) h3'), /^Persona 1$/);
  await rellenar(pagina, 'mov1', { motivo: 'Cambio de jornada' });
  assert.equal(
    await pagina.locator('#mov1-apellidos').inputValue(),
    '',
    'no queda nada pendiente de rellenar',
  );
}

async function pruebaCerrarVaciaAutorrellenados(navegador) {
  const pagina = await nuevaPagina(navegador, 'cerrar-sesion');
  await rellenar(pagina, 'alta', ALTA);
  await crearGuardado(pagina);
  await pagina.click('#alta-guardar');
  await pagina.waitForSelector('#alta-mensaje:not(:empty)');
  await comprobarAltaAlCerrar(pagina);
  await comprobarFiniquitoAlCerrar(pagina);
  await comprobarRondaAlCerrar(pagina);
  const todo = await textoDeLosControles(pagina);
  assert.ok(
    !todo.includes('Apellidos Demo 01') && !todo.includes('00001234S'),
    'ningún dato guardado en la página',
  );
  await pagina.context().close();
}

// --- Orden de la prueba -------------------------------------------------------------------------

async function recorridoCompleto(navegador) {
  const pagina = await nuevaPagina(navegador, 'recorrido');
  await pruebaAlta(pagina);
  await pruebaNombresAccesibles(pagina);
  await pruebaFechasLimite(pagina);
  await pruebaIdentificadores(pagina);
  await pruebaGuardado(pagina);
  await pruebaFiniquito(pagina);
  await pruebaRonda(pagina);
  await pruebaGuardarRonda(pagina);
  await pruebaTrabajadores(pagina);
  await pruebaPersistencia(pagina);
  await pagina.context().close();
}

const PRUEBAS = [
  ['recorrido completo', recorridoCompleto],
  ['cerrar la sesión vacía lo autorrellenado', pruebaCerrarVaciaAutorrellenados],
  ['datos manipulados', pruebaDatosManipulados],
  ['almacenamiento lleno o bloqueado', pruebaAlmacenamientoLleno],
  ['localStorage con JSON roto', pruebaJsonRoto],
  ['borrado a los 120 días', pruebaCaducidadA120Dias],
  ['abrir reinicia el plazo y purga trabajadores', pruebaAbrirReiniciaElPlazo],
  ['sin Web Crypto', pruebaSinCrypto],
];

async function main() {
  const navegador = await abrirNavegador({ args: ['--no-sandbox'] });
  let fallos = 0;
  try {
    for (const [nombre, prueba] of PRUEBAS) {
      try {
        await prueba(navegador);
        console.log(`ok     ${nombre}`);
      } catch (error) {
        fallos++;
        console.error(`FALLO  ${nombre}\n${error.stack}`);
      }
    }
  } finally {
    await navegador.close();
  }
  if (problemas.length > 0) {
    fallos++;
    console.error(`FALLO  errores de consola o de red:\n  ${problemas.join('\n  ')}`);
  }
  if (fallos > 0) process.exit(1);
  console.log('Prueba de pantalla correcta.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
