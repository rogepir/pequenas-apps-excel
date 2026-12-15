/* Casos de prueba · Escandalls.
   - "D": datos inventados de pruebas/datos-prueba.js, con el resultado esperado escrito a mano.
   - "A mano": el resultado esperado está calculado a mano en docs/CASOS_PRUEBA.md (nunca copiado de lo que devuelve el código). */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual,
    DP = window.DATOS_PRUEBA;
  function linea(o) {
    return Object.assign(
      {
        descripcion: 'X',
        cantidad: 1,
        precio_unitario: 1,
        um: '',
        es_material: false,
        cod_proveedor: '',
        cod_articulo: '',
        nombre_tiquet: '',
        visible_tiquet: true,
      },
      o,
    );
  }
  function esc(o) {
    return Object.assign({ cliente: '', evento: '', fecha: '', pax: 0, horas_mano_obra: 0, lineas: [] }, o);
  }

  /* ================= Tarifa de prueba (pruebas/datos-prueba.js) ================= */
  P(
    'R-12/R-13 (D1): la tarifa de prueba deja 9 productos y 5 proveedores; manda la tarifa más reciente; 1 precio ilegible = 0; 1 fila descartada',
    function () {
      var r = TARIFA.desdeFilas(DP.tarifa_filas),
        arroz = r.productos.filter(function (p) {
          return p.cod_proveedor === 'P001' && p.cod_articulo === 'A001';
        });
      eq(
        [
          r.resumen.productos,
          r.resumen.proveedores,
          r.resumen.precio_cero,
          r.resumen.descartadas,
          r.resumen.filas_leidas,
        ],
        [9, 5, 1, 1, 10],
      );
      eq([arroz.length, arroz[0].precio, r.resumen.ultima_tarifa], [1, 15.4, '2026-11-02']);
    },
  );
  P(
    'R-14 (D2): búsquedas por proveedor y por producto, sin acentos ni mayúsculas, ordenadas por nombre y con límite',
    function () {
      var bd = TARIFA.crearBD(TARIFA.aDatos(TARIFA.desdeFilas(DP.tarifa_filas), 'x', 'y'));
      eq(
        bd.buscarProveedores('proveedor').map(function (p) {
          return p.proveedor;
        }),
        ['PROVEEDOR A', 'PROVEEDOR B', 'PROVEEDOR C', 'PROVEEDOR E'],
      );
      eq(bd.buscarProveedores('proveedor', 2).length, 2);
      eq(
        bd.buscarProductos('P001', '').map(function (p) {
          return p.articulo;
        }),
        ['ARROZ REDONDO DEMO', 'LENTEJA PARDINA DEMO'],
      );
      eq(
        bd.buscarProductos('P004', 'cafe').map(function (p) {
          return p.articulo;
        }),
        ['CAFÈ MOLIDO DEMO'],
      );
    },
  );
  P(
    'R-26 (D3): «arroz» agrupa los dos proveedores del mismo artículo, del más barato al más caro',
    function () {
      var bd = TARIFA.crearBD(TARIFA.aDatos(TARIFA.desdeFilas(DP.tarifa_filas), 'x', 'y')),
        g = bd.buscarArticulos('arroz');
      eq(
        [
          g.length,
          g[0].ofertas.map(function (o) {
            return o.proveedor + ':' + o.precio;
          }),
        ],
        [1, ['PROVEEDOR A:15.4', 'PROVEEDOR B:16.35']],
      );
    },
  );
  P(
    'R-16 (D4): un presupuesto guardado con las claves antiguas (sin nom_tiquet ni visible_tiquet) se abre con valores por defecto',
    function () {
      var e = ALM.desDeDict({
        client: 'Cliente demo',
        esdeveniment: 'Acto demo',
        data: '2026-11-15',
        pax: 12,
        hores_ma_obra: 3,
        linies: [
          {
            descripcio: 'ARROZ REDONDO DEMO',
            quantitat: 2,
            preu_unitari: 15.4,
            um: 'KILOGRAMO',
            es_material: false,
          },
        ],
      });
      eq(
        [
          e.cliente,
          e.evento,
          e.pax,
          e.horas_mano_obra,
          e.lineas.length,
          e.lineas[0].descripcion,
          e.lineas[0].cantidad,
          e.lineas[0].visible_tiquet,
        ],
        ['Cliente demo', 'Acto demo', 12, 3, 1, 'ARROZ REDONDO DEMO', 2, true],
      );
    },
  );

  /* ================= A mano (docs/CASOS_PRUEBA.md) ================= */
  P(
    'C1 R-06: redondeo como Python: 0,125 -> 0,12 · 0,375 -> 0,38 · 2,675 -> 2,67 · 1,005 -> 1,00 · 46,875 -> 46,88',
    function () {
      eq([0.125, 0.375, 2.675, 1.005, 46.875].map(CALC.eur), [0.12, 0.38, 2.67, 1, 46.88]);
    },
  );
  P(
    'C2 R-06: 1234567,891 € se muestra "1.234.567,89 €" y -2,5 € "-2,50 €"; en pantalla 3 decimales y cantidades con coma, fechas dd/mm/aaaa',
    function () {
      eq([CALC.fmtEur(1234567.891), CALC.fmtEur(-2.5)], ['1.234.567,89 €', '-2,50 €']);
      eq(
        [
          CALC.fmt3Coma(2.5),
          CALC.fmtGComa(12.5),
          CALC.fmtGComa(3),
          CALC.fechaEs('2026-11-15'),
          CALC.fechaEs(''),
          CALC.fechaEs('', '?'),
        ],
        ['2,500', '12,5', '3', '15/11/2026', '', '?'],
      );
    },
  );
  P(
    'C3 R-01..R-05: 2×10 € comida + 1×5 € material + 8 h × 25 €/h, beneficio 20 %, 10 comensales',
    function () {
      var r = CALC.calcular(
        esc({
          pax: 10,
          horas_mano_obra: 8,
          lineas: [
            linea({ cantidad: 2, precio_unitario: 10 }),
            linea({ cantidad: 1, precio_unitario: 5, es_material: true }),
          ],
        }),
        { tarifa_mano_obra: 25, beneficio: 0.2 },
      );
      eq(
        [r.subtotal_comida, r.subtotal_material].concat(
          [r.importe_mano_obra, r.coste, r.total, r.beneficio_importe, r.total_pax].map(CALC.eur),
        ),
        [20, 5, 200, 225, 270, 45, 27],
      );
    },
  );
  P('C4 R-02: la tarifa de fábrica es 20 × 1,25 = 25 €/h y el beneficio 20 %', function () {
    eq([CALC.fijo(CALC.MANO_OBRA_BASE * CALC.MANO_OBRA_FACTOR, 4), CALC.BENEFICIO], ['25.0000', 0.2]);
  });
  P('C5 R-05: sin comensales no se divide por cero', function () {
    eq(CALC.calcular(esc({ lineas: [linea({ precio_unitario: 10 })] })).total_pax, 0);
  });
  P(
    'C6 R-11: 120 €/millar = 12 €/centena = 0,12 €/unidad y el total de 200 uds no cambia (0,2 · 2 · 200)',
    function () {
      var m = 250,
        tot = [
          ['Milers', 0.2],
          ['Centenes', 2],
          ['Unitats', 200],
        ].map(function (x) {
          return CALC.eur(x[1] * UNI.precio(UNI.porEtiqueta('MILLAR', x[0]), m));
        });
      eq(
        [
          UNI.precio(UNI.porEtiqueta('MILLAR', 'Centenes'), 120),
          UNI.precio(UNI.porEtiqueta('MILLAR', 'Unitats'), 120),
        ].map(function (v) {
          return CALC.fijo(v, 2);
        }),
        ['12.00', '0.12'],
      );
      eq(tot, [50, 50, 50]);
    },
  );
  P('C7 R-08: nombres cortos del material y la comida (casos de ejemplo)', function () {
    eq(
      [
        'BANDEJA BLANCA 18X18 CARTON',
        'PLATO CARTON 23CM',
        'SERVILLETAS PF 30X30',
        'CONJUNTO 4 CUBIERTOS + SERVILLETA C250 U',
        'PACK SERVILLETA+CUCHARA SOPERA',
        'BOBINA MANTELES PP BCP 40X120',
      ].map(function (d) {
        return TIQ.nombreSimple(d, true);
      }),
      ['Bandeja', 'Plato', 'Servilletas', 'Cubiertos', 'Servilleta', 'Manteles'],
    );
    eq(
      [
        TIQ.nombreSimple('ACEITE DE OLIVA VIRGEN EXTRA 10ML'),
        TIQ.nombreSimple('BACALAO FILETE C/P 500/1000G CONG *'),
      ],
      ['Aceite de oliva virgen extra', 'Bacalao filete'],
    );
  });
  P('C8 R-09/R-10: lo que sale en el tiquet no cambia el total (ocultar y renombrar)', function () {
    var base = esc({
      pax: 10,
      lineas: [
        linea({ descripcion: 'Croquetes', cantidad: 2, precio_unitario: 10 }),
        linea({ descripcion: 'Gots', cantidad: 100, precio_unitario: 0.08, es_material: true }),
      ],
    });
    var antes = CALC.calcular(base).total;
    base.lineas[0].visible_tiquet = false;
    base.lineas[1].nombre_tiquet = 'Gots de vidre';
    eq([CALC.calcular(base).total, antes, CALC.fijo(antes, 2)], [antes, antes, '33.60']);
    eq(TIQ.nombresParaCliente(base.lineas), ['Gots de vidre']);
  });
  P('C9 R-10: dos formatos del mismo nombre salen una sola vez', function () {
    eq(
      TIQ.nombresParaCliente([
        linea({ descripcion: 'SERVILLETAS PF 30X30', es_material: true }),
        linea({ descripcion: 'SERVILLETAS PF 40X40', es_material: true }),
      ]),
      ['Servilletas'],
    );
  });
  P(
    'C10 R-12: de dos tarifas del mismo producto manda la de FECHA_DESDE más reciente; a igual fecha, la última fila',
    function () {
      var cab = TARIFA.CABECERAS,
        f = function (d, p) {
          return ['P1', 'PROV', 7, 'ART', '', '', d, null, p, 'KG'];
        };
      eq(TARIFA.desdeFilas([cab, f(46000, 1), f(46100, 2), f(45900, 3)]).productos[0].precio, 2);
      eq(TARIFA.desdeFilas([cab, f(46000, 1), f(46000, 5)]).productos[0].precio, 5);
    },
  );
  P('C11 R-13: precio vacío o ilegible = 0 y se cuenta; filas basura se descartan', function () {
    var cab = TARIFA.CABECERAS,
      r = TARIFA.desdeFilas([
        cab,
        ['P1', 'PROV', 1, 'A', '', '', 46000, null, null, 'KG'],
        ['P1', 'PROV', 2, 'B', '', '', 46000, null, 'x', 'KG'],
        ['P1', '(blank)', 3, 'C', '', '', 46000, null, 1, 'KG'],
        [null, null, null, null, null, null, null, null, null, null],
      ]);
    eq([r.resumen.productos, r.resumen.precio_cero, r.resumen.descartadas], [2, 2, 1]);
  });
  P('C12 R-14: buscar "agu" encuentra "ÀGUES" y "cafe" encuentra "CAFÈ"', function () {
    var bd = TARIFA.crearBD(TARIFA.aDatos(TARIFA.desdeFilas(DP.tarifa_filas), 'x', 'y'));
    eq([bd.buscarProveedores('agu').length, bd.buscarProductos('P004', 'cafe').length], [1, 1]);
  });

  /* ================= Comprobaciones nuevas (R-17…R-21) ================= */
  P('R-17 (T1): precio 0 avisa y no bloquea', function () {
    var av = CHK.avisosLineas(esc({ lineas: [linea({ descripcion: 'Gratis?', precio_unitario: 0 })] }));
    eq([av.length, av[0].regla, av[0].gravedad], [1, 'R-17', 'revisar']);
  });
  P('R-18 (T2): el mismo producto dos veces avisa; manuales repetidos no', function () {
    var a = linea({ cod_proveedor: 'P1', cod_articulo: '9' });
    eq(
      CHK.avisosLineas(esc({ lineas: [a, Object.assign({}, a)] })).filter(function (x) {
        return x.regla === 'R-18';
      }).length,
      1,
    );
    eq(CHK.avisosLineas(esc({ lineas: [linea({}), linea({})] })).length, 0);
  });
  P('R-19/R-20 (T3): sin PAX/horas info; tarifa de más de un año avisa', function () {
    var e = esc({ lineas: [linea({})] });
    eq(
      CHK.avisosGenerales(e, { ultima_tarifa: '2025-05-24' }, '2026-11-15').map(function (x) {
        return x.regla;
      }),
      ['R-19', 'R-19', 'R-20'],
    );
    eq(
      CHK.avisosGenerales(
        esc({ pax: 5, horas_mano_obra: 2, lineas: [linea({})] }),
        { ultima_tarifa: '2026-06-01' },
        '2026-11-15',
      ),
      [],
    );
  });
  P('Cuadres (T4): el total cuadra por dos caminos con datos normales', function () {
    var e = esc({
      pax: 7,
      horas_mano_obra: 3.25,
      lineas: [
        linea({ cantidad: 3, precio_unitario: 3.718413 }),
        linea({ cantidad: 0.5, precio_unitario: 21.87, es_material: true }),
      ],
    });
    var r = CALC.calcular(e, { tarifa_mano_obra: 25, beneficio: 0.2 });
    eq(
      CHK.cuadres(e, r, 25, 0.2).every(function (c) {
        return c.ok;
      }),
      true,
    );
  });
  P(
    'R-21 (T5): 12 × 0,3333 € + 7 × 0,5 € avisa de arredoniment solo si hay diferencia de céntimos',
    function () {
      var e = esc({
        lineas: [
          linea({ cantidad: 1, precio_unitario: 0.005 }),
          linea({ cantidad: 1, precio_unitario: 0.005 }),
          linea({ cantidad: 1, precio_unitario: 0.005 }),
        ],
      });
      eq(/Arrodoniment/.test(CHK.textoRedondeo(e, CALC.calcular(e))), true);
      var e2 = esc({ lineas: [linea({ cantidad: 2, precio_unitario: 10 })] });
      eq(CHK.textoRedondeo(e2, CALC.calcular(e2)), '');
    },
  );

  /* ================= Datos sucios ================= */
  P(
    'T6: números escritos a mano: 12,5 · 4.5 · "1.000.5" · vacío · abc · -3 (y R-15: cantidad o precio solo si es mayor que 0)',
    function () {
      eq(
        [
          CALC.aNumero('12,5'),
          CALC.aNumero('4.5'),
          CALC.aNumero('1.000.5'),
          CALC.aNumero(''),
          CALC.aNumero('abc'),
          CALC.aNumero('-3'),
        ],
        [12.5, 4.5, null, null, null, -3],
      );
      eq(['12,5', '0,001', '0', '-3', '', 'abc'].map(CALC.positivo), [12.5, 0.001, null, null, null, null]);
    },
  );
  P('T7: presupuesto con un dato ilegible da error claro, no un NaN', function () {
    var error = '';
    try {
      ALM.desDeDict({ client: 'X', linies: [{ descripcio: 'P', quantitat: 'mucho', preu_unitari: 1 }] });
    } catch (e) {
      error = e.message;
    }
    eq(/quantitat/.test(error), true);
  });
  P('T8: un archivo que no es un presupuesto (array, texto) se rechaza con mensaje', function () {
    eq(
      [[], 'hola', null].map(function (d) {
        try {
          ALM.desDeDict(d);
          return 'ok';
        } catch (e) {
          return /no és un pressupost/.test(e.message) ? 'rechazado' : e.message;
        }
      }),
      ['rechazado', 'rechazado', 'rechazado'],
    );
  });
  P(
    'T9: un nombre con HTML se muestra como texto en el tiquet (sin elementos ni atributos peligrosos)',
    function () {
      var malo = '<img src=x onerror=alert(1)>',
        e = esc({ cliente: malo, evento: malo, lineas: [linea({ descripcion: malo })] });
      var el = TV.crear(e, CALC.calcular(e), '15/11/2026');
      eq(
        [
          el.textContent.indexOf('<img') > -1,
          el.querySelectorAll('[onerror], script').length,
          el.querySelectorAll('img').length,
        ],
        [true, 0, 0],
      ); // el tiquet no lleva imágenes
    },
  );
  P('T10: el tiquet no muestra cantidades, precios unitarios, mano de obra ni beneficio', function () {
    var e = esc({
      pax: 40,
      horas_mano_obra: 8,
      lineas: [linea({ descripcion: 'CROQUETES', cantidad: 80, precio_unitario: 3 })],
    });
    var t = TV.crear(e, CALC.calcular(e), '15/11/2026').textContent.toLowerCase();
    eq(
      ['80', '3,00', 'mà d', 'benefici'].map(function (x) {
        return t.indexOf(x) > -1;
      }),
      [false, false, false, false],
    );
  });

  /* ================= Excel interno: escritor propio ================= */
  P('Excel: CRC32("123456789") = CBF43926 y el ZIP generado empieza por PK', function () {
    eq(ZIP.crc32(new TextEncoder().encode('123456789')).toString(16).toUpperCase(), 'CBF43926');
    var z = ZIP.crear([{ nombre: 'a.txt', datos: new TextEncoder().encode('hola') }]);
    eq([z[0], z[1]], [0x50, 0x4b]);
  });
  P(
    "Excel: la hoja del escandall lleva cabecera, bloques MENJAR/MATERIAL/MÀ D'OBRA, TOTAL y se convierte en .xlsx",
    function () {
      var e = esc({
        cliente: 'C',
        pax: 10,
        horas_mano_obra: 2,
        lineas: [
          linea({ descripcion: 'A', cantidad: 2, precio_unitario: 10 }),
          linea({ descripcion: 'B', es_material: true }),
        ],
      });
      var h = EXC.hoja(e, CALC.calcular(e), null),
        textos = h.celdas.map(function (c) {
          return c.v;
        });
      eq(
        ['MENJAR', 'MATERIAL', "MÀ D'OBRA", 'TOTAL (sense IVA)', 'Total / PAX'].map(function (t) {
          return textos.indexOf(t) > -1;
        }),
        [true, true, true, true, true],
      );
      var x = XLSXW.crear(h);
      eq([x[0], x[1], x.length > 500], [0x50, 0x4b, true]);
    },
  );
  P(
    'Excel: un texto que empieza por "=" va como texto (no como fórmula) y los caracteres de control se eliminan',
    function () {
      var h = {
        nombre: 'X',
        anchos: [10],
        celdas: [
          { r: 1, c: 1, v: '=HYPERLINK("http://example.com/x")' },
          { r: 2, c: 1, v: 'a\u0001b' },
        ],
      };
      var x = XLSXW.crear(h),
        txt = new TextDecoder().decode(x);
      eq(
        [txt.indexOf('<f>') === -1, txt.indexOf('t="inlineStr"') > -1, txt.indexOf('>ab<') > -1],
        [true, true, true],
      );
    },
  );
  P('Excel: nombre de archivo "cliente - evento AAAAMMDD_HHMM.xlsx" y "/" sustituida', function () {
    eq(
      EXC.nombreFichero(esc({ cliente: 'A/B', evento: 'Gala' }), new Date(2026, 10, 15, 9, 5)),
      'A-B - Gala 20261115_0905.xlsx',
    );
    eq(EXC.nombreFichero(esc({}), new Date(2026, 0, 2, 3, 4)), 'Escandall 20260102_0304.xlsx');
  });

  /* ---- Cambios 12/2026: tarifa propia (R-24, R-25) y producto primero (R-26). Datos inventados, resultado calculado a mano ---- */
  function datosMini(prods) {
    // prods = [[proveedor, cod_articulo, nombre, precio, um]]
    var prov = [],
      idx = {};
    prods.forEach(function (p) {
      if (!(p[0] in idx)) {
        idx[p[0]] = prov.length;
        prov.push(['P' + (prov.length + 1), p[0]]);
      }
    });
    return {
      meta: {
        origen: 'x',
        fecha_importacion: '2026-12-01T00:00:00',
        n_productos: prods.length,
        n_proveedores: prov.length,
        precio_cero: 0,
        ultima_tarifa: '2026-12-01',
      },
      prov: prov,
      prod: prods.map(function (p) {
        return [idx[p[0]], p[1], p[2], p[3], p[4], '2026-12-01'];
      }),
    };
  }
  var MINI = datosMini([
    ['CARNS SA', 'A1', 'LOMO DE CERDO', 18.35, 'KILOGRAMO'],
    ['FRIGO SL', 'A1', 'LOMO DE CERDO', 15.9, 'KILOGRAMO'],
    ['SENSE PREU SL', 'A1', 'LOMO DE CERDO', 0, 'KILOGRAMO'],
    ['CARNS SA', 'A2', 'POLLASTRE ENTER', 12.6, 'KILOGRAMO'],
    ['FRIGO SL', 'B1', 'LOMBARDA', 6.45, 'KILOGRAMO'],
  ]);
  P(
    'R-26 (C1): «lomo» agrupa los 3 proveedores del mismo artículo, del más barato al más caro y el «sin precio» al final',
    function () {
      var g = TARIFA.crearBD(MINI).buscarArticulos('lomo');
      eq(
        [
          g.length,
          g[0].articulo,
          g[0].ofertas.map(function (o) {
            return o.proveedor + ':' + o.precio;
          }),
        ],
        [1, 'LOMO DE CERDO', ['FRIGO SL:15.9', 'CARNS SA:18.35', 'SENSE PREU SL:0']],
      );
    },
  );
  P(
    'R-26 (C2): «lom» encuentra 2 artículos (lomo y lombarda), ordenados por nombre; sin acentos ni mayúsculas',
    function () {
      eq(
        TARIFA.crearBD(MINI)
          .buscarArticulos('LÓM')
          .map(function (g) {
            return g.articulo;
          }),
        ['LOMBARDA', 'LOMO DE CERDO'],
      );
    },
  );
  P('R-26 (C3): el límite recorta el listado y un texto sin coincidencias da lista vacía', function () {
    var bd = TARIFA.crearBD(MINI);
    eq([bd.buscarArticulos('lom', 1).length, bd.buscarArticulos('zzz').length], [1, 0]);
  });
  P(
    'R-25 (C4): al sustituir, 1 producto cambia de precio, 1 es nuevo, 1 desaparece y 3 quedan iguales',
    function () {
      var nueva = datosMini([
        ['CARNS SA', 'A1', 'LOMO DE CERDO', 19.8, 'KILOGRAMO'],
        ['FRIGO SL', 'A1', 'LOMO DE CERDO', 15.9, 'KILOGRAMO'],
        ['SENSE PREU SL', 'A1', 'LOMO DE CERDO', 0, 'KILOGRAMO'],
        ['FRIGO SL', 'B1', 'LOMBARDA', 6.45, 'KILOGRAMO'],
        ['CARNS SA', 'C9', 'ARRÒS', 9.2, 'KILOGRAMO'],
      ]);
      eq(TARIFA.compara(MINI, nueva), { nuevos: 1, desaparecen: 1, precio_distinto: 1, iguales: 3 });
    },
  );
  P('R-25 (C5): sin tarifa anterior, todo es nuevo', function () {
    eq(TARIFA.compara(null, MINI), { nuevos: 5, desaparecen: 0, precio_distinto: 0, iguales: 0 });
  });
  P('R-24 (C6): una tarifa guardada con la estructura rota se rechaza (y la buena se acepta)', function () {
    var rota = JSON.parse(JSON.stringify(MINI));
    rota.prod[0][0] = 99;
    var sinPrecio = JSON.parse(JSON.stringify(MINI));
    sinPrecio.prod[1][3] = 'abc';
    eq(
      [
        TARIFA.validar(MINI),
        TARIFA.validar(rota),
        TARIFA.validar(sinPrecio),
        TARIFA.validar(null),
        TARIFA.validar({ meta: {}, prov: [], prod: [] }),
        TARIFA.validar('x'),
      ],
      [true, false, false, false, false, false],
    );
  });
  P('R-24 (T1): una tarifa leída de la hoja BBDD es una tarifa válida', function () {
    eq(TARIFA.validar(TARIFA.aDatos(TARIFA.desdeFilas(DP.tarifa_filas), 'x', 'y')), true);
  });

  /* ================= Carga a demanda de SheetJS (velocidad). No toca ningún cálculo ================= */
  function falsoDoc() {
    // document de mentira: apunta qué scripts se crean y se añaden, sin descargar nada
    var d = {
      creados: [],
      head: {
        anadidos: [],
        appendChild: function (s) {
          d.head.anadidos.push(s);
        },
      },
    };
    d.createElement = function (tag) {
      var s = {
        tag: tag,
        retirado: false,
        remove: function () {
          s.retirado = true;
        },
      };
      d.creados.push(s);
      return s;
    };
    return d;
  }
  P('la librería Excel no se pide mientras nadie la necesita', function () {
    var d = falsoDoc();
    XLSX_DEMANDA.crea(d, {});
    eq([d.creados.length, d.head.anadidos.length], [0, 0]);
  });
  P('dos peticiones seguidas comparten UN solo script y las dos reciben la librería al cargar', function () {
    var d = falsoDoc(),
      w = {},
      rec = [],
      c = XLSX_DEMANDA.crea(d, w);
    c.demana(
      function (x) {
        rec.push('a' + x.v);
      },
      function () {
        rec.push('error');
      },
    );
    c.demana(
      function (x) {
        rec.push('b' + x.v);
      },
      function () {
        rec.push('error');
      },
    );
    eq([d.creados.length, d.head.anadidos.length, rec.length], [1, 1, 0], 'antes de que termine la descarga');
    w.XLSX = { v: 1 };
    d.creados[0].onload();
    eq(rec, ['a1', 'b1']);
  });
  P('con la librería ya cargada, pedirla otra vez responde al momento y no crea otro script', function () {
    var d = falsoDoc(),
      w = {},
      rec = [],
      c = XLSX_DEMANDA.crea(d, w);
    c.demana(
      function () {},
      function () {},
    );
    w.XLSX = { v: 2 };
    d.creados[0].onload();
    c.demana(
      function (x) {
        rec.push(x.v);
      },
      function () {
        rec.push('error');
      },
    );
    eq([rec, d.creados.length], [[2], 1]);
  });
  P(
    'si el script falla, todos los que esperaban reciben el error, se retira el script y se puede reintentar',
    function () {
      var d = falsoDoc(),
        w = {},
        rec = [],
        c = XLSX_DEMANDA.crea(d, w);
      function ko(e) {
        rec.push(e.carrega === true && /lib\/xlsx\.full\.min\.js/.test(e.message));
      }
      c.demana(function () {
        rec.push('ok');
      }, ko);
      c.demana(function () {
        rec.push('ok');
      }, ko);
      d.creados[0].onerror();
      eq([rec, d.creados[0].retirado], [[true, true], true]);
      c.demana(function (x) {
        rec.push(x.v);
      }, ko);
      eq(d.creados.length, 2, 'la segunda petición crea un script nuevo');
      w.XLSX = { v: 3 };
      d.creados[1].onload();
      eq(rec[2], 3);
    },
  );
  P('un script que carga pero no deja la librería disponible se trata como fallo', function () {
    var d = falsoDoc(),
      rec = [],
      c = XLSX_DEMANDA.crea(d, {});
    c.demana(
      function () {
        rec.push('ok');
      },
      function (e) {
        rec.push(e.carrega);
      },
    );
    d.creados[0].onload();
    eq(rec, [true]);
  });
  P(
    'se crea un único <script> clásico cuyo src es siempre lib/xlsx.full.min.js (la ruta no se puede cambiar)',
    function () {
      var d = falsoDoc(),
        c = XLSX_DEMANDA.crea(d, {}, 'otra-ruta.js'); // un tercer argumento se ignora
      c.demana(
        function () {},
        function () {},
      );
      eq(
        [d.creados[0].tag, d.creados[0].src, d.creados[0].type, d.head.anadidos[0] === d.creados[0]],
        ['script', '../lib/xlsx.full.min.js', undefined, true],
      );
      eq(XLSX_DEMANDA.RUTA, '../lib/xlsx.full.min.js');
    },
  );

  /* ===== el desplegable de búsqueda ===== */
  function buscadorDePrueba(cabecera) {
    var campo = BR.el('input'),
      lista = BR.el('ul'),
      elegido = null;
    document.body.appendChild(campo);
    document.body.appendChild(lista);
    var b = BUSCADOR.crear(campo, lista, function (v) {
      elegido = v;
    });
    b.mostrar(
      [
        { izq: 'A', valor: 'A' },
        { izq: 'B', valor: 'B' },
        { izq: 'C', valor: 'C' },
      ],
      cabecera,
      'buit',
    );
    function tecla(k) {
      campo.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    }
    function resaltada() {
      var r = Array.prototype.filter.call(lista.querySelectorAll('[aria-selected="true"]'), function () {
        return true;
      });
      return r.length === 1 ? r[0].textContent : '(' + r.length + ' resaltadas)';
    }
    return {
      tecla: tecla,
      resaltada: resaltada,
      elegido: function () {
        return elegido;
      },
      limpia: function () {
        campo.remove();
        lista.remove();
      },
    };
  }
  P(
    'con cabecera, la fila resaltada es la que añade Enter (antes se resaltaba una y entraba la siguiente)',
    function () {
      var b = buscadorDePrueba('3 resultats');
      eq(b.resaltada(), 'A', 'al abrirse se resalta la primera');
      b.tecla('ArrowDown');
      eq(b.resaltada(), 'B', 'una abajo');
      b.tecla('Enter');
      eq(b.elegido(), 'B', 'Enter añade justo la resaltada');
      b.limpia();
    },
  );
  P('sin cabecera se comporta igual, y la última fila también se puede elegir', function () {
    var b = buscadorDePrueba('');
    eq(b.resaltada(), 'A', 'al abrirse se resalta la primera');
    b.tecla('ArrowDown');
    b.tecla('ArrowDown');
    b.tecla('ArrowDown');
    eq(b.resaltada(), 'C', 'la última se alcanza y no se pasa');
    b.tecla('Enter');
    eq(b.elegido(), 'C', 'Enter añade la última');
    b.limpia();
  });

  P(
    'la portada lee la fecha del último pressupost de `guardat`, la clave que el historial escribe de verdad',
    function () {
      var esc = { cliente: 'C', evento: 'E', fecha: '2026-03-04', pax: 2, horas_mano_obra: 0, lineas: [] };
      var d = ALM.aDict(esc, '2026-03-04T10:00:00');
      eq(
        [typeof d.guardat, 'creat_el' in d, 'desat_el' in d],
        ['string', false, false],
        'el elemento guardado lleva `guardat` y no las otras dos',
      );
    },
  );

  BR.ejecutarPruebas(BR.$('#resultado'));
})();
