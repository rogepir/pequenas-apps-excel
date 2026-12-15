'use strict';

/**
 * Lo puro de la lectura completa (reglas L-01…L-06 de la ficha): qué archivos se aceptan, qué se lee de un PDF
 * y cuándo y cómo se rescata una página mal leída. Sin navegador ni motor:
 * textos de OCR de ejemplo y cajas de palabras inventadas. La pantalla (PDF real, recortes, cancelar) se prueba
 * en pantalla-pdf.prueba.js.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { cargarApp, fecha, plano, RAIZ } = require('./ayuda');
const EJEMPLOS = require('./ocr-ejemplos');

const NUEVOS = ['paginas-pdf', 'entrada-lectura', 'rescates'];

/** El núcleo de siempre más los módulos de la lectura completa, cargados en el mismo contexto. */
function cargarTodo() {
  const contexto = cargarApp();
  for (const nombre of NUEVOS) {
    const archivo = path.join(RAIZ, `apps/movimientos-de-personal/app/js/nucleo/${nombre}.js`);
    vm.runInContext(fs.readFileSync(archivo, 'utf8'), contexto, { filename: archivo });
  }
  return contexto.App;
}

const App = cargarTodo();
const { paginasPdf, entradaLectura, rescates, lecturaPaginas, clasificador } = App;
const { TIPO } = clasificador;
const HOY = fecha('16/03/2026');
const REGLAS = ['L-01', 'L-02', 'L-03', 'L-05', 'L-06'];

const archivo = (name, size = 1000, type = '') => ({ name, size, type });
const leer = (texto) => lecturaPaginas.leer(texto, HOY);
const caja = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });

// --- L-01 PDF ------------------------------------------------------------------------------------

test('L-01 PDF: se reconoce por su tipo o su extensión y se leen como mucho 10 páginas', () => {
  assert.equal(paginasPdf.esPdf(archivo('a.pdf')), true);
  assert.equal(paginasPdf.esPdf(archivo('A.PDF')), true);
  assert.equal(paginasPdf.esPdf(archivo('sin-extension', 10, 'application/pdf')), true);
  assert.equal(paginasPdf.esPdf(archivo('foto.png', 10, 'image/png')), false);
  assert.deepEqual(plano(paginasPdf.plan(2)), { leer: 2, omitidas: 0 });
  assert.deepEqual(plano(paginasPdf.plan(10)), { leer: 10, omitidas: 0 });
  assert.deepEqual(plano(paginasPdf.plan(25)), { leer: 10, omitidas: 15 });
  assert.deepEqual(plano(paginasPdf.plan(25, 4)), { leer: 4, omitidas: 21 }, 'la tanda manda si es menor');
  assert.deepEqual(plano(paginasPdf.plan(3, 0)), { leer: 0, omitidas: 3 });
});

test('L-01 PDF: cada página se pasa a imagen al doble, sin pasar del lado máximo', () => {
  assert.equal(paginasPdf.escalaDe(595, 842), 2, 'una A4 sale al doble');
  assert.equal(paginasPdf.escalaDe(842, 595), 2);
  const grande = paginasPdf.escalaDe(1190, 1684); // A3
  assert.ok(grande < 2 && 1684 * grande <= 2000.0001, 'una página grande se reduce');
  assert.ok(paginasPdf.escalaDe(10000, 10000) > 0);
});

test('L-01 PDF: más de 10 páginas se avisa, y si se leen todas no se dice nada', () => {
  assert.match(
    paginasPdf.avisoDeOmitidas('contrato.pdf', 14, 10),
    /«contrato\.pdf» tiene 14 páginas.*10 primeras/,
  );
  assert.match(paginasPdf.avisoDeOmitidas('x.pdf', 14, 3), /la tanda no admite más/);
  assert.equal(paginasPdf.avisoDeOmitidas('x.pdf', 10, 10), '');
  assert.equal(paginasPdf.avisoDeOmitidas('x.pdf', 2, 2), '');
});

