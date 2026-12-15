/* Pruebas de seguridad y robustez de escandalls.
   Cada prueba fija un fallo que se encontró metiendo archivos hostiles en la app.
   Se escriben sin barras invertidas: los saltos de línea y los caracteres raros se construyen con String.fromCharCode. */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual;
  var NL = String.fromCharCode(10),
    TAB = String.fromCharCode(9),
    CR = String.fromCharCode(13),
    BS = String.fromCharCode(92);
  var ZW = String.fromCharCode(0x200b),
    BOM = String.fromCharCode(0xfeff),
    CTL = String.fromCharCode(1),
    RLO = String.fromCharCode(0x202e);
  var SUELTO = String.fromCharCode(0xd83d);

  function lanza(f) {
    try {
      f();
    } catch (e) {
      return String(e && e.message);
    }
    return null;
  }
  function rep(t, n) {
    return new Array(n + 1).join(t);
  }
  function pres(o) {
    return Object.assign(
      {
        client: 'C',
        esdeveniment: 'E',
        data: '01/01/2026',
        pax: 10,
        hores_ma_obra: 1,
        linies: [{ descripcio: 'Pa', quantitat: 1, preu_unitari: 2, um: 'KG', es_material: false }],
      },
      o || {},
    );
  }
  function fila(cp, p, ca, a, precio, um, fecha) {
    return [
      cp,
      p,
      ca,
      a,
      '',
      '',
      fecha === undefined ? '2026-01-01' : fecha,
      '',
      precio,
      um === undefined ? 'KG' : um,
    ];
  }
  var CAB = [
    'COD_PROVEEDOR',
    'PROVEEDOR',
    'COD_ARTICULO',
    'ARTICULO',
    'COD_ART_PROV',
    'ARTICULO_PROV',
    'FECHA_DESDE',
    'FECHA_HASTA',
    'PRECIO',
    'UM',
  ];
  function tarifa(filas) {
    return TARIFA.desdeFilas([CAB].concat(filas));
  }
  function almFalso(inicial, lleno) {
    var d = { historial: inicial };
    return {
      d: d,
      leer: function (k, def) {
        return k in d ? d[k] : def;
      },
      escribir: function (k, v) {
        if (lleno) return false;
        d[k] = JSON.parse(JSON.stringify(v));
        return true;
      },
    };
  }
  function item(id, guardat, cliente) {
    return { id: id, guardat: guardat, datos: pres({ client: cliente || 'C' + id, guardat: guardat }) };
  }

  /* ================= el .json de un presupuesto ================= */
  P(
    '.json: lo que no es un presupuesto (lista, texto, número, null, otro JSON, copia del historial) se rechaza con un mensaje, no se abre vacío',
    function () {
      [[], 'hola', 42, null, true, { foo: 1, bar: 2 }, { app: 'escandalls', historial: [] }].forEach(
        function (x, i) {
          eq(
            typeof lanza(function () {
              ALM.desDeDict(x);
            }),
            'string',
            'caso ' + i + ' debía rechazarse',
          );
        },
      );
      eq(
        /historial/i.test(
          lanza(function () {
            ALM.desDeDict({ app: 'escandalls', historial: [] });
          }),
        ),
        true,
        'la copia del historial dice qué es',
      );
      eq(ALM.desDeDict({}).lineas, [], '«{}» se sigue abriendo como presupuesto vacío');
    },
  );
  P(
    '.json: las líneas han de ser una lista de objetos (un objeto, texto, null o lista dentro de «linies» se rechaza) y hay tope de 500',
    function () {
      [{ a: 1 }, 'x', 5].forEach(function (l) {
        eq(
          typeof lanza(function () {
            ALM.desDeDict(pres({ linies: l }));
          }),
          'string',
          'linies=' + JSON.stringify(l),
        );
      });
      [null, [], 'x', 7].forEach(function (l) {
        eq(
          typeof lanza(function () {
            ALM.desDeDict(pres({ linies: [l] }));
          }),
          'string',
          'una línea=' + JSON.stringify(l),
        );
      });
      var linea = { descripcio: 'X', quantitat: 1, preu_unitari: 1 };
      eq(
        ALM.desDeDict(
          pres({
            linies: rep('x', 500)
              .split('')
              .map(function () {
                return linea;
              }),
          }),
        ).lineas.length,
        500,
      );
      eq(
        typeof lanza(function () {
          ALM.desDeDict(
            pres({
              linies: rep('x', 501)
                .split('')
                .map(function () {
                  return linea;
                }),
            }),
          );
        }),
        'string',
        '501 líneas',
      );
    },
  );
  P(
    '.json: un número ilegible, infinito o fuera de rango da error claro (no «NaN», no un total absurdo)',
    function () {
      [
        { pax: '1e999' },
        { pax: 1e300 },
        { pax: 'abc' },
        { pax: {} },
        { pax: true },
        { hores_ma_obra: 1e12 },
        { pax: 99999999 },
      ].forEach(function (c, i) {
        eq(
          typeof lanza(function () {
            ALM.desDeDict(pres(c));
          }),
          'string',
          'campo ' + i + ' ' + JSON.stringify(c),
        );
      });
      [
        { quantitat: 1e300 },
        { quantitat: 'x' },
        { preu_unitari: 1e300 },
        { preu_unitari: '1e999' },
        { quantitat: [1] },
      ].forEach(function (c, i) {
        eq(
          typeof lanza(function () {
            ALM.desDeDict(pres({ linies: [Object.assign({ descripcio: 'X' }, c)] }));
          }),
          'string',
          'línea ' + i + ' ' + JSON.stringify(c),
        );
      });
      var e = ALM.desDeDict(
        pres({
          pax: '12',
          hores_ma_obra: '3.5',
          linies: [{ descripcio: 'X', quantitat: '2', preu_unitari: '1.5' }],
        }),
      );
      eq(
        [e.pax, e.horas_mano_obra, e.lineas[0].cantidad, e.lineas[0].precio_unitario],
        [12, 3.5, 2, 1.5],
        'los números guardados como texto siguen abriéndose',
      );
    },
  );
  P('.json: «false» escrito como texto NO es verdadero, y un valor que no es sí/no da error', function () {
    var l = ALM.desDeDict(
      pres({
        linies: [
          { descripcio: 'X', es_material: 'false', visible_tiquet: 'false' },
          { descripcio: 'Y', es_material: 'true', visible_tiquet: 0 },
          { descripcio: 'Z' },
        ],
      }),
    ).lineas;
    eq(
      [l[0].es_material, l[0].visible_tiquet, l[1].es_material, l[1].visible_tiquet, l[2].visible_tiquet],
      [false, false, true, false, true],
    );
    eq(
      typeof lanza(function () {
        ALM.desDeDict(pres({ linies: [{ descripcio: 'X', es_material: 'quizá' }] }));
      }),
      'string',
    );
  });
  P(
    '.json: los textos se limpian (sin invisibles ni saltos), se recortan a 120 con aviso y no pueden ser listas ni objetos',
    function () {
      var av = [],
        e = ALM.desDeDict(
          pres({
            client: rep('A', 5000),
            esdeveniment: 'Gala' + ZW + BOM + CTL + RLO + NL + 'dos' + TAB + 'x',
          }),
          av,
        );
      eq([e.cliente.length, e.evento], [120, 'Gala dos x'], 'recorta y limpia');
      eq(av.length, 1, 'avisa de lo recortado');
      eq(
        typeof lanza(function () {
          ALM.desDeDict(pres({ client: { a: 1 } }));
        }),
        'string',
        'objeto como texto',
      );
      eq(
        typeof lanza(function () {
          ALM.desDeDict(pres({ client: ['a'] }));
        }),
        'string',
        'lista como texto',
      );
      var raro = ALM.desDeDict(pres({ client: 'ab' + SUELTO + 'cd' })).cliente;
      eq(raro.indexOf(SUELTO), -1, 'un emoji partido no se guarda: se cambia por el carácter de sustitución');
    },
  );
  P(
    '.json: el texto del archivo: vacío, BOM, JSON roto, más de 2 MB y anidado 100.000 niveles dan mensaje en catalán sin colgarse',
    function () {
      eq(
        typeof lanza(function () {
          ALM.desdeTexto('');
        }),
        'string',
        'vacío',
      );
      eq(
        typeof lanza(function () {
          ALM.desdeTexto('{"client": "x",');
        }),
        'string',
        'roto',
      );
      eq(
        typeof lanza(function () {
          ALM.desdeTexto(rep('x', 2 * 1024 * 1024 + 10));
        }),
        'string',
        'grande',
      );
      var m = lanza(function () {
        ALM.desdeTexto(rep('[', 100000) + rep(']', 100000));
      });
      eq(typeof m, 'string', 'profundo');
      eq(
        /RangeError|Maximum call stack|Unexpected|JSON\./.test(m),
        false,
        'el mensaje no es el de la librería: ' + m,
      );
      eq(ALM.desdeTexto(BOM + JSON.stringify(pres())).cliente, 'C', 'el BOM del bloc de notas no estorba');
    },
  );
  P('.json: una clave «__proto__» en el archivo no cambia nada en los objetos de la app', function () {
    var e = ALM.desdeTexto(
      '{"client":"x","__proto__":{"pax":99,"polluted":1},"linies":[{"descripcio":"Y","__proto__":{"quantitat":9}}]}',
    );
    eq([e.pax, e.lineas[0].cantidad, {}.polluted, {}.quantitat], [0, 0, undefined, undefined]);
  });
  P('nombre de archivo: sin rutas, sin control, con tope y nunca vacío', function () {
    var n = ALM.nombreSeguro('..' + BS + '..' + BS + 'Windows' + BS + 'x' + NL + CTL + ':*?"<>|');
    eq(/[\\/:*?"<>|]/.test(n) || n.indexOf(NL) > -1 || n.indexOf(CTL) > -1, false, 'queda: ' + n);
    eq(ALM.nombreSeguro(rep('Ñ', 5000)).length <= 80, true);
    eq(ALM.nombreSeguro('   ...   '), 'Escandall');
    eq(ALM.nombreSeguro(ZW), 'Escandall');
  });

  /* ================= el Excel de tarifas ================= */
  P(
    'tarifa: el precio solo vale si es un número decimal creíble; «0x10», negativos, infinitos y 1e308 valen 0 y se cuentan',
    function () {
      var c = function (v) {
        var r = TARIFA.leerPrecio(v);
        return r.valor + '|' + r.caso;
      };
      eq(
        [c(1.5), c('1.50'), c(' 2 '), c('1e3'), c(0), c(''), c(null)],
        ['1.5|ok', '1.5|ok', '2|ok', '1000|ok', '0|ok', '0|vacio', '0|vacio'],
      );
      eq(
        [
          c('0x10'),
          c('abc'),
          c('1.2.3'),
          c('Infinity'),
          c('NaN'),
          c('-3'),
          c(-3),
          c(1e308),
          c(1e15),
          c('1e400'),
        ],
        [
          '0|ilegible',
          '0|ilegible',
          '0|ilegible',
          '0|ilegible',
          '0|ilegible',
          '0|negativo',
          '0|negativo',
          '0|alto',
          '0|alto',
          '0|ilegible',
        ],
      );
      eq(
        [c({ error: '#N/A' }), c({ error: '#DIV/0!' }), c({ sinvalor: true })],
        ['0|error', '0|error', '0|sinvalor'],
      );
    },
  );
  P(
    'tarifa: un precio denormal (5e-324) no es un precio: vale 0 y SE CUENTA, para que no salga gratis sin avisar',
    function () {
      var c = function (v) {
        var r = TARIFA.leerPrecio(v);
        return r.valor + '|' + r.caso;
      };
      // Entraba como precio válido: se veía 0,00 € y facturaba cero, pero no contaba como «sense preu»,
      // así que el producto parecía tener precio. Ahora cuenta como ilegible, que sí avisa.
      eq([c(5e-324), c(1e-7), c(Number.MIN_VALUE)], ['0|ilegible', '0|ilegible', '0|ilegible']);
      // Y el suelo no se come ningún precio de verdad: el más barato por gramo que pueda haber sigue entrando.
      eq([c(1e-6), c(0.001), c(0.002), c(0.01)], ['0.000001|ok', '0.001|ok', '0.002|ok', '0.01|ok']);
    },
  );
  P(
    'tarifa: las filas TOTAL / SUBTOTAL / SUMA / RESUMEN no son productos (un producto que se llama «Total…» sí lo es)',
    function () {
      var r = tarifa([
        fila('P1', 'Prov', 'A1', 'Pa', 1),
        fila('TOTAL', 'x', 'A2', 'Suma', 99),
        fila('P1', 'Prov', 'SUBTOTAL', 'x', 5),
        fila('P1', 'Prov', 'suma', 'x', 5),
        fila('P1', 'Prov', 'A3', 'Total Iogurt natural', 2),
        fila('Resumen', 'x', 'A4', 'x', 7),
      ]);
      eq(
        r.productos.map(function (p) {
          return p.cod_articulo;
        }),
        ['A1', 'A3'],
      );
      eq([r.resumen.totales, r.resumen.filas_leidas], [4, 2]);
    },
  );
  P(
    'tarifa: un código «__proto__», «constructor» o «toString» es un código más y no rompe la base de búsqueda',
    function () {
      var r = tarifa([
        fila('__proto__', 'Prov uno', 'constructor', 'Pa', 1.5),
        fila('toString', 'Prov dos', '__proto__', 'Sal', 2),
        fila('hasOwnProperty', 'Prov tres', 'valueOf', 'Oli', 3),
      ]);
      eq(r.productos.length, 3);
      var bd = TARIFA.crearBD(TARIFA.aDatos(r, 'x', '2026-01-01T00:00:00'));
      eq(
        [
          bd.buscarProductos('__proto__', '').map(function (p) {
            return p.cod_articulo;
          }),
          bd.buscarArticulos('sal', 5)[0].cod_articulo,
          bd.buscarProductos('constructor', '').length,
        ],
        [['constructor'], '__proto__', 0],
      );
    },
  );
  P(
    'tarifa: un espacio invisible en el nombre o código no parte al proveedor en dos ni se cuela en el nombre',
    function () {
      var r = tarifa([
        fila('P1', 'Prov', 'A1', 'Pa', 1),
        fila('P1' + ZW, 'Prov' + ZW, 'A2', 'Sal' + CTL + 'x', 2),
        fila('P1', 'Prov' + BOM, 'A3', 'Oli' + NL + 'fi', 3),
      ]);
      eq(
        [
          r.proveedores.length,
          r.productos.map(function (p) {
            return p.articulo;
          }),
        ],
        [1, ['Pa', 'Salx', 'Oli fi']],
      );
    },
  );
  P(
    'tarifa: nombres de 5.000 letras se recortan (y se cuentan), un emoji partido no queda suelto y el texto se queda como texto',
    function () {
      var r = tarifa([
        fila('P1', 'Prov', 'A1', rep('Ñ', 5000), 1, rep('K', 300)),
        fila('P1', 'Prov', 'A2', rep('a', 199) + String.fromCharCode(0xd83d, 0xde00), 1),
        fila('P1', 'Prov', 'A3', '<script>alert(1)</script>', 1),
        fila('P1', 'Prov', 'A4', '=1+1', 1),
      ]);
      var p = r.productos;
      eq(
        [
          p[0].articulo.length,
          p[0].um.length,
          p[1].articulo.length <= 200,
          p[1].articulo.indexOf(SUELTO),
          p[2].articulo,
          p[3].articulo,
        ],
        [200, 20, true, -1, '<script>alert(1)</script>', '=1+1'],
      );
      eq(r.resumen.recortados >= 2, true);
    },
  );
  P(
    'tarifa: el resumen cuenta lo que se ha dejado de leer (filas sin código, sin proveedor, (blank), precios ilegibles)',
    function () {
      var r = tarifa([
        fila('', 'Prov', 'A1', 'x', 1),
        fila('P1', '(blank)', 'A2', 'x', 1),
        fila('P1', 'Prov', '', 'x', 1),
        fila('P1', 'Prov', 'A5', 'Pa', 'abc'),
        fila('P1', 'Prov', 'A6', 'Sal', -4),
        fila('P1', 'Prov', 'A7', 'Oli', 2),
      ]);
      eq(
        [r.resumen.descartadas, r.resumen.casos_precio, r.productos.length, r.resumen.precio_cero],
        [3, { ilegible: 1, negativo: 1 }, 3, 2],
      );
    },
  );
  P(
    'tarifa: una tarifa buena pasa por validar() y sanear() sin cambiar ni un nombre ni un precio; una mala se rechaza o se corrige',
    function () {
      var buena = TARIFA.aDatos(
        tarifa([
          fila('P1', 'Prov uno', 'A1', 'Pa de pagès', 1.37),
          fila('P1', 'Prov uno', 'A2', 'Sal', 0),
          fila('P2', 'Prov dos', 'A1', 'Pa de pagès', 4312.5, 'UN', '2026-02-03'),
        ]),
        'tarifa.xlsx',
        '2026-03-04T05:06:07',
      );
      eq(TARIFA.validar(buena), true);
      eq(TARIFA.sanear(buena), buena, 'sanear no cambia una tarifa buena');
      var mala = JSON.parse(JSON.stringify(buena));
      mala.prod[0][3] = 'x';
      eq(TARIFA.validar(mala), false, 'precio de texto');
      mala = JSON.parse(JSON.stringify(buena));
      mala.prod[0][0] = 9;
      eq(TARIFA.validar(mala), false, 'proveedor que no existe');
      var rara = JSON.parse(JSON.stringify(buena));
      rara.prod[0][3] = -5;
      rara.prod[1][3] = 1e300;
      rara.prod[2][5] = '<b>';
      rara.prod[0][2] = ZW + 'Pa' + CTL;
      var s = TARIFA.sanear(rara);
      eq([s.prod[0][3], s.prod[1][3], s.prod[2][5], s.prod[0][2], s.meta.precio_cero], [0, 0, '', 'Pa', 2]);
    },
  );

  /* ================= el .xlsx antes de abrirlo ================= */
  function zipFalso(tamEntrada, partes) {
    var b = new Uint8Array(4 + 46 * partes + 22),
      v = new DataView(b.buffer);
    b.set([0x50, 0x4b, 0x03, 0x04], 0);
    for (var i = 0; i < partes; i++) {
      var o = 4 + 46 * i;
      v.setUint32(o, 0x02014b50, true);
      v.setUint32(o + 24, tamEntrada, true);
    }
    var e = 4 + 46 * partes;
    v.setUint32(e, 0x06054b50, true);
    v.setUint16(e + 8, partes, true);
    v.setUint16(e + 10, partes, true);
    v.setUint32(e + 12, 46 * partes, true);
    v.setUint32(e + 16, 4, true);
    return b;
  }
  P(
    'xlsx: 0 bytes, una imagen, un Excel antiguo, un zip cortado, una bomba (150 MB descomprimidos en 400 bytes) y 20.000 partes se rechazan antes de abrirlos',
    function () {
      var no = function (b) {
        return lanza(function () {
          LIM.comprovaXlsx(b);
        });
      };
      eq(typeof no(new Uint8Array(0)), 'string', 'vacío');
      eq(
        typeof no(
          new Uint8Array([
            0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1,
          ]),
        ),
        'string',
        'png',
      );
      eq(
        /\.xls|contrasenya/.test(
          no(
            new Uint8Array([
              0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
            ]),
          ),
        ),
        true,
        'OLE',
      );
      eq(typeof no(zipFalso(1000, 1).slice(0, 40)), 'string', 'cortado');
      eq(typeof no(zipFalso(150 * 1024 * 1024, 1)), 'string', 'bomba');
      eq(typeof no(zipFalso(100, 20000)), 'string', '20.000 partes');
      eq(no(zipFalso(1000, 3)), null, 'un zip normal pasa');
      var z = ZIP.crear([{ nombre: 'a.txt', datos: new TextEncoder().encode('hola') }]);
      eq(no(z), null, 'el zip que escribe la propia app pasa');
    },
  );

  /* ================= historial del navegador ================= */
  P(
    'historial: lo corrupto o con otra forma se descarta SIN perder lo bueno y no vuelve a salir como bueno',
    function () {
      var a = almFalso([
        item('a1', '2026-01-01T10:00:00'),
        null,
        5,
        'x',
        [],
        { id: 'm1', guardat: '2026-01-02T00:00:00', datos: { linies: 'no' } },
        { id: 'm2', datos: pres() },
        { id: 'm3', guardat: '2026-01-02T00:00:00', datos: pres({ pax: 1e300 }) },
        item('a2', '2026-02-01T10:00:00'),
      ]);
      var H = HIST.crear(a);
      eq(
        H.listar().map(function (x) {
          return x.id;
        }),
        ['a2', 'a1'],
        'solo los buenos, el más nuevo primero',
      );
      eq(H.limpiar(), 7, 'dice cuántos ha quitado');
      eq(
        a.d.historial.map(function (x) {
          return x.id;
        }),
        ['a2', 'a1'],
        'lo guardado ya solo tiene lo bueno',
      );
      eq(H.limpiar(), 0, 'la segunda vez no hay nada que quitar');
      eq(
        HIST.crear(almFalso({ no: 'es lista' })).listar(),
        [],
        'si no es una lista, no hay historial (y no falla)',
      );
    },
  );
  P(
    'historial: con el navegador lleno, guardar no pierde nada, lo dice y devuelve «no guardado»',
    function () {
      var a = almFalso([item('a1', '2026-01-01T10:00:00')], true),
        H = HIST.crear(a);
      eq(H.guardar({ cliente: 'N', evento: '', fecha: '', pax: 1, horas_mano_obra: 0, lineas: [] }), null);
      eq(
        [typeof H.motivo, H.motivo.length > 10, H.listar().length],
        ['string', true, 1],
        'el motivo está y lo anterior sigue ahí',
      );
    },
  );
  P(
    'historial: tope de tamaño (una entrada de 50.000 líneas no entra; muchas entradas grandes no llenan el navegador)',
    function () {
      var enorme = pres({
        linies: rep('x', 50000)
          .split('')
          .map(function () {
            return { descripcio: 'X', quantitat: 1, preu_unitari: 1 };
          }),
      });
      eq(
        HIST.crear(almFalso([{ id: 'g', guardat: '2026-01-01T00:00:00', datos: enorme }])).listar(),
        [],
        'una entrada enorme se descarta',
      );
      var largas = [];
      for (var i = 0; i < 400; i++)
        largas.push(item('i' + i, '2026-01-' + ((i % 28) + 10) + 'T00:00:00', rep('Z', 120)));
      var a = almFalso(largas),
        H = HIST.crear(a),
        esc = { cliente: 'N', evento: '', fecha: '', pax: 1, horas_mano_obra: 0, lineas: [] };
      for (var j = 0; j < 400; j++) {
        esc.lineas.push({
          descripcion: rep('d', 200),
          cantidad: 1,
          precio_unitario: 1,
          um: '',
          es_material: false,
          cod_proveedor: '',
          cod_articulo: '',
          nombre_tiquet: rep('n', 120),
          visible_tiquet: true,
        });
      }
      var r = H.guardar(esc);
      eq(
        r === null ? 'lleno' : JSON.stringify(a.d.historial).length <= 2000000 ? 'cabe' : 'se pasa',
        r === null ? 'lleno' : 'cabe',
        'o dice que está lleno o el total cabe en 2 millones de letras',
      );
    },
  );
  P(
    'historial: 10.000 elementos en el navegador no cuelgan (se miran los 2.000 primeros y el resto se cuenta como descartado)',
    function () {
      var l = [];
      for (var i = 0; i < 10000; i++) l.push(item('z' + i, '2026-01-01T00:00:00'));
      var t0 = Date.now(),
        H = HIST.crear(almFalso(l)),
        n = H.listar().length;
      eq([n, H.limpiar()], [2000, 8000]);
      eq(Date.now() - t0 < 5000, true, 'tardó ' + (Date.now() - t0) + ' ms');
    },
  );
  P(
    'historial: importar una copia (otra app, texto roto, ids raros, muchos elementos) o la acepta limpia o no cambia nada',
    function () {
      var a = almFalso([item('a1', '2026-01-01T10:00:00')]),
        H = HIST.crear(a);
      eq(
        typeof lanza(function () {
          H.importarTexto('{"app":"otra","historial":[]}');
        }),
        'string',
        'otra app',
      );
      eq(
        typeof lanza(function () {
          H.importarTexto('no es json');
        }),
        'string',
        'roto',
      );
      eq(
        typeof lanza(function () {
          H.importarTexto(rep('x', 9 * 1024 * 1024));
        }),
        'string',
        'grande',
      );
      var raro = JSON.stringify({
        app: 'escandalls',
        historial: [
          item('__proto__', '2026-03-01T00:00:00'),
          item('constructor', '2026-03-02T00:00:00'),
          { id: 'x' },
          item('a1', '2026-01-01T10:00:00'),
        ],
      });
      var r = H.importarTexto(raro);
      eq(
        [
          r.nuevos,
          r.descartados,
          H.listar().map(function (x) {
            return x.id;
          }),
        ],
        [2, 1, ['constructor', '__proto__', 'a1']],
      );
      var lleno = almFalso([], true);
      eq(
        typeof lanza(function () {
          HIST.crear(lleno).importarTexto(
            JSON.stringify({ app: 'escandalls', historial: [item('n1', '2026-04-01T00:00:00')] }),
          );
        }),
        'string',
        'navegador lleno: lo dice',
      );
      eq(lleno.d.historial, [], 'y no cambia nada');
    },
  );

  /* ================= lo que sale: Excel interno y nombres de archivo ================= */
  P(
    'Excel interno: un cliente, evento o descripción que empieza por = + - @ no es fórmula: va como texto con quotePrefix y sin <f>',
    function () {
      var hostiles = [
        '=HYPERLINK("http://example.com/x")',
        '+1+1',
        '-2+3',
        '@SUM(A1)',
        TAB + '=1',
        CR + '=1',
      ];
      var e = {
        cliente: hostiles[0],
        evento: hostiles[1],
        fecha: hostiles[2],
        pax: 4,
        horas_mano_obra: 1,
        lineas: hostiles.map(function (h, i) {
          return {
            descripcion: h,
            cantidad: 1,
            precio_unitario: 1,
            um: hostiles[3],
            es_material: i % 2 === 0,
            cod_proveedor: '',
            cod_articulo: '',
            nombre_tiquet: h,
            visible_tiquet: true,
          };
        }),
      };
      var txt = new TextDecoder().decode(XLSXW.crear(EXC.hoja(e, CALC.calcular(e), null)));
      eq(
        [
          txt.indexOf('<f>') === -1,
          txt.indexOf('<f ') === -1,
          txt.indexOf('quotePrefix="1"') > -1,
          txt.indexOf('t="inlineStr"') > -1,
        ],
        [true, true, true, true],
      );
    },
  );
  P(
    'Excel interno: el nombre del archivo no pasa de 120 letras, acaba en .xlsx y no lleva saltos ni caracteres de control (aunque el cliente tenga 5.000 letras o rutas)',
    function () {
      var f = function (c, ev) {
        return EXC.nombreFichero({ cliente: c, evento: ev }, new Date(2026, 10, 15, 9, 5));
      };
      var largo = f(rep('Ñ', 5000), rep('b', 5000));
      eq([largo.length <= 120, /_0905\.xlsx$/.test(largo)], [true, true], largo.slice(-30));
      var sucio = f('..' + BS + '..' + BS + 'x' + NL + CTL + ZW, 'a' + CR + 'b');
      eq(
        sucio.indexOf(NL) + sucio.indexOf(CTL) + sucio.indexOf(ZW) + sucio.indexOf(CR),
        -4,
        'sin saltos ni control: ' + sucio,
      );
      var seguro = BR.nombreSeguro(sucio);
      eq(
        seguro.indexOf(BS) === -1 && seguro.indexOf('..') === -1,
        true,
        'tras el filtro del motor tampoco hay rutas: ' + seguro,
      );
      eq(f(ZW, CTL).indexOf('Escandall'), 0, 'si todo es invisible, se llama Escandall');
    },
  );
})();
