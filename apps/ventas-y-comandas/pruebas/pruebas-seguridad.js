/* Casos de prueba · Motor RR · M.4 (seguridad y robustez). Se cargan ANTES de pruebas.js, que es el que ejecuta todo.
   Cada caso lleva una trampa (dato sucio o absurdo) y comprueba que la app no se cuelga, no inventa una cifra y AVISA.
   Los Excel se simulan con hojas de mentira (sin SheetJS) para no depender de archivos: lo mismo con Excel de verdad se prueba abriendo los archivos de demo/. */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual,
    C = window.COMUN,
    X = window.XIO;

  // SheetJS de mentira: solo lo que usa XIO.filasDeHoja (rangos y direcciones de celda)
  var FX = {
    utils: {
      decode_range: function (ref) {
        var m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(ref);
        return {
          s: { r: Number(m[2]) - 1, c: X.colNum(m[1]) - 1 },
          e: { r: Number(m[4]) - 1, c: X.colNum(m[3]) - 1 },
        };
      },
      encode_cell: function (a) {
        return X.colLetra(a.c + 1) + (a.r + 1);
      },
    },
  };
  function hoja(filas) {
    // filas (arrays) -> hoja de mentira; las celdas null no existen, los strings que empiezan por '#' son errores de Excel
    var ws = {},
      maxC = 1;
    filas.forEach(function (f, i) {
      f.forEach(function (v, j) {
        if (v === null) return;
        ws[X.colLetra(j + 1) + (i + 1)] =
          typeof v === 'string' && /^#/.test(v)
            ? { t: 'e', w: v }
            : { t: typeof v === 'number' ? 'n' : 's', v: v };
        maxC = Math.max(maxC, j + 1);
      });
    });
    ws['!ref'] = 'A1:' + X.colLetra(maxC) + Math.max(1, filas.length);
    return ws;
  }
  function falla(fn) {
    try {
      fn();
      return null;
    } catch (e) {
      return e;
    }
  }

  /* ---------- Topes de lectura (LIM) ---------- */
  P(
    'M.4 · LIM.celda: quita invisibles y caracteres de control, deja saltos de línea y tabuladores, retalla a 2.000 letras y lo cuenta',
    function () {
      var a = LIM.celda('a​b\u0001c﻿'),
        b = LIM.celda('x\ny\tz'),
        c = LIM.celda(new Array(2502).join('x')),
        d = LIM.celda('normal');
      eq([a.texto, a.limpiado, a.recortado], ['abc', true, false]);
      eq([b.texto, b.limpiado], ['x\ny\tz', false]);
      eq([c.texto.length, c.recortado], [2000, true]);
      eq([d.texto, d.limpiado, d.recortado], ['normal', false, false]);
    },
  );
  P(
    'M.4 · LIM.fechaReal / fechaIsoReal: 31/02, mes 13, año 1899 y año 3000 no son fechas; 29/02/2028 sí',
    function () {
      eq(
        [
          '2026-02-31',
          '2026-13-45',
          '1899-12-30',
          '3000-01-01',
          '0001-01-01',
          '2026-11-20',
          '2028-02-29',
          '2027-02-29',
          'tarde',
        ].map(LIM.fechaIsoReal),
        [false, false, false, false, false, true, true, false, false],
      );
    },
  );
  P(
    'M.4 · LIM.comprovaXlsx: vacío, .xls antiguo, texto con extensión .xlsx y ZIP cortado se rechazan con su motivo en catalán; un .xlsx de verdad pasa',
    function () {
      var bueno = XLSXW.crear({ hojas: [{ nombre: 'Prova', celdas: [{ r: 1, c: 1, v: 'ok' }] }] });
      var ole = new Uint8Array(600);
      ole.set([0xd0, 0xcf, 0x11, 0xe0]);
      var msgs = [
        new Uint8Array(0),
        ole,
        new TextEncoder().encode('això no és un Excel, és text pla amb més de vint-i-dos bytes'),
        bueno.slice(0, bueno.length >> 1),
      ].map(function (b) {
        var e = falla(function () {
          LIM.comprovaXlsx(b);
        });
        return e && [e.name, e.message.slice(0, 20)];
      });
      eq(msgs, [
        ['ExcelError', 'El fitxer està buit '],
        ['ExcelError', 'Aquest fitxer és un '],
        ['ExcelError', 'Aquest fitxer no és '],
        ['ExcelError', "El fitxer d'Excel es"],
      ]);
      eq(
        falla(function () {
          LIM.comprovaXlsx(bueno);
        }),
        null,
      );
    },
  );
  P(
    'M.4 · LIM.comprovaXlsx: un ZIP que dice ocupar 300 MB descomprimido (zip bomba) o llevar 2.001 partes se rechaza ANTES de abrirlo',
    function () {
      var bomba = XLSXW.crear({ hojas: [{ nombre: 'Prova', celdas: [{ r: 1, c: 1, v: 'ok' }] }] }),
        dv = new DataView(bomba.buffer, bomba.byteOffset, bomba.length),
        i,
        eocd = -1,
        central = -1;
      for (i = 0; i < bomba.length - 4; i++) {
        var s = dv.getUint32(i, true);
        if (s === 0x02014b50 && central < 0) central = i;
        if (s === 0x06054b50) eocd = i;
      }
      var partes = bomba.slice();
      new DataView(partes.buffer).setUint16(eocd + 10, 2001, true);
      dv.setUint32(central + 24, 300 * 1024 * 1024, true);
      var e1 = falla(function () {
          LIM.comprovaXlsx(bomba);
        }),
        e2 = falla(function () {
          LIM.comprovaXlsx(partes);
        });
      eq([e1 && /massa gran/.test(e1.message), e2 && /massa parts/.test(e2.message)], [true, true]);
    },
  );
  P(
    'M.4 · XIO.abrir rechaza un .xlsx vacío y uno que es texto con un mensaje claro (no «Error inesperat»)',
    function () {
      var a = falla(function () {
          X.abrir(window.XLSX, new Uint8Array(0), 'a.xlsx');
        }),
        b = falla(function () {
          X.abrir(
            window.XLSX,
            new TextEncoder().encode('hola, no soc un Excel de veritat, sino text pla'),
            'a.xlsx',
          );
        });
      eq([a && a.name, b && b.name], ['ExcelError', 'ExcelError']);
    },
  );
  P(
    'M.4 · XIO.filasDeHoja: cuenta las celdas con error de Excel, limpia texto invisible y retalla el muy largo; las demás celdas no se tocan',
    function () {
      var ws = hoja([['#N/A', 'a​b\u0001', new Array(2502).join('x'), 'normal', 7]]),
        f = X.filasDeHoja(FX, ws);
      eq([f[0][0], f[0][1], f[0][2].length, f[0][3], f[0][4]], ['#N/A', 'ab', 2000, 'normal', 7]);
      eq([f.lectura.errores, f.lectura.limpiadas, f.lectura.recortadas], [1, 1, 1]);
    },
  );
  P(
    'M.4 · XIO.filasDeHoja: una hoja con más de 50.000 filas o 300 columnas se rechaza sin recorrerla (una celda lejana ya no cuelga el navegador)',
    function () {
      var filas = falla(function () {
          X.filasDeHoja(FX, { '!ref': 'A1:A1048576' });
        }),
        cols = falla(function () {
          X.filasDeHoja(FX, { '!ref': 'A1:XFD1' });
        });
      eq(
        [
          filas && filas.name,
          filas && /massa gran/.test(filas.message),
          cols && /massa gran/.test(cols.message),
        ],
        ['ExcelError', true, true],
      );
      eq([LIM.MAX_FILAS, LIM.MAX_COLUMNAS], [50000, 300]);
      eq(
        X.filasDeHoja(FX, { '!ref': 'A1:C' + LIM.MAX_FILAS }).length,
        LIM.MAX_FILAS,
        'en el tope exacto sí se lee',
      );
      eq(
        !!falla(function () {
          X.filasDeHoja(FX, { '!ref': 'A1:C' + (LIM.MAX_FILAS + 1) });
        }),
        true,
        'una fila más, no',
      );
    },
  );
  P(
    'M.4 · XIO.celdaAIsoFecha: fecha imposible o fuera de 2000-2100 -> null; las buenas (texto, serie de Excel) no cambian',
    function () {
      eq(
        ['2026-02-31', '2026/13/01', '1899-12-30', '3000-01-01', 'sense data', 1, -5, 2958465].map(
          X.celdaAIsoFecha,
        ),
        [null, null, null, null, null, null, null, null],
      );
      eq(
        [
          X.celdaAIsoFecha('Fecha: 2026-11-20 10:00'),
          X.celdaAIsoFecha('2026/11/20'),
          X.celdaAIsoFecha(46346),
        ],
        ['2026-11-20', '2026-11-20', '2026-11-20'],
      );
      eq(
        [X.fechaDescartada('2026-02-31'), X.fechaDescartada('2026-11-20'), X.fechaDescartada('hola')],
        [true, false, false],
      );
    },
  );
  P(
    'M.4 · C.fijo / C.eur: un número de 1e21 o 1e308 se escribe entero, sin romper (antes fallaba «Cannot read properties of undefined»)',
    function () {
      eq([C.fijo(1e21, 2), C.fijo(2e21, 0)], ['1000000000000000000000.00', '2000000000000000000000']);
      eq([C.fijo(1e308, 0).length, C.eur(1e21)], [309, '1.000.000.000.000.000.000.000,00 €']);
      eq([C.eur(-1e22).charAt(0), C.fijo(0.5, 0), C.fijo(1.005, 2)], ['-', '0', '1.00']); // el redondeo de siempre no cambia
    },
  );
  P(
    'M.4 · LIM.avisosLectura: sin nada que avisar, lista vacía; con cosas, una frase por cosa con su número y su plural',
    function () {
      eq(LIM.avisosLectura(LIM.nuevaLectura()), []);
      var a = LIM.avisosLectura({
        errores: 1,
        espacios: 2,
        totales: 1,
        fechas: 3,
        cantidades: 1,
        recortadas: 1,
        limpiadas: 4,
      });
      eq(
        [
          a.length,
          /^1 cel·la del fitxer porta un error/.test(a[0]),
          /^2 imports porten/.test(a[1]),
          /^3 dates impossibles/.test(a[3]),
          /^4 cel·les portaven/.test(a[6]),
        ],
        [7, true, true, true, true],
      );
      eq(LIM.sumaLectura({ errores: 1 }, { errores: 2, fechas: 1 }).errores, 3);
    },
  );
  P(
    'M.4 · LIM.raizNombre: la raíz del nombre de un archivo descargado se recorta a 80 letras y pierde los caracteres de control',
    function () {
      eq(
        [
          LIM.raizNombre(new Array(252).join('a')).length,
          LIM.raizNombre('Calcul\u0001 2026​'),
          LIM.raizNombre('Calcul 2026'),
        ],
        [80, 'Calcul 2026', 'Calcul 2026'],
      );
    },
  );

  /* ---------- Ventas del programa de ventas (R-01 … R-06) con datos sucios ---------- */
  function venta(cambios) {
    // una fila de venta válida de 5 € (menú completo, Cole) con cambios por posición
    var f = [
      'DEMO01',
      'XD19999001',
      '9004000000001',
      'usuari001',
      'prova001@cole.demo.example',
      'Aina Prova',
      'Venta',
      'Aceptado',
      '2026-11-20',
      '2026-11-20',
      700001,
      -5,
      1,
      0,
      -5,
      -5,
      0,
      'Programa',
      'Comedor',
      'VISA',
      313610,
      'Menú Completo',
    ];
    Object.keys(cambios || {}).forEach(function (k) {
      f[Number(k)] = cambios[k];
    });
    return f;
  }
  P(
    'M.4 · ventas: una fila TOTAL / SUBTOTAL con aspecto de venta no se cuenta y se avisa (con una venta normal el resultado es el de siempre)',
    function () {
      var normal = VEN.analizarFilas([venta()], {}),
        con = VEN.analizarFilas(
          [venta(), venta({ 0: 'TOTAL', 14: -9999.5 }), venta({ 0: 'Subtotal', 21: 'SUBTOTAL menú' })],
          {},
        );
      eq([normal.total_revenue, normal.menus_enteros, normal.lectura.totales], [5, 1, 0]);
      eq([con.total_revenue, con.menus_enteros, con.lectura.totales], [5, 1, 2]);
    },
  );
  P(
    'R-04 · ventas: una devolución de 5 € (precio entero y positivo) con cantidad -1 resta 1 menú, no 5',
    function () {
      var r = VEN.analizarFilas(
        [venta(), venta(), venta({ 6: 'Devolución', 11: 5, 12: -1, 14: 5, 15: 5 })],
        {},
      );
      eq([r.menus_enteros, r.total_revenue], [1, 5]);
    },
  );
  P(
    'M.4 · ventas: un importe con un espacio dentro («-4 ,20») se lee solo hasta el espacio, como siempre, pero ahora se avisa',
    function () {
      var r = VEN.analizarFilas([venta({ 11: '-4 ,20', 14: null, 15: null })], {});
      eq([r.total_revenue, r.lectura.espacios], [4, 1]);
      eq(VEN.analizarFilas([venta({ 11: '-5', 14: null, 15: null })], {}).lectura.espacios, 0);
    },
  );
  P(
    'M.4 · ventas: un importe de 0,0000001 € no es una venta (ni suma un menú); se avisa. Una venta normal de al lado cuenta igual',
    function () {
      var r = VEN.analizarFilas([venta(), venta({ 11: 1e-7, 14: 1e-7, 15: 1e-7 })], {});
      eq([r.total_revenue, r.menus_enteros, r.lectura.cantidades], [5, 1, 1]);
    },
  );
  P(
    'M.4 · ventas: una fecha imposible (31/02, año 3000) deja la venta «sense data» y se avisa; no inventa un día nuevo',
    function () {
      var r = VEN.analizarFilas([venta({ 8: '2026-02-31', 9: '2026-02-31' }), venta()], {});
      eq(
        [r.total_revenue, r.daily_breakdown.length, r.contracte_sin_fecha[0], r.lectura.fechas],
        [10, 1, 1, 1],
      );
    },
  );
  P(
    'M.4 · ventas: la fecha de entrega imposible no se sustituye por otra fecha de la fila (la venta se asigna por entrega)',
    function () {
      var cab = new Array(22)
        .join(' ')
        .split(' ')
        .map(function () {
          return null;
        });
      cab[9] = 'Fecha Entrega';
      var r = VEN.analizarFilas([cab, venta({ 8: '2026-11-19', 9: '2026-02-31' })], {});
      eq([r.daily_breakdown.length, r.contracte_sin_fecha[0], r.lectura.fechas], [0, 1, 1]);
    },
  );
  P('M.4 · ventas: los errores de Excel contados al leer la hoja llegan al aviso del informe', function () {
    var filas = [venta()];
    filas.lectura = { errores: 2, recortadas: 1 };
    var r = VEN.analizarFilas(filas, {});
    eq([r.lectura.errores, r.lectura.recortadas, LIM.avisosLectura(r.lectura).length], [2, 1, 2]);
  });

  /* ---------- Pedidos del menjador (R-20 … R-24, R-81) ---------- */
  var HORA_PEDIDO = '30/9/2026 14:00:00';
  function pedido(menu, extra) {
    var o = {
      Estado: 'Aceptado',
      'Hora entr.': HORA_PEDIDO,
      Menú: menu,
      Comensal: 'Aina Prova',
      Email: 'aina@correo.example',
    };
    Object.keys(extra || {}).forEach(function (k) {
      o[k] = extra[k];
    });
    return o;
  }
  P(
    'M.4 · menjador: un multiplicador por encima de 100 («Bistec (x99999999999)») cuenta UNA ración, sale en los dudosos y en el aviso; (x100) sigue valiendo 100',
    function () {
      eq(
        [
          COC.separaMultiplicador('Bistec (x100)'),
          COC.separaMultiplicador('Bistec (x101)'),
          COC.separaMultiplicador('Bistec (x99999999999999999999)'),
        ],
        [
          ['Bistec', 100],
          ['Bistec (x101)', 1],
          ['Bistec (x99999999999999999999)', 1],
        ],
      );
      var r = COC.analizarRegistros([pedido('Bistec (x99999999999)'), pedido('Sopa (x2)')]);
      eq(
        [COC.totalPlats(r), r.multiplicadors_dubtosos, r.lectura.cantidades],
        [3, ['Bistec (x99999999999)'], 1],
      );
    },
  );
  P(
    'M.4 · menjador: una fila TOTAL / SUBTOTAL en la columna «Menú» no es un plato que cocinar: no suma raciones y se avisa (con pedidos normales, el resultado es el de siempre)',
    function () {
      var normal = COC.analizarRegistros([pedido('Sopa'), pedido('Pollo (x2)')]);
      var sucio = COC.analizarRegistros([
        pedido('Sopa'),
        pedido('SUBTOTAL 14:00'),
        pedido('Pollo (x2)'),
        pedido('TOTAL'),
        pedido('Total'),
      ]);
      eq(
        [COC.totalPlats(normal), COC.totalPlats(sucio), sucio.lectura.totales, normal.lectura.totales],
        [3, 3, 3, 0],
      );
      eq(
        sucio.blocs[0].dishes.map(function (d) {
          return d.name;
        }),
        ['Pollo', 'Sopa'],
      );
    },
  );
  P(
    'M.4 · menjador: una fecha imposible dentro de «Hora entr.» no es fecha del servicio (se avisa); una hora como 25:99 va a «Hora no reconeguda»',
    function () {
      eq(
        [
          COC.fechaDe('31/02/2026 14:00'),
          COC.fechaDe('3000-01-01 14:00'),
          COC.fechaDe('30/9/2026 14:00:00'),
          COC.fechaImposible('31/02/2026 14:00'),
          COC.fechaImposible('tarde'),
        ],
        [null, null, '2026-09-30', true, false],
      );
      var r = COC.analizarRegistros([
        pedido('Sopa', { 'Hora entr.': '31/02/2026 14:00' }),
        pedido('Pollo', { 'Hora entr.': '30/9/2026 25:99' }),
      ]);
      eq(
        [
          r.data,
          r.lectura.fechas,
          r.blocs.map(function (b) {
            return b.hour;
          }),
          r.sense_hora.length,
        ],
        ['2026-09-30', 1, ['14:00', COC.HORA_DESCONEGUDA], 1],
      );
    },
  );

  /* ---------- Esmorzar (R-30 … R-38) ---------- */
  P(
    'M.4 · esmorzar: «99999999999 GALETES» ya no cuelga el navegador (un bucle de miles de millones): no se cuenta y se avisa; 20 unidades siguen valiendo',
    function () {
      var a = ESM.analizarEsmorzar('LLET + 99999999999 GALETES'),
        b = ESM.analizarEsmorzar('LLET + 20 GALETES'),
        c = ESM.analizarEsmorzar('LLET + 21 GALETES');
      eq(
        [a.total, a.cantidades_excesivas, b.total, b.cantidades_excesivas, c.total, c.cantidades_excesivas],
        [0, 1, 18, 0, 0, 1],
      );
    },
  );
  P('M.4 · esmorzar: un extra semanal de 1e308 o de 101 unidades no se cuenta (se avisa); 5 sí', function () {
    var cab = ['RESIDENT', 'ESMORZARS', 'XOCOLATINA'];
    var inf = ESM.analizarHojas(
      [
        {
          nombre: 'Planta 2',
          filas: [
            cab,
            ['A', 'LLET + PA', 1e308],
            ['B', 'LLET + PA', '101'],
            ['C', 'LLET + PA', 5],
            ['D', 'LLET + PA', '1e999'],
          ],
        },
      ],
      3,
      2026,
      1,
      {},
    );
    eq(
      [
        inf.residents
          .map(function (r) {
            return r.nom + ':' + r.total_extres_setmanals;
          })
          .sort(),
        inf.lectura.cantidades,
        isFinite(inf.impacte_total),
      ],
      [['A:0', 'B:0', 'C:5', 'D:0'], 3, true],
    );
  });
  P(
    'M.4 · esmorzar: el tarifario ignora precios negativos, de más de 1.000 € o ilegibles (un precio guardado a mano en el navegador no puede romper la factura)',
    function () {
      eq(ESM.preusNets({ A: -1, B: 1e9, C: 1e308, D: '0,5', E: 3, F: 0, G: 1000, H: 1000.01, I: null }), {
        E: 3,
        F: 0,
        G: 1000,
      });
    },
  );
  P(
    'M.4 · esmorzar: las filas de cada hoja de planta que se lee suman sus avisos de lectura; las hojas que se saltan (CUINA) no',
    function () {
      var f = [
        ['RESIDENT', 'ESMORZARS'],
        ['A', 'LLET + PA'],
      ];
      f.lectura = { errores: 2 };
      var cuina = [['x']];
      cuina.lectura = { errores: 50 };
      eq(
        ESM.analizarHojas(
          [
            { nombre: 'Planta 2', filas: f },
            { nombre: 'CUINA', filas: cuina },
          ],
          3,
          2026,
          1,
          {},
        ).lectura.errores,
        2,
      );
    },
  );

  /* ---------- Full Calcul (R-73) ---------- */
  var CAB_CALCUL = ['Mes', 'Sencers Cole', 'Mitjos Cole', 'Sencers Resi', 'Mitjos Resi'];
  P(
    'M.4 · full Calcul: un paràmetre fuera de 0-100 se ignora (sale el aviso de «paràmetres per defecte») y una cifra de mes de 1e15 queda vacía y se avisa',
    function () {
      var ws = hoja([
        ['Any contracte 2026'],
        ['Bonificació per menú sencer', 1e308],
        ['Bonificació per menú mitjà', 2],
        CAB_CALCUL,
        ['Octubre 2026', 1e15, 5, 6, 7],
        ['Novembre 2026', 1, 2, 3, 4],
      ]);
      var r = CAL.leeContracte(FX, { SheetNames: ['Calcul'], Sheets: { Calcul: ws } }, 'calcul.xlsx');
      eq(
        [
          r.params.bonif_sencer,
          r.params_per_defecte.bonif_sencer,
          r.params.bonif_mitja,
          r.params_per_defecte.bonif_mitja,
        ],
        [1, true, 2, false],
      );
      eq(
        [r.files['10'].valors, r.files['11'].valors, r.lectura.cantidades],
        [[null, 5, 6, 7], [1, 2, 3, 4], 2],
      );
    },
  );

  /* ---------- Excel que sale de la app: nada de fórmulas ---------- */
  P(
    'M.4 · informes Excel: un texto que empieza por = + - @ se escribe como texto (inlineStr), nunca como fórmula; al reabrirlo en Excel no se ejecuta',
    function () {
      var peligrosos = ['=1+1', '+SUM(A1)', '-2+3', '@SUM(A1)', "=cmd|'/C calc'!A0", '=HYPERLINK("a","b")'];
      var bytes = XLSXW.crear({
        hojas: [
          {
            nombre: 'Prova',
            celdas: peligrosos.map(function (t, i) {
              return { r: i + 1, c: 1, v: t };
            }),
          },
        ],
      });
      var xml = new TextDecoder().decode(bytes),
        celdas = xml.match(/<c r="A\d+"[^>]*>/g) || [];
      eq(
        [
          celdas.length,
          celdas.every(function (c) {
            return /t="inlineStr"/.test(c);
          }),
          /<f[ >]/.test(xml),
          /<f>/.test(xml),
        ],
        [6, true, false, false],
      );
    },
  );
  P(
    'M.4 · informes Excel: un número no finito (NaN, Infinity) se rechaza al escribir en vez de producir un archivo roto',
    function () {
      var e = falla(function () {
          XLSXW.crear({ hojas: [{ nombre: 'Prova', celdas: [{ r: 1, c: 1, v: NaN }] }] });
        }),
        e2 = falla(function () {
          XLSXW.crear({ hojas: [{ nombre: 'Prova', celdas: [{ r: 1, c: 1, v: Infinity }] }] });
        });
      eq([!!e, !!e2], [true, true]);
    },
  );
})();