// --- L-02 formatos de imagen ---------------------------------------------------------------------

test('L-02 formatos: JPG, PNG, WEBP, GIF y BMP son imágenes; un texto o un Excel no se leen', () => {
  const tipo = (nombre, mime = '') => entradaLectura.tipoDe(archivo(nombre, 10, mime));
  for (const nombre of ['a.jpg', 'a.JPEG', 'a.png', 'a.webp', 'a.gif', 'a.bmp'])
    assert.equal(tipo(nombre), entradaLectura.TIPO.IMAGEN, nombre);
  assert.equal(tipo('sin-nombre', 'image/webp'), entradaLectura.TIPO.IMAGEN);
  assert.equal(tipo('a.pdf'), entradaLectura.TIPO.PDF);
  for (const nombre of ['notas.txt', 'a.xlsx', 'a.docx', 'sin-extension'])
    assert.equal(tipo(nombre), entradaLectura.TIPO.OTRO, nombre);
  const { aceptados } = entradaLectura.admitir([archivo('notas.txt')], { archivos: 0, bytes: 0 });
  assert.match(aceptados[0].error, /solo se admiten fotos.*PDF/);
});

// --- L-03 límites por tanda ----------------------------------------------------------------------

test('L-03 límites: un archivo vacío o demasiado grande se señala con su frase y los demás se leen', () => {
  const { LIMITE } = entradaLectura;
  const { aceptados, fuera, aviso } = entradaLectura.admitir(
    [archivo('bien.png'), archivo('vacio.png', 0), archivo('enorme.png', LIMITE.BYTES_ARCHIVO + 1)],
    { archivos: 0, bytes: 0 },
  );
  assert.deepEqual(plano(aceptados.map((a) => a.error === '')), [true, false, false]);
  assert.match(aceptados[1].error, /vacío/);
  assert.match(aceptados[2].error, /demasiado grande.*30 MB/);
  assert.equal(fuera.length, 0);
  assert.equal(aviso, '');
});

test('L-03 límites: pasados 20 archivos por tanda los sobrantes se dejan fuera y se avisa', () => {
  const { LIMITE } = entradaLectura;
  const muchos = Array.from({ length: 5 }, (_, i) => archivo(`foto-${i}.png`));
  const resultado = entradaLectura.admitir(muchos, { archivos: LIMITE.ARCHIVOS - 2, bytes: 0 });
  assert.equal(resultado.aceptados.length, 2);
  assert.equal(resultado.fuera.length, 3);
  assert.match(resultado.aviso, /Solo caben 20 archivos por tanda.*dejado fuera 3/);
});

test('L-03 límites: el tamaño de toda la tanda también tiene tope', () => {
  const { LIMITE } = entradaLectura;
  const resultado = entradaLectura.admitir([archivo('a.png', 10 * 1024 * 1024)], {
    archivos: 3,
    bytes: LIMITE.BYTES_TANDA - 1024,
  });
  assert.equal(resultado.aceptados.length, 0);
  assert.match(resultado.aviso, /120 MB por tanda.*dejado fuera 1/);
});

// --- L-05 banda de la MRZ ------------------------------------------------------------------------

const pasaporteLimpio = () => leer(EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte);
// La MRZ de la tarjeta de esta foto viene con una «O» de más y su control global no cuadra: justo lo que se rescata.
const reversoEstropeado = () => leer(EJEMPLOS['caso-1-limpio']['identidad-reverso']);

