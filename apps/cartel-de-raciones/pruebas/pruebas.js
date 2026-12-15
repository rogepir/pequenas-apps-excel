/* =====================================================================
   PRUEBAS · Casos de prueba de Racions Menjador (pruebas/pruebas.html)
   El resultado esperado de cada caso está calculado a mano con datos inventados (docs/CASOS_PRUEBA.md),
   nunca copiado de lo que devuelve el código.
   ===================================================================== */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual;
  var canon = function (o) {
    return JSON.stringify(o, function (k, v) {
      return v && typeof v === 'object' && !Array.isArray(v)
        ? Object.keys(v)
            .sort()
            .reduce(function (a, x) {
              a[x] = v[x];
              return a;
            }, {})
        : v;
    });
  };

  /* ================= Reglas (docs/CASOS_PRUEBA.md) ================= */
  P('R-01 (C1): "Crema de carbassa" PRIMERO -> 2 cullerades', function () {
    eq(RACIONS.suggereix('Crema de carbassa', 'PRIMERO'), '2 cullerades');
  });
  P('R-01 (C2): "Lluç a la planxa" SEGUNDO -> 1 tall', function () {
    eq(RACIONS.suggereix('Lluç a la planxa', 'SEGUNDO'), '1 tall');
  });
  P('R-01 (C3): PLANXA siempre 1 unitat, diga lo que diga el plato', function () {
    eq(RACIONS.suggereix('Sopa de peix', 'PLANXA'), '1 unitat');
  });
  P(
    'R-01 (C4): plato sin palabra clave: PRIMERO 2 cullerades, SEGUNDO 1 unitat, servicio desconocido vacío',
    function () {
      eq(
        [
          RACIONS.suggereix('Plat estrany', 'PRIMERO'),
          RACIONS.suggereix('Plat estrany', 'SEGUNDO'),
          RACIONS.suggereix('Plat estrany', 'POSTRES'),
        ],
        ['2 cullerades', '1 unitat', ''],
      );
    },
  );
  P('R-01: servicio "constructor" no rompe (sin prototipos)', function () {
    eq(RACIONS.suggereix('x', 'constructor'), '');
  });
  P('R-06 (C5): alto de caja: 3 filas 86,01 pt · 2 filas 123,4 pt · 1 fila 123,4 pt', function () {
    eq(
      [CARTEL.alcadaCaixa(3), CARTEL.alcadaCaixa(2), CARTEL.alcadaCaixa(1)].map(function (v) {
        return Math.round(v * 100) / 100;
      }),
      [86.01, 123.4, 123.4],
    );
  });
  P('R-06: ambas columnas comparten el alto de la más llena (1 primero + 3 segundos)', function () {
    var c = CARTEL.rectanglesCaixes(1, 3);
    eq([c[0].length, c[1].length, c[0][0][3] === c[1][0][3]], [1, 3, true]);
  });
  P('R-08 (C6): fechas en catalán', function () {
    eq(
      [
        CARTEL.dataEnCatala('2026-09-02'),
        CARTEL.dataEnCatala('2027-04-01'),
        CARTEL.dataEnCatala('2026-08-31'),
        CARTEL.dataEnCatala('2026-03-15'),
        CARTEL.dataEnCatala('2026-10-05'),
      ],
      [
        '2 de setembre de 2026',
        "1 d'abril de 2027",
        "31 d'agost de 2026",
        '15 de març de 2026',
        "5 d'octubre de 2026",
      ],
    );
  });
  P(
    'R-07 (C7): un solo plato "Sopa"/"2 cullerades" en caja de 123,4 pt: cuerpo del nombre = 42 (tope)',
    function () {
      eq(
        CARTEL.cosComu([{ rect: CARTEL.rectanglesCaixes(1, 0)[0][0], nom: 'Sopa', racio: '2 cullerades' }]),
        42,
      );
    },
  );
  P('R-07: el cuerpo común es el del nombre más largo (todos iguales)', function () {
    var r = CARTEL.rectanglesCaixes(2, 0)[0];
    var corto = CARTEL.mesura(r[0], 'Sopa', '2 cullerades').cos;
    var comu = CARTEL.cosComu([
      { rect: r[0], nom: 'Sopa', racio: '2 cullerades' },
      { rect: r[1], nom: 'Macarrons a la bolonyesa amb formatge i verdures', racio: '3-4 cullerades' },
    ]);
    eq(comu < corto, true);
  });
  P('R-05 (C8): filas en blanco no dibujan caja (1 plato + 2 filas vacías = 1 caja)', function () {
    eq(
      CARTEL.disposicio(
        [
          ['Sopa', '2 cullerades'],
          ['', ''],
          ['   ', '1 pinça'],
        ],
        [],
        '2026-09-02',
      ).caixes.length,
      1,
    );
  });
  P('R-04 (C9): ancla lunes 07/09/2026 = semana 3, 5 semanas: 23/09 -> 5, 05/10 -> 2', function () {
    var a = { dilluns: '2026-09-07', setmana: 3 };
    eq(
      [
        ROTACIO.setmanaDe('2026-09-23', 5, a),
        ROTACIO.setmanaDe('2026-10-05', 5, a),
        ROTACIO.setmanaDe('2026-09-07', 5, a),
      ],
      [5, 2, 3],
    );
  });
  P('R-04 (C10): sábado 12/09/2026 propone el lunes 14/09 y domingo 13/09 también', function () {
    eq(
      [ROTACIO.diaDeMenu('2026-09-12'), ROTACIO.diaDeMenu('2026-09-13'), ROTACIO.diaDeMenu('2026-09-11')],
      ['2026-09-14', '2026-09-14', '2026-09-11'],
    );
  });
  P('R-04: sin ancla siempre semana 1', function () {
    eq(ROTACIO.setmanaDe('2026-11-15', 5, null), 1);
  });
  P('R-04: cambio de horario de verano no desplaza la semana (28/03 -> 30/03/2026)', function () {
    eq(ROTACIO.setmanaDe('2026-03-30', 5, { dilluns: '2026-03-23', setmana: 2 }), 3);
  });

  P('R-04: tabla de fechas calculada a mano (ancla lunes 02/11/2026 = semana 2, 4 semanas)', function () {
    var a = { dilluns: '2026-11-02', setmana: 2 },
      casos = [
        ['2026-11-02', 2],
        ['2026-11-09', 3],
        ['2026-11-16', 4],
        ['2026-11-23', 1],
        ['2026-11-30', 2],
        ['2026-10-26', 1],
        ['2026-10-19', 4],
        ['2027-01-01', 2],
      ];
    eq(
      casos.map(function (c) {
        return ROTACIO.setmanaDe(c[0], 4, a);
      }),
      casos.map(function (c) {
        return c[1];
      }),
    );
  });
  P('R-04: posicio() da fecha, semana y día (domingo 22/11/2026 -> lunes 23/11, semana 1)', function () {
    eq(ROTACIO.posicio('2026-11-22', 4, { dilluns: '2026-11-02', setmana: 2 }), {
      data: '2026-11-23',
      setmana: 1,
      dia: 'DILLUNS',
    });
  });
  P('R-01: seis platos inventados dan la ración esperada', function () {
    eq(
      [
        ['Crema de carbassa', 'PRIMERO'],
        ['Arròs amb verdures', 'PRIMERO'],
        ['Amanida de temporada', 'VERDURA'],
        ['Hamburguesa de vedella', 'SEGUNDO'],
        ['Truita de patata', 'SEGUNDO'],
        ['Estofat de llenties', 'SEGUNDO'],
      ].map(function (c) {
        return RACIONS.suggereix(c[0], c[1]);
      }),
      ['2 cullerades', '3-4 cullerades', '1 pinça', '2 unitats', '1 tall', '2-3 cullerades'],
    );
  });
  P(
    'Cartel: lleva el título fijo, el pie, «1r plat», «2n plat» y la fecha (cuatro cajas = cuatro platos)',
    function () {
      var m = CARTEL.disposicio(
        [
          ['Sopa', '2 cullerades'],
          ['Macarrons', '3-4 cullerades'],
        ],
        [
          ['Pollastre', '1 unitat'],
          ['Truita', '1 tall'],
        ],
        '2026-11-24',
      );
      var t = m.textos.map(function (x) {
        return x.text;
      });
      eq(
        [
          m.caixes.length,
          t.indexOf('Avui al menjador') > -1,
          t.indexOf('24 de novembre de 2026') > -1,
          t.indexOf('RACIONS') > -1,
        ],
        [4, true, true, true],
      );
    },
  );

  /* ================= Datos sucios y casos trampa ================= */
  function graella() {
    // semana 1 mínima, bloque en la columna 1
    return [
      ['SETMANA 1'],
      ['DILLUNS', 'PRIMERO', 'Sopa'],
      ['', 'PRIMERO', 'NADA'],
      ['', 'SEGUNDO', 'Pollastre'],
    ];
  }
  P('R-02 (T1): platos NADA/X/-/vacío no salen', function () {
    var g = graella();
    g.push(['', 'SEGUNDO', ' x '], ['', 'SEGUNDO', '-'], ['', 'SEGUNDO', ''], ['', 'PLANXA', 'nadas']);
    var d = ROTACIO.llegeix([g]).rotacio[1].DILLUNS;
    eq([d.primers.length, d.segons.length], [1, 1]);
  });
  P('R-02 (T2): etiquetas en minúsculas y con espacios se reconocen', function () {
    var r = ROTACIO.llegeix([[['setmana 2'], [' dilluns ', ' primero ', '  Sopa  ']]]).rotacio;
    eq(r[2].DILLUNS.primers, [['Sopa', 'PRIMERO']]);
  });
  P('R-03/A1 (T3): 4 primeros -> salen 3 y el 4º se avisa como recortado', function () {
    var g = graella();
    g.push(['', 'PRIMERO', 'B'], ['', 'PRIMERO', 'C'], ['', 'PRIMERO', 'D']);
    var r = ROTACIO.llegeix([g]).rotacio,
      p = ROTACIO.platsDelDia(r, 1, 'DILLUNS');
    eq([p.primers.length, p.recortats], [3, ['D']]);
  });
  P('A2 (T4): plato con servicio desconocido no desaparece en silencio', function () {
    var g = graella();
    g.push(['', 'POSTRES', 'Fruita']);
    var r = ROTACIO.llegeix([g]);
    eq([r.ignorades.length, r.ignorades[0].plat, r.ignorades[0].motiu], [1, 'Fruita', 'servei desconegut']);
  });
  P('D-02 (T5): un plato con #N/A de Excel no llega al cartel y se avisa', function () {
    var g = graella();
    g.push(['', 'PRIMERO', '#N/A']);
    var r = ROTACIO.llegeix([g]);
    eq([r.rotacio[1].DILLUNS.primers.length, r.ignorades[0].plat], [1, '#N/A']);
  });
  P('R-02 (T6): hoja sin bloques SETMANA -> error claro', function () {
    var error = false;
    try {
      ROTACIO.llegeix([
        [
          ['hola', null],
          [null, 'x'],
        ],
      ]);
    } catch (e) {
      error = /no sembla un full de rotació/.test(e.message);
    }
    eq(error, true);
  });
  P('R-02 (T7): hoja vacía o con filas nulas no rompe', function () {
    var error = false;
    try {
      ROTACIO.llegeix([[], [null, []]]);
    } catch {
      error = true;
    }
    eq(error, true);
  });
  P('D-03 (T8): un plato "<img src=x onerror=alert(1)>" se muestra como texto, no como HTML', function () {
    var malo = '<img src=x onerror=alert(1)>';
    var svg = CARTEL_SVG.crear(CARTEL.disposicio([[malo, '=1+1']], [], '2026-09-02'));
    var hay = svg.textContent.indexOf('<img') > -1 && svg.textContent.indexOf('onerror=alert(1)>') > -1; // el nombre se parte en 2 líneas
    eq(
      [
        hay,
        svg.querySelectorAll('img, script, foreignObject').length,
        svg.querySelectorAll('[onerror]').length,
      ],
      [true, 0, 0],
    );
  });
  P('R-07 (T9): un nombre sin espacios imposible de partir se escribe a 8 pt sin romper', function () {
    var m = CARTEL.disposicio([['A'.repeat(80), '1 unitat']], [], '2026-09-02');
    eq(m.cos, 8);
  });

  /* ================= Carga a demanda de SheetJS (R.1 · velocidad). No toca ningún cálculo ================= */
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
  P('R.1: la librería Excel no se pide mientras nadie la necesita', function () {
    var d = falsoDoc();
    XLSX_DEMANDA.crea(d, {});
    eq([d.creados.length, d.head.anadidos.length], [0, 0]);
  });
  P(
    'R.1: dos peticiones seguidas comparten UN solo script y las dos reciben la librería al cargar',
    function () {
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
      eq(
        [d.creados.length, d.head.anadidos.length, rec.length],
        [1, 1, 0],
        'antes de que termine la descarga',
      );
      w.XLSX = { v: 1 };
      d.creados[0].onload();
      eq(rec, ['a1', 'b1']);
    },
  );
  P(
    'R.1: con la librería ya cargada, pedirla otra vez responde al momento y no crea otro script',
    function () {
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
    },
  );
  P(
    'R.1: si el script falla, todos los que esperaban reciben el error, se retira el script y se puede reintentar',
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
  P('R.1: un script que carga pero no deja la librería disponible se trata como fallo', function () {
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
    'R.1: se crea un único <script> clásico cuyo src es siempre lib/xlsx.full.min.js (la ruta no se puede cambiar)',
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

  /* ================= R.4 · Seguridad y robustez: archivos raros y datos del navegador. No toca ningún cálculo ================= */
  function xlsxFalso() {
    // lo mínimo de SheetJS que usa ROTACIO.graelles: decode_cell('B3') -> {r: 2, c: 1}
    return {
      utils: {
        decode_cell: function (ref) {
          var m = /^([A-Z]+)(\d+)$/.exec(ref),
            c = 0;
          m[1].split('').forEach(function (ch) {
            c = c * 26 + ch.charCodeAt(0) - 64;
          });
          return { r: +m[2] - 1, c: c - 1 };
        },
      },
    };
  }
  function libroDe(celdas, extra) {
    var ws = {};
    Object.keys(celdas).forEach(function (k) {
      ws[k] = celdas[k];
    });
    Object.keys(extra || {}).forEach(function (k) {
      ws[k] = extra[k];
    });
    return { SheetNames: ['H'], Sheets: { H: ws } };
  }
  function celdasRot(plat, servei) {
    return {
      A1: { t: 's', v: 'SETMANA 1' },
      A2: { t: 's', v: 'DILLUNS' },
      B2: { t: 's', v: servei || 'PRIMERO' },
      C2: plat,
    };
  }
  function llegeixCeldas(plat, servei) {
    return ROTACIO.llegeix(ROTACIO.graelles(xlsxFalso(), libroDe(celdasRot(plat, servei))));
  }

  P(
    'D-02 (T10): una celda de error REAL de Excel (SheetJS da el número 42, no el texto) no entra como plato "42"',
    function () {
      var r = llegeixCeldas({ t: 'e', v: 42, w: '#N/A' });
      eq(
        [
          r.rotacio[1] ? r.rotacio[1].DILLUNS.primers.length : 0,
          r.ignorades.length,
          r.ignorades[0].plat,
          r.ignorades[0].motiu,
        ],
        [0, 1, '#N/A', "error de fórmula d'Excel"],
      );
    },
  );
  P(
    'D-02 (T10b): los 7 códigos de error de Excel se reconocen aunque la celda no traiga su texto',
    function () {
      var codis = {
          0: '#NULL!',
          7: '#DIV/0!',
          15: '#VALUE!',
          23: '#REF!',
          29: '#NAME?',
          36: '#NUM!',
          42: '#N/A',
        },
        mal = [];
      Object.keys(codis).forEach(function (k) {
        var g = ROTACIO.graelles(xlsxFalso(), libroDe(celdasRot({ t: 'e', v: +k })))[0];
        if (g[1][2] !== codis[k]) mal.push(k + '->' + g[1][2]);
      });
      eq(mal, []);
    },
  );
  P('D-02 (T11): una fórmula sin valor guardado no desaparece en silencio: se avisa', function () {
    var r = llegeixCeldas({ t: 's', f: 'A1&"x"' });
    eq([r.ignorades.length, /fórmula sense valor/.test(r.ignorades[0].motiu)], [1, true]);
  });
  P(
    'D-04 (T12): una fila TOTAL / SUBTOTAL / Suma / Resum colada en un bloque no sale como plato y se avisa',
    function () {
      var g = graella();
      ['TOTAL', 'Subtotal', 'SUMA', 'Total plats', 'resum'].forEach(function (t) {
        g.push(['', 'PRIMERO', t]);
      });
      g.push(['', 'PRIMERO', 'Totopos amb tomàquet'], ['', 'PRIMERO', 'Sumac']);
      var r = ROTACIO.llegeix([g]),
        d = r.rotacio[1].DILLUNS;
      eq(
        [
          d.primers.map(function (p) {
            return p[0];
          }),
          r.ignorades.length,
          r.ignorades[0].motiu,
        ],
        [['Sopa', 'Totopos amb tomàquet', 'Sumac'], 5, 'fila de total o resum'],
      );
    },
  );
  P(
    'R-02 (T13): espacio de ancho cero, nbsp, tabuladores y saltos de línea dentro de una celda',
    function () {
      var g = graella();
      g.push(
        ['', 'PRIMERO', '​'],
        ['', 'PRIMERO', '   '],
        ['', 'SEGUNDO', 'Arròs\namb\tverdures'],
        ['', 'SEGUNDO', 'Pa‮\u0007 amb oli'],
      );
      var d = ROTACIO.llegeix([g]).rotacio[1].DILLUNS;
      eq(
        [
          d.primers.length,
          d.segons.map(function (p) {
            return p[0];
          }),
        ],
        [1, ['Pollastre', 'Arròs amb verdures', 'Pa amb oli']],
      );
    },
  );
  P('R-02 (T14): un nombre de 500 letras se recorta a 120 SIN partir un emoji, y se avisa', function () {
    var g = graella();
    g.push(['', 'PRIMERO', 'x'.repeat(500)], ['', 'PRIMERO', '😀'.repeat(200)]);
    var r = ROTACIO.llegeix([g]),
      p = r.rotacio[1].DILLUNS.primers;
    eq(
      [
        p[1][0].length,
        p[2][0].length,
        Array.from(p[2][0]).length,
        /^(?:😀)+$/.test(p[2][0]),
        r.ignorades.length,
        r.ignorades[0].plat.length <= 120,
      ],
      [120, 120, 60, true, 2, true],
    );
  });
  P(
    'R-02 (T15): tope de 30 platos por día y columna y de 60 semanas; lo que sobra se avisa, no se calla',
    function () {
      var g = [['SETMANA 1'], ['DILLUNS']];
      for (var i = 0; i < 40; i++) g.push(['', 'PRIMERO', 'P' + i]);
      var r = ROTACIO.llegeix([g]);
      eq(
        [r.rotacio[1].DILLUNS.primers.length, r.ignorades.length, /massa plats/.test(r.ignorades[0].motiu)],
        [30, 10, true],
      );
      var sem = [[]];
      for (var s = 1; s <= 70; s++) {
        sem[0].push('SETMANA ' + s, '', '');
      }
      sem.push([]);
      for (var s2 = 0; s2 < 70; s2++) sem[1].push('DILLUNS', 'PRIMERO', 'Plat ' + s2);
      var r2 = ROTACIO.llegeix([sem]);
      eq(
        [Object.keys(r2.rotacio).length, r2.ignorades.length, /massa setmanes/.test(r2.ignorades[0].motiu)],
        [60, 10, true],
      );
    },
  );
  P(
    'R-02 (T16): una cabecera "SETMANA 99999999999999999999999" no es una semana (no cabría como clave al guardar)',
    function () {
      var g = [['SETMANA 99999999999999999999999'], ['DILLUNS', 'PRIMERO', 'Sopa']],
        error = null;
      try {
        ROTACIO.llegeix([g]);
      } catch (e) {
        error = e;
      }
      eq([!!error, error && error.usuari === true], [true, true]);
    },
  );
  P(
    'R.4 (T17): una hoja con una celda en XFD1048576 no se recorre entera: tope de filas y columnas, con aviso',
    function () {
      var celdas = celdasRot({ t: 's', v: 'Sopa' });
      celdas.XFD1048576 = { t: 's', v: 'fin' };
      celdas.AAA3 = { t: 's', v: 'lejos' };
      var g = ROTACIO.graelles(xlsxFalso(), libroDe(celdas))[0];
      eq(
        [g.length <= ROTACIO.MAX_FILES, ampladaDe(g) <= ROTACIO.MAX_COLS, /full molt gran/.test(g.retallada)],
        [true, true, true],
      );
      var r = ROTACIO.llegeix([g]);
      eq(
        [
          r.rotacio[1].DILLUNS.primers[0][0],
          r.ignorades.some(function (x) {
            return /full molt gran/.test(x.motiu);
          }),
        ],
        ['Sopa', true],
      );
    },
  );
  function ampladaDe(g) {
    return g.reduce(function (m, f) {
      return Math.max(m, f ? f.length : 0);
    }, 0);
  }
  P(
    'R.4 (T17b): una hoja normal no se marca como recortada y SheetJS con sheetRows (!fullref igual a !ref) tampoco',
    function () {
      var g = ROTACIO.graelles(
        xlsxFalso(),
        libroDe(celdasRot({ t: 's', v: 'Sopa' }), { '!ref': 'A1:C2', '!fullref': 'A1:C2' }),
      )[0];
      eq(g.retallada, undefined);
    },
  );

  function zip(entrades, midaDescomprimida) {
    // un .zip mínimo: cabecera local + directorio central + final; solo importan las mediades declaradas
    var n = entrades,
      buf = new Uint8Array(4 + 46 * n + 22),
      dv = new DataView(buf.buffer);
    buf.set([0x50, 0x4b, 3, 4], 0);
    for (var i = 0; i < n; i++) {
      dv.setUint32(4 + 46 * i, 0x02014b50, true);
      dv.setUint32(4 + 46 * i + 24, midaDescomprimida, true);
    }
    dv.setUint32(4 + 46 * n, 0x06054b50, true);
    dv.setUint16(4 + 46 * n + 10, n, true);
    dv.setUint32(4 + 46 * n + 12, 46 * n, true);
    dv.setUint32(4 + 46 * n + 16, 4, true);
    return buf;
  }
  function motiuFitxer(bytes) {
    try {
      ROTACIO.comprovaFitxer(bytes);
      return 'ok';
    } catch (e) {
      return e.usuari === true ? e.message : 'ERROR-SIN-MENSAJE ' + e.message;
    }
  }
  P(
    'R.4 (T18): el archivo se comprueba antes de abrirlo: vacío, no es Excel, Excel antiguo, cortado, ZIP trampa',
    function () {
      var m = {
        buit: motiuFitxer(new Uint8Array(0)),
        png: motiuFitxer(
          new Uint8Array([
            0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
            0, 0,
          ]),
        ),
        ole: motiuFitxer(
          new Uint8Array([
            0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
          ]),
        ),
        tallat: motiuFitxer(new Uint8Array([0x50, 0x4b, 3, 4].concat(new Array(60).fill(7)))),
        bo: motiuFitxer(zip(3, 5000)),
        bomba: motiuFitxer(zip(2, 40 * 1024 * 1024)),
        moltesParts: motiuFitxer(zip(6000, 10)),
      };
      eq(
        [
          m.bo,
          /buit/.test(m.buit),
          /no és un Excel/.test(m.png),
          /antic|contrasenya/.test(m.ole),
          /malmès/.test(m.tallat),
          /massa gran/.test(m.bomba),
          /massa parts/.test(m.moltesParts),
        ],
        ['ok', true, true, true, true, true, true],
      );
    },
  );

  var BONA = {
    rotacio: { 1: { DILLUNS: { primers: [['Sopa', 'PRIMERO']], segons: [['Pollastre', 'SEGUNDO']] } } },
    ignorades: [],
  };
  P('R-10 (T19): lo guardado en el navegador con forma cambiada se rechaza sin lanzar error', function () {
    var malos = [
        null,
        undefined,
        [],
        'x',
        5,
        true,
        {},
        { rotacio: null },
        { rotacio: [] },
        { rotacio: {} },
        { rotacio: 'x' },
        { rotacio: { 1: null } },
        { rotacio: { 1: { DILLUNS: null } } },
        { rotacio: { 1: { DILLUNS: 5 } } },
        { rotacio: { 1: { DILLUNS: { primers: 'x', segons: [] } } } },
        { rotacio: { 1: { DILLUNS: { primers: [], segons: [[1, 2]] } } } },
        { rotacio: { 1: { DILLUNS: { primers: [['a']], segons: [] } } } },
        { rotacio: { x: { DILLUNS: { primers: [], segons: [] } } } },
        { rotacio: { 1: { SABADO: { primers: [], segons: [] } } } },
        { rotacio: { 1: { __proto__: { primers: [], segons: [] } } } },
        { rotacio: { '1e+23': { DILLUNS: { primers: [], segons: [] } } } },
      ],
      erroneos = [];
    malos.forEach(function (o, i) {
      try {
        if (ROTACIO.valida(o) !== null) erroneos.push(i);
      } catch {
        erroneos.push('lanza ' + i);
      }
    });
    eq(erroneos, []);
    eq(ROTACIO.valida(BONA) !== null, true, 'la buena sigue valiendo');
  });
  P(
    'R-10 (T20): topes al leer: 61 semanas, 31 platos en un día, un plato de 121 letras o un valor de megas no se aceptan',
    function () {
      var sem = {};
      for (var s = 1; s <= 61; s++) sem[s] = BONA.rotacio[1];
      var muchos = [];
      for (var i = 0; i < 31; i++) muchos.push(['P' + i, 'PRIMERO']);
      var cos = function (primers) {
        return { rotacio: { 1: { DILLUNS: { primers: primers, segons: [] } } } };
      };
      var grans = [];
      for (var j = 0; j < 30; j++) grans.push(['y'.repeat(120), 'PRIMERO']);
      var mucho = { rotacio: {} };
      for (var w = 1; w <= 60; w++) {
        mucho.rotacio[w] = {};
        ROTACIO.DIES.forEach(function (d) {
          mucho.rotacio[w][d] = { primers: grans, segons: grans };
        });
      }
      eq(
        [
          ROTACIO.valida({ rotacio: sem }),
          ROTACIO.valida(cos(muchos)),
          ROTACIO.valida(cos([['z'.repeat(121), 'PRIMERO']])),
          ROTACIO.valida(cos([['p'.repeat(4000000), 'PRIMERO']])),
          ROTACIO.valida(mucho),
        ],
        [null, null, null, null, null],
      );
      eq(ROTACIO.valida(cos(grans)) !== null, true, '30 platos de 120 letras sí');
    },
  );
  P('R-10 (T21): los avisos guardados se limpian: no objetos, máximo 50, textos recortados', function () {
    var o = {
      rotacio: BONA.rotacio,
      ignorades: [
        null,
        5,
        'x',
        { plat: 'z'.repeat(300000), motiu: 'm'.repeat(1000), servei: 7, setmana: 'a' },
      ].concat(new Array(80).fill({ plat: 'a', motiu: 'b', servei: 'c', dia: 'DILLUNS', setmana: 1 })),
    };
    var v = ROTACIO.valida(o);
    eq(
      [
        v.ignorades.length,
        v.ignorades[0].plat.length,
        v.ignorades[0].motiu.length,
        v.ignorades[0].servei,
        v.ignorades[0].setmana,
      ],
      [1 + 0 + 0 + 0 + 46, 120, 80, '', 0].map(function (x, i) {
        return i === 0 ? 47 : x;
      }),
    );
    eq(ROTACIO.valida({ rotacio: BONA.rotacio, ignorades: { a: 1 } }).ignorades, []);
  });
  P(
    'R-04/R-10 (T22): un ancla guardada solo vale si es un lunes real entre 2000 y 2100 y la semana un entero >= 0',
    function () {
      var bona = { dilluns: '2026-09-07', setmana: 3 };
      var malas = [
        null,
        'x',
        5,
        [],
        {},
        { dilluns: '2026-13-45', setmana: 1 },
        { dilluns: '2026-09-09', setmana: 1 },
        { dilluns: '9999-12-27', setmana: 1 },
        { dilluns: '1999-12-27', setmana: 1 },
        { dilluns: '2026-09-07', setmana: -7 },
        { dilluns: '2026-09-07', setmana: 1.5 },
        { dilluns: '2026-09-07', setmana: 1e300 },
        { dilluns: '2026-09-07', setmana: '3' },
        { dilluns: 20260907, setmana: 1 },
        { setmana: 1 },
      ];
      eq(
        malas.filter(function (a) {
          return ROTACIO.anclaValida(a) !== null;
        }).length,
        0,
      );
      eq(ROTACIO.anclaValida(bona), bona);
      eq(
        ROTACIO.anclaValida({ dilluns: ROTACIO.dilluns('2026-12-06'), setmana: 5 }) !== null,
        true,
        'lo que escribe la app siempre vale',
      );
    },
  );
  P('R.4 (T23): ROTACIO.resum habla bien en singular', function () {
    eq(
      [
        ROTACIO.resum({ 1: { DILLUNS: {} } }),
        ROTACIO.resum({ 1: { DILLUNS: {}, DIMARTS: {} }, 2: { DILLUNS: {} } }),
      ],
      ['1 setmana i 1 dia', '2 setmanes i 3 dies'],
    );
  });
  P(
    'A6 (T24): un nombre que no cabe en la caja ni a 8 pt se avisa; los normales no, y avisar no cambia el cartel',
    function () {
      var P1 = [
          ['A'.repeat(80), '1 unitat'],
          ['Macarrons a la bolonyesa amb formatge', '3 cullerades'],
          ['Sopa', ''],
        ],
        antes = canon(CARTEL.disposicio(P1, [], '2026-09-02'));
      eq(CARTEL.nomsQueSurten(P1, []), ['A'.repeat(80)]);
      eq(canon(CARTEL.disposicio(P1, [], '2026-09-02')), antes);
      eq(CARTEL.nomsQueSurten([['Sopa', '2 cullerades']], [['Pollastre', '1 unitat']]), []);
    },
  );
  P(
    'D-03 (T25): texto rarísimo en el cartel (emoji, RTL, controles, </text><script>) no rompe el SVG ni mete elementos activos',
    function () {
      var raros = [
        '😀 Paella 🦐',
        'שלום مرحبا',
        'a\u0000b\u0007c',
        '</text><script>alert(1)</script>',
        'x"\' onload=alert(1) <svg>',
        'áé'.repeat(30),
        '😀'.repeat(60),
      ];
      var svg = CARTEL_SVG.crear(
        CARTEL.disposicio(
          raros
            .map(function (t) {
              return [t, '=1+1'];
            })
            .slice(0, 3),
          raros
            .map(function (t) {
              return [t, 'x'];
            })
            .slice(3, 6),
          '2026-09-02',
        ),
      );
      eq(
        [
          svg.querySelectorAll('script, img, foreignObject, iframe').length,
          svg.querySelectorAll('[onload], [onerror]').length,
          svg.querySelectorAll('text').length > 6,
        ],
        [0, 0, true],
      );
      var un = CARTEL_SVG.crear(CARTEL.disposicio([[raros[6], '']], [], '2026-09-02'));
      eq(un.querySelectorAll('text').length > 4, true);
    },
  );

  BR.ejecutarPruebas(BR.$('#resultado'));
})();
