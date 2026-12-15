'use strict';

/**
 * Genera, con el propio código de la app, lo que depende de la tarifa de demo:
 *   datos/tarifa.js                        la tarifa que carga la app al abrirla
 *   demo/activacion_ejemplo_demo.xlsx      Excel de «Activació de producte» (una ronda de 5 productos)
 *   demo/escandall_ejemplo_demo.xlsx       Excel interno de un escandall de ejemplo
 *
 * Desde la carpeta de la app (antes hay que haber generado demo/tarifa_compras_demo.xlsx con generar_tarifa_demo.py):
 *   node herramientas/generar-demo.js
 *
 * Carga los módulos de modulos/ en un contexto de Node (sin navegador) y SheetJS de lib/.
 * datos/tarifa.js sale en una sola línea larga: pasar prettier por el archivo si se quiere formateado.
 * Los Excels llevan «Demo» como autor y una fecha fija, para que dos ejecuciones den el mismo contenido.
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.resolve(__dirname, '..');
const XLSX = require(path.join(RAIZ, 'lib', 'xlsx.full.min.js'));

const FECHA_IMPORTACION = '2026-12-14T09:00:00';
const HOY = '2026-12-14';
const FECHA_ARCHIVO = '2026-12-14T09:00:00Z';
const CENTRO = 'DEMO-02';
const MODULOS = [
  'limites-reglas',
  'calculo-reglas',
  'unidades-reglas',
  'tiquet-reglas',
  'tarifa-reglas',
  'zip-minimo',
  'xlsx-escritura',
  'excel-interno',
  'activacio-reglas',
  'activacio-excel',
];

// (proveedor, artículo, inicio, fin, acción) de la ronda de activación
const RONDA = [
  ['PRV-A', 'ART-0001', '2026-12-01', '', 'INCLUIR'],
  ['PRV-A', 'ART-0003', '2026-12-01', '2026-12-31', 'INCLUIR'],
  ['PRV-B', 'ART-0017', '2026-11-16', '', 'INCLUIR'],
  ['PRV-B', 'ART-0031', '2026-12-15', '', 'EXCLUIR'],
  ['PRV-E', 'ART-0080', '2026-12-01', '2026-12-20', 'EXCLUIR'],
];

// (proveedor, artículo, cantidad, es_material, unidad si es un millar) del escandall de ejemplo
const LINEAS = [
  ['PRV-C', 'ART-0039', 80, false],
  ['PRV-A', 'ART-0003', 1.2, false],
  ['PRV-D', 'ART-0057', 1.2, false],
  ['PRV-A', 'ART-0007', 6, false],
  ['PRV-H', 'ART-0119', 2, false],
  ['PRV-H', 'ART-0121', 40, false],
  ['PRV-E', 'ART-0083', 1, false],
  ['PRV-F', 'ART-0091', 40, false],
  ['PRV-F', 'ART-0096', 24, false],
  ['PRV-G', 'ART-0105', 200, true, 'Unitats'],
  ['PRV-G', 'ART-0103', 100, true, 'Unitats'],
  ['PRV-G', 'ART-0104', 80, true, 'Unitats'],
];

function cargarModulos() {
  const ctx = vm.createContext({ Uint8Array, TextEncoder, TextDecoder, console });
  ctx.window = ctx;
  ctx.XLSX_DEMANDA = {}; // activacio-excel.js lo pide al cargarse; aquí SheetJS se pasa a mano
  for (const nombre of MODULOS) {
    const archivo = path.join(RAIZ, 'modulos', `${nombre}.js`);
    vm.runInContext(fs.readFileSync(archivo, 'utf8'), ctx, { filename: archivo });
  }
  return ctx;
}

function datosDeTarifa(app) {
  const archivo = path.join(RAIZ, 'demo', 'tarifa_compras_demo.xlsx');
  const bytes = new Uint8Array(fs.readFileSync(archivo));
  const { res } = app.TARIFA.importar(XLSX, bytes);
  return app.TARIFA.sanear(app.TARIFA.aDatos(res, path.basename(archivo), FECHA_IMPORTACION));
}

function producto(bd, codProveedor, codArticulo) {
  const p = bd.buscarProductos(codProveedor, '', 1000).find((x) => x.cod_articulo === codArticulo);
  if (!p) throw new Error(`No está ${codProveedor} ${codArticulo} en la tarifa de demo`);
  return p;
}

function escandall(app, bd) {
  const lineas = LINEAS.map(([prov, art, cantidad, material, etiqueta]) => {
    const p = producto(bd, prov, art);
    const opcion = etiqueta ? app.UNI.porEtiqueta('MILLAR', etiqueta) : null;
    return {
      descripcion: p.articulo,
      cantidad,
      precio_unitario: opcion ? app.UNI.precio(opcion, p.precio) : p.precio,
      um: opcion ? opcion.um : p.um,
      es_material: material,
      cod_proveedor: p.cod_proveedor,
      cod_articulo: p.cod_articulo,
      nombre_tiquet: '',
      visible_tiquet: true,
    };
  });
  return {
    cliente: 'Cliente demo A',
    evento: 'Pica-pica de bienvenida',
    fecha: '2026-12-18',
    pax: 40,
    horas_mano_obra: 6,
    lineas,
  };
}

function rondaDeActivacion(app, bd) {
  let ronda = app.ACT.rondaVacia();
  for (const [prov, art, inicio, fin, accion] of RONDA) {
    const r = app.ACT.anadir(ronda, {
      producto: producto(bd, prov, art),
      fecha_inicio: inicio,
      fecha_fin: fin,
      accion,
    });
    if (!r.ok) throw new Error(r.motivos.map((m) => m.texto).join(' '));
    ronda = r.ronda;
  }
  return ronda;
}

// SheetJS escribe su nombre como autor: el libro de demo lleva «Demo» y una fecha fija.
function conAutorDemo() {
  const utils = {
    ...XLSX.utils,
    book_new() {
      const libro = XLSX.utils.book_new();
      libro.Props = { Author: 'Demo', LastAuthor: 'Demo', CreatedDate: new Date(FECHA_ARCHIVO) };
      return libro;
    },
  };
  return { ...XLSX, utils };
}

function main() {
  const app = cargarModulos();
  const datos = datosDeTarifa(app);
  fs.mkdirSync(path.join(RAIZ, 'datos'), { recursive: true });
  fs.writeFileSync(path.join(RAIZ, 'datos', 'tarifa.js'), app.TARIFA.textoJs(datos));
  console.log(`datos/tarifa.js: ${datos.prod.length} productos, ${datos.prov.length} proveedores`);

  const bd = app.TARIFA.crearBD(datos);
  const activacion = app.ACT.generar(rondaDeActivacion(app, bd), CENTRO, HOY);
  if (!activacion.ok) throw new Error(activacion.motivos.map((m) => m.texto).join(' '));
  const libro = app.ACX.construir(conAutorDemo(), activacion);
  if (!libro.ok) throw new Error(libro.motivos.map((m) => m.texto).join(' '));
  fs.writeFileSync(path.join(RAIZ, 'demo', 'activacion_ejemplo_demo.xlsx'), libro.bytes);
  console.log(
    `demo/activacion_ejemplo_demo.xlsx: ${activacion.n} productos (archivo propuesto: ${libro.archivo})`,
  );

  const esc = escandall(app, bd);
  const hoja = app.EXC.hoja(esc, app.CALC.calcular(esc, { tarifa_mano_obra: 25, beneficio: 0.2 }), null);
  fs.writeFileSync(path.join(RAIZ, 'demo', 'escandall_ejemplo_demo.xlsx'), app.XLSXW.crear(hoja));
  console.log(`demo/escandall_ejemplo_demo.xlsx: ${esc.lineas.length} líneas`);
}

main();