test('L-05 banda MRZ: solo se pide si la MRZ de un pasaporte o de un reverso no sale limpia', () => {
  const limpio = pasaporteLimpio();
  assert.equal(limpio.tipo, TIPO.PASAPORTE);
  assert.equal(rescates.mrzLimpia(limpio.mrz), true);
  assert.equal(rescates.planDe(limpio).banda, false);

  const reverso = reversoEstropeado();
  assert.equal(reverso.tipo, TIPO.REVERSO);
  assert.equal(rescates.mrzLimpia(reverso.mrz), false);
  assert.equal(rescates.planDe(reverso).banda, true, 'un control que no cuadra la pide');
  assert.equal(rescates.planDe({ ...reverso, mrz: null }).banda, true, 'una MRZ ilegible la pide');

  const anverso = leer(EJEMPLOS['caso-1-limpio']['identidad-anverso']);
  assert.equal(anverso.tipo, TIPO.ANVERSO);
  assert.equal(rescates.planDe(anverso).banda, false, 'el anverso no lleva MRZ: no se busca');
  assert.equal(rescates.planDe(leer(EJEMPLOS['caso-1-limpio'].banco)).banda, false);
});

test('L-05 banda MRZ: es la franja de abajo, ampliada al doble y sin pasar del ancho máximo', () => {
  const banda = rescates.bandaDeMrz(1000, 1300);
  assert.deepEqual(plano(banda), { x: 0, y: 780, ancho: 1000, alto: 520 });
  assert.equal(rescates.escalaDe(banda), 2);
  assert.ok(rescates.escalaDe({ ancho: 6000, alto: 600 }) < 1, 'un recorte enorme no se amplía');
});

test('L-05 banda MRZ: se queda con la lectura que cuadra en más controles y nunca con una peor', () => {
  const peor = plano({ ...pasaporteLimpio(), mrz: null });
  const arreglada = rescates.conBanda(peor, EJEMPLOS['caso-5-pasaporte-caducado'].pasaporte, HOY);
  assert.equal(rescates.mrzLimpia(arreglada.mrz), true, 'la banda releída aporta la MRZ');
  assert.equal(arreglada.tipo, TIPO.PASAPORTE, 'el resto de la lectura no cambia');
  assert.deepEqual(plano(arreglada.visual), plano(peor.visual));
  const intacta = pasaporteLimpio();
  assert.equal(rescates.conBanda(intacta, 'ruido sin MRZ', HOY), intacta, 'una banda peor no pisa la buena');
  assert.equal(rescates.conBanda(peor, 'ruido sin MRZ', HOY), peor);
});

// --- L-06 franjas --------------------------------------------------------------------------------

test('L-06 franjas: solo se piden si falta el IBAN (banco), el domicilio (reverso) o el NUSS (Seguridad Social)', () => {
  const banco = leer(EJEMPLOS['caso-1-limpio'].banco);
  const bancoSinIban = plano({ ...banco, visual: { ...banco.visual, iban: '' } });
  assert.deepEqual(plano(rescates.planDe(banco).franjas), []);
  assert.deepEqual(plano(rescates.planDe(bancoSinIban).franjas), ['iban']);

  const reverso = reversoEstropeado();
  assert.deepEqual(plano(rescates.planDe({ ...reverso, visual: {} }).franjas), ['domicilio']);

  const social = leer(EJEMPLOS['caso-1-limpio']['seguridad-social']);
  assert.deepEqual(plano(rescates.planDe(social).franjas), []);
  assert.deepEqual(plano(rescates.planDe({ ...social, visual: {} }).franjas), ['nuss']);

  const anverso = leer(EJEMPLOS['caso-1-limpio']['identidad-anverso']);
  assert.deepEqual(
    plano(rescates.planDe({ ...anverso, visual: {} }).franjas),
    [],
    'el anverso no aporta domicilio',
  );
});

test('L-06 franjas: son 4, de arriba abajo, con solape y cubriendo toda la página', () => {
  const franjas = rescates.franjasDe(1000, 1200);
  assert.equal(franjas.length, 4);
  assert.equal(franjas[0].y, 0);
  assert.equal(franjas.at(-1).y + franjas.at(-1).alto, 1200);
  for (let i = 1; i < franjas.length; i++) {
    const anterior = franjas[i - 1];
    assert.ok(franjas[i].y < anterior.y + anterior.alto, `la franja ${i + 1} se solapa con la anterior`);
    assert.ok(franjas[i].y > anterior.y);
  }
  assert.ok(franjas.every((franja) => franja.ancho === 1000));
});

test('L-06 franjas: una caja leída en una franja ampliada vuelve a las coordenadas de la página', () => {
  const franja = { x: 0, y: 300, ancho: 1000, alto: 400 };
  assert.deepEqual(plano(rescates.enPagina(caja(200, 100, 600, 160), franja, 2)), caja(100, 350, 300, 380));
});

test('L-06 franjas: el dato que faltaba se toma de la relectura; lo que ya estaba y lo no comprobado, no', () => {
  const banco = leer(EJEMPLOS['caso-1-limpio'].banco);
  const sinIban = plano({
    ...banco,
    visual: { ...banco.visual, iban: '' },
    descartados: { iban: 'ES00 1111' },
  });
  const texto = EJEMPLOS['caso-1-limpio'].banco;
  const arreglada = rescates.conFranjas(sinIban, texto, HOY);
  assert.equal(arreglada.visual.iban, 'ES43 9999 0001 4199 8698 7973');
  assert.equal('iban' in arreglada.descartados, false, 'ya no es un dato descartado');
  assert.equal(sinIban.visual.iban, '', 'no se modifica la lectura original');

  assert.equal(
    rescates.conFranjas(sinIban, 'solo ruido', HOY),
    sinIban,
    'una relectura sin sentido no cambia nada',
  );
  const deOtroTipo = EJEMPLOS['caso-1-limpio']['seguridad-social'];
  assert.equal(
    rescates.conFranjas(sinIban, deOtroTipo, HOY),
    sinIban,
    'una página de otro tipo no aporta datos',
  );
});

test('L-06 franjas: lo rescatado lleva su caja en la página una vez pasadas las palabras de la franja', () => {
  const texto = EJEMPLOS['caso-1-limpio'].banco;
  const banco = leer(texto);
  const sinIban = plano({ ...banco, visual: { ...banco.visual, iban: '' }, cajas: {} });
  const franja = { x: 0, y: 500, ancho: 1000, alto: 300 };
  // La franja ampliada ×2 con el IBAN en su segunda línea: cada grupo de 4 cifras es una palabra con su caja.
  const grupos = 'ES43 9999 0001 4199 8698 7973'.split(' ');
  const palabras = grupos.map((grupo, i) => ({
    texto: grupo,
    caja: rescates.enPagina(caja(40 + i * 100, 120, 120 + i * 100, 150), franja, 2),
  }));
  const rescatada = rescates.conFranjas(sinIban, texto, HOY);
  const cajas = plano(App.cajas.deLaPagina(palabras, rescatada));
  assert.deepEqual(
    cajas.iban,
    caja(20, 560, 310, 575),
    'la caja abarca los seis grupos, en píxeles de la página',
  );
});

test('L-06 franjas: un IBAN relleno con letras que no lo comprueba no se acepta (O-01 también en los rescates)', () => {
  const banco = leer(EJEMPLOS['caso-1-limpio'].banco);
  const sinIban = plano({ ...banco, visual: { ...banco.visual, iban: '' } });
  const malo = EJEMPLOS['caso-1-limpio'].banco.replace(
    'ES43 9999 0001 4199 8698 7973',
    'ES43 9999 0001 4199 8698 7974',
  );
  assert.equal(rescates.conFranjas(sinIban, malo, HOY).visual.iban, '');
});

// --- Cobertura -----------------------------------------------------------------------------------

test('cada regla de lectura completa que se prueba aquí tiene una prueba con su nombre', () => {
  const texto = fs.readFileSync(__filename, 'utf8');
  for (const regla of REGLAS)
    assert.ok(new RegExp(`^test\\('${regla} `, 'm').test(texto), `falta una prueba para ${regla}`);
});
