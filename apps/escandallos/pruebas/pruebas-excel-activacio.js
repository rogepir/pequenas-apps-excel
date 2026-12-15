/* Casos de prueba · Activación de producto, parte 3: el escritor del Excel (F-2b · R-40, R-45).
   Todos los datos son INVENTADOS. Cada prueba LEE DE VUELTA el .xlsx que acaba de escribir (con SheetJS) y lo compara
   con lo esperado, escrito a mano a partir de docs/REGLAS_NEGOCIO.md (R-27 … R-45). Las cabeceras se comparan con ACT.CABECERA_* (R-45:
   los textos exactos están pendientes de la plantilla definitiva), nunca con una copia escrita aquí.
   Necesita antes: SheetJS (window.XLSX, cargado a mano en pruebas.html: estas pruebas son síncronas), activacio-reglas.js y activacio-excel.js. No depende de las otras pruebas. */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual;

  /* ---------- datos de prueba (inventados) y ayudas ---------- */
  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }
  function prod(i, o) {
    return Object.assign(
      {
        cod_proveedor: 'ESRT' + pad(i),
        proveedor: 'PROVEÏDOR DE PROVA ' + i,
        cod_articulo: '9' + (100 + i),
        articulo: 'ARTICLE DE PROVA ' + i,
        precio: 1.5,
        um: 'UN',
        fecha_desde: '2026-05-24',
      },
      o || {},
    );
  }
  function entrada(i, o) {
    return Object.assign(
      { producto: prod(i), fecha_inicio: '2026-12-04', fecha_fin: '', accion: 'INCLUIR' },
      o || {},
    );
  }
  function llena(n) {
    var r = ACT.rondaVacia();
    for (var i = 1; i <= n; i++) {
      var x = ACT.anadir(r, entrada(i));
      eq(x.ok, true, 'preparando la línea ' + i);
      r = x.ronda;
    }
    return r;
  }
  var HOY = new Date(2026, 11, 6); // 06/12/2026
  function ronda(entradas) {
    var r = ACT.rondaVacia();
    entradas.forEach(function (e, i) {
      var x = ACT.anadir(r, e);
      eq(x.ok, true, 'preparando la línea ' + (i + 1));
      r = x.ronda;
    });
    return r;
  }
  function generar(r) {
    var g = ACT.generar(r, 'DEMO-08', HOY);
    eq(g.ok, true, 'generar');
    return g;
  }
  // escribe el Excel y lo vuelve a leer: lo que sale de aquí es lo que vería quien abre el archivo
  function leer(g) {
    var c = ACX.construir(XLSX, g);
    eq(c.ok, true, 'construir');
    return { c: c, wb: XLSX.read(c.bytes, { type: 'array', cellNF: true, bookFiles: true }) };
  }
  function filasDe(wb, nombre) {
    return XLSX.utils.sheet_to_json(wb.Sheets[nombre], {
      header: 1,
      raw: true,
      defval: null,
      blankrows: true,
    });
  }
  function xmlDe(wb, n) {
    var c = wb.files['xl/worksheets/sheet' + n + '.xml'].content;
    return typeof c === 'string' ? c : new TextDecoder().decode(c);
  }
  function celdas(ws) {
    return Object.keys(ws).filter(function (k) {
      return k.charAt(0) !== '!';
    });
  }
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
  // tres productos de ejemplo, con datos inventados (uno con la fecha de inicio pasada, uno con fin, uno de un día)
  var TRES = [
    entrada(1, { fecha_inicio: '2026-12-04', fecha_fin: '', accion: 'INCLUIR' }),
    entrada(2, { fecha_inicio: '2021-11-12', fecha_fin: '2026-12-31', accion: 'EXCLUIR' }),
    entrada(3, { fecha_inicio: '2026-12-04', fecha_fin: '2026-12-04', accion: 'INCLUIR' }),
  ];

  /* ================= R-40 · las dos hojas ================= */
  P('R-40: el libro tiene dos hojas, `Solicitud` y `Importación`, en este orden', function () {
    var l = leer(generar(ronda(TRES)));
    eq(l.wb.SheetNames, ['Solicitud', 'Importación']);
    eq(l.wb.SheetNames, [ACT.HOJA_SOLICITUD, ACT.HOJA_CARGA]);
  });
  P(
    'R-40: el archivo es un .xlsx de verdad (zip «PK») y trae el nombre de ACT.generar, sin el nombre de ningún artículo',
    function () {
      var g = generar(ronda(TRES)),
        c = leer(g).c;
      eq([c.bytes[0], c.bytes[1]], [0x50, 0x4b]);
      eq(c.archivo, '2026-12-06 activacio productes.xlsx');
      eq(c.archivo, g.archivo);
      eq(/ARTICLE|PROVEÏDOR|DEMO-08/.test(c.archivo), false);
      eq(c.mime, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      eq(BR.nombreSeguro(c.archivo), c.archivo, 'la descarga no cambia el nombre');
    },
  );
  P(
    'R-40: la hoja Solicitud tiene 9 columnas y la Carga 6; la cabecera de cada una es la de ACT.CABECERA_*',
    function () {
      var wb = leer(generar(ronda(TRES))).wb,
        s = filasDe(wb, 'Solicitud'),
        c = filasDe(wb, 'Importación');
      eq([s[0].length, c[0].length], [9, 6]);
      eq(s[0], ACT.CABECERA_SOLICITUD);
      eq(c[0], ACT.CABECERA_CARGA);
      eq([wb.Sheets['Solicitud']['!ref'], wb.Sheets['Importación']['!ref']], ['A1:I4', 'A1:F1']);
    },
  );

  /* ================= R-33 · una fila por producto, hacia abajo ================= */
  P(
    'R-33: 3 productos = cabecera + 3 filas, hacia abajo y en el orden en que se añadieron (nunca en la misma fila)',
    function () {
      var s = filasDe(leer(generar(ronda(TRES))).wb, 'Solicitud');
      eq(s.length, 4);
      eq(
        s.slice(1).map(function (f) {
          return [f[2], f[4]];
        }),
        [
          ['ESRT01', '9101'],
          ['ESRT02', '9102'],
          ['ESRT03', '9103'],
        ],
      );
    },
  );
  P('R-33: sin ninguna celda fuera de las 9 columnas ni de las filas de producto', function () {
    var ws = leer(generar(ronda(TRES))).wb.Sheets['Solicitud'];
    eq(celdas(ws).length, 4 * 9);
    eq(
      celdas(ws).every(function (k) {
        var p = XLSX.utils.decode_cell(k);
        return p.c <= 8 && p.r <= 3;
      }),
      true,
    );
  });
  P('R-33: quitar una línea de en medio deja las demás en su orden, sin hueco en el Excel', function () {
    var g = ACT.generar(ACT.quitar(ronda(TRES), 1).ronda, 'DEMO-08', HOY),
      s = filasDe(leer(g).wb, 'Solicitud');
    eq(
      s.slice(1).map(function (f) {
        return f[4];
      }),
      ['9101', '9103'],
    );
    eq(s.length, 3);
  });
  P('R-27/R-33: una ronda llena (20 productos) da 21 filas, A1:I21, y los 20 en orden', function () {
    var l = leer(generar(llena(20))),
      s = filasDe(l.wb, 'Solicitud');
    eq([s.length, l.wb.Sheets['Solicitud']['!ref']], [21, 'A1:I21']);
    eq(
      s.slice(1).map(function (f) {
        return f[4];
      }),
      llena(20).map(function (x) {
        return x.cod_articulo;
      }),
    );
  });

  /* ================= R-34 · código de centro en todas las filas · R-35 · centro ================= */
  P(
    'R-34: el código de centro y su descripción están en TODAS las filas del libro, no solo en la primera',
    function () {
      var s = filasDe(leer(generar(llena(20))).wb, 'Solicitud').slice(1);
      eq(
        s.filter(function (f) {
          return f[0] === 'DEMO-08' && f[1] === 'Colegio Cumbres de Cartón (demo) DEMO-08';
        }).length,
        20,
      );
    },
  );

  /* ================= fechas · R-31 ================= */
  P(
    'R-40: las fechas son texto dd/mm/aaaa, también las pasadas (R-30), nunca números ni fechas de Excel',
    function () {
      var ws = leer(generar(ronda(TRES))).wb.Sheets['Solicitud'];
      eq(
        ['G2', 'G3', 'G4'].map(function (k) {
          return ws[k].v;
        }),
        ['04/12/2026', '12/11/2021', '04/12/2026'],
      );
      eq(
        ['G2', 'G3', 'G4', 'H3', 'H4'].map(function (k) {
          return ws[k].t;
        }),
        ['s', 's', 's', 's', 's'],
      );
      eq([ws.H3.v, ws.H4.v], ['31/12/2026', '04/12/2026']);
    },
  );
  P('R-31: la fecha fin sin dato es el guion «-», la celda existe y NO está vacía', function () {
    var ws = leer(generar(ronda([TRES[0]]))).wb.Sheets['Solicitud'];
    eq(Object.prototype.hasOwnProperty.call(ws, 'H2'), true, 'la celda existe');
    eq([ws.H2.t, ws.H2.v], ['s', '-']);
    eq(
      filasDe(XLSX.read(leer(generar(ronda([TRES[0]]))).c.bytes, { type: 'array' }), 'Solicitud')[1][7],
      '-',
    );
  });
  P('R-32: Incluir/Excluir sale como INCLUIR o EXCLUIR en mayúsculas, en la última columna', function () {
    var s = filasDe(leer(generar(ronda(TRES))).wb, 'Solicitud').slice(1);
    eq(
      s.map(function (f) {
        return f[8];
      }),
      ['INCLUIR', 'EXCLUIR', 'INCLUIR'],
    );
  });

  /* ================= R-40 · la hoja Importación va vacía de datos ================= */
  P(
    'R-40: la hoja Importación lleva SOLO los 6 títulos, también con 20 productos (la app no la rellena)',
    function () {
      var wb = leer(generar(llena(20))).wb,
        c = filasDe(wb, 'Importación');
      eq(c, [ACT.CABECERA_CARGA]);
      eq(celdas(wb.Sheets['Importación']).length, 6);
      eq(wb.Sheets['Importación']['!ref'], 'A1:F1');
    },
  );

  /* ================= R-42 · todo es TEXTO, nunca fórmula ================= */
  P(
    'R-42: todas las celdas de las dos hojas son texto (t = s), formato de texto, y ninguna lleva fórmula',
    function () {
      var wb = leer(generar(ronda(TRES))).wb;
      ['Solicitud', 'Importación'].forEach(function (n) {
        celdas(wb.Sheets[n]).forEach(function (k) {
          var c = wb.Sheets[n][k];
          eq([n, k, c.t, c.f === undefined, c.z], [n, k, 's', true, '@']);
        });
      });
    },
  );
  P(
    'R-42: los códigos con ceros delante o largos siguen siendo texto exacto (09101, 2319687634), no números',
    function () {
      var r = ronda([
        entrada(1, { producto: prod(1, { cod_articulo: '0009101', cod_proveedor: 'ESR0959' }) }),
        entrada(2, { producto: prod(2, { cod_articulo: 2319687634 }) }),
      ]);
      var s = filasDe(leer(generar(r)).wb, 'Solicitud').slice(1);
      eq(
        s.map(function (f) {
          return [f[2], f[4], typeof f[4]];
        }),
        [
          ['ESR0959', '0009101', 'string'],
          ['ESRT02', '2319687634', 'string'],
        ],
      );
    },
  );
  var PELIGROS = [
    '=1+1',
    '+SUM(A1:A9)',
    '-2+3',
    '@SUM(A1)',
    '=HYPERLINK("x","y")',
    '<script>alert(1)</script>',
    "=cmd|' /C calc'!A0",
    '==A1',
    '"=A1"',
  ];
  P(
    'R-42: un nombre que empieza por = + - @ o lleva <script> queda como TEXTO exacto en la celda, sin fórmula',
    function () {
      var r = ronda(
        PELIGROS.map(function (n, i) {
          return entrada(i + 1, { producto: prod(i + 1, { articulo: n, proveedor: n }) });
        }),
      );
      var wb = leer(generar(r)).wb,
        ws = wb.Sheets['Solicitud'];
      PELIGROS.forEach(function (n, i) {
        [
          ['D', n],
          ['F', n],
        ].forEach(function (par) {
          var c = ws[par[0] + (i + 2)];
          eq([n, c.t, c.v, c.f === undefined], [n, 's', par[1], true]);
        });
      });
      eq(
        filasDe(wb, 'Solicitud')
          .slice(1)
          .map(function (f) {
            return f[5];
          }),
        PELIGROS,
      );
    },
  );
  P(
    'R-42: el XML de las hojas no contiene ninguna fórmula (<f>) ni valor numérico (t="n") aunque los nombres lo parezcan',
    function () {
      var r = ronda(
          PELIGROS.map(function (n, i) {
            return entrada(i + 1, { producto: prod(i + 1, { articulo: n }) });
          }),
        ),
        wb = leer(generar(r)).wb;
      [1, 2].forEach(function (n) {
        var x = xmlDe(wb, n);
        eq([n, /<f[ >\/]/.test(x), /<c [^>]*t="n"/.test(x), /<script>/.test(x)], [n, false, false, false]);
      });
    },
  );
  P('R-42: acentos, ñ, ç y comas del nombre llegan tal cual (PROVEÏDOR, FUNDACIÓ, «A, S.L.»)', function () {
    var r = ronda([
      entrada(1, {
        producto: prod(1, { proveedor: 'PROVEÏDOR NYORDA, S.L.', articulo: 'CAÑA DE PROVA ·ç· 100G' }),
      }),
    ]);
    var f = filasDe(leer(generar(r)).wb, 'Solicitud')[1];
    eq(
      [f[1], f[3], f[5]],
      ['Colegio Cumbres de Cartón (demo) DEMO-08', 'PROVEÏDOR NYORDA, S.L.', 'CAÑA DE PROVA ·ç· 100G'],
    );
  });

  /* ================= anchos ================= */
  P('Brigada: los anchos de columna se ajustan al contenido (entre 8 y 45) en las dos hojas', function () {
    var largo = new Array(120).join('X'),
      r = ronda([entrada(1, { producto: prod(1, { articulo: largo }) })]);
    var wb = leer(generar(r)).wb;
    function an(n) {
      var out = [],
        re = /<col [^>]*width="([\d.]+)"/g,
        m,
        x = xmlDe(wb, n);
      while ((m = re.exec(x))) out.push(+m[1]);
      return out;
    }
    var s = an(1),
      c = an(2);
    eq([s.length, c.length], [9, 6]);
    eq(
      s.concat(c).every(function (w) {
        return w >= 8 && w <= 45;
      }),
      true,
    );
    eq(s[5], 45, 'un texto larguísimo se queda en el máximo');
    eq(s[0] < s[5] && s[1] > s[0], true, 'la descripción del centro es más ancha que el código de centro');
  });

  /* ================= R-28 · lo que entra no se toca ================= */
  P('R-28: construir no modifica lo que devolvió generar, y rondaSiguiente sigue vacía', function () {
    var g = generar(ronda(TRES)),
      antes = JSON.stringify(g);
    ACX.construir(XLSX, g);
    eq(JSON.stringify(g), antes);
    eq([g.rondaSiguiente.length, g.ronda.length], [0, 3]);
  });
  P(
    'R-28: dos rondas seguidas dan dos Excel distintos: el segundo tiene solo su producto, sin sumar el de la primera',
    function () {
      var g1 = generar(ronda(TRES.slice(0, 2))),
        g2 = ACT.generar(ACT.anadir(g1.rondaSiguiente, TRES[2]).ronda, 'DEMO-08', HOY);
      eq([filasDe(leer(g1).wb, 'Solicitud').length, filasDe(leer(g2).wb, 'Solicitud').length], [3, 2]);
    },
  );

  /* ================= forma mala · nada se escribe ================= */
  P(
    'FORMA: un resultado que no viene de un generar correcto no escribe nada (VACIA, null, sin hojas, fila ancha, sin nombre)',
    function () {
      var vacio = ACT.generar(ACT.rondaVacia(), 'DEMO-08', HOY),
        bueno = generar(ronda(TRES));
      var ancha = JSON.parse(JSON.stringify(bueno));
      ancha.hojas[0].filas[2].push('SOBRA');
      var sinNombre = Object.assign({}, bueno, { archivo: '' });
      var sinHojaNombre = JSON.parse(JSON.stringify(bueno));
      sinHojaNombre.hojas[1].nombre = '';
      [vacio, null, undefined, {}, { ok: true, hojas: [] }, ancha, sinNombre, sinHojaNombre].forEach(
        function (x, i) {
          var c = ACX.construir(XLSX, x);
          eq(
            [
              i,
              c.ok,
              c.motivos.map(function (m) {
                return m.codigo;
              }),
              c.bytes,
            ],
            [i, false, ['FORMA'], undefined],
          );
        },
      );
    },
  );
  P(
    'ESCRIBIR: si SheetJS falla al escribir (nombre de hoja prohibido), sale ESCRIBIR y no se entrega nada',
    function () {
      var g = JSON.parse(JSON.stringify(generar(ronda(TRES))));
      g.hojas[0].nombre = 'Hoja/mala';
      var llamadas = 0,
        e = ACX.entregar(XLSX, g, function () {
          llamadas++;
        });
      eq(
        [
          e.ok,
          e.motivos.map(function (m) {
            return m.codigo;
          }),
          llamadas,
        ],
        [false, ['ESCRIBIR'], 0],
      );
    },
  );

  /* ================= entrega (R-28: la ronda solo se vacía cuando ya se entregó) ================= */
  P(
    'R-28: entregar construye, entrega UNA vez el archivo (Blob xlsx con su nombre) y solo entonces dice ok',
    function () {
      var g = generar(ronda(TRES)),
        rec = [];
      var e = ACX.entregar(XLSX, g, function (blob, nombre, mime) {
        rec.push([blob instanceof Blob, blob.size > 1000, blob.type, nombre, mime]);
      });
      eq(e, { ok: true, motivos: [], archivo: '2026-12-06 activacio productes.xlsx' });
      eq(rec, [[true, true, ACX.MIME, '2026-12-06 activacio productes.xlsx', ACX.MIME]]);
    },
  );
  P('R-28: si la entrega falla (DESCARGA) NO sale ok: quien llama conserva la ronda', function () {
    var g = generar(ronda(TRES)),
      e = ACX.entregar(XLSX, g, function () {
        throw new Error('disco lleno');
      });
    eq(
      [
        e.ok,
        e.motivos.map(function (m) {
          return m.codigo;
        }),
      ],
      [false, ['DESCARGA']],
    );
    eq(g.rondaSiguiente.length, 0, 'generar no cambia: es quien llama el que decide cuándo tomarla');
  });
  P('R-28: con un resultado malo, entregar no llama a la entrega', function () {
    var n = 0,
      e = ACX.entregar(XLSX, ACT.generar(ACT.rondaVacia(), 'DEMO-08', HOY), function () {
        n++;
      });
    eq([e.ok, n], [false, 0]);
  });
  P(
    'descargar devuelve una promesa (lo que resuelve se comprueba en la carga real, no aquí: estas pruebas son síncronas)',
    function () {
      var p = ACX.descargar(ACT.generar(ACT.rondaVacia(), 'DEMO-08', HOY));
      eq(p instanceof Promise, true);
    },
  );

  /* ================= carga a demanda de SheetJS ================= */
  P('SheetJS a demanda: no se pide mientras nadie escribe un Excel', function () {
    var d = falsoDoc();
    ACX.crea(d, {});
    eq([d.creados.length, d.head.anadidos.length], [0, 0]);
  });
  P(
    'SheetJS a demanda: dos peticiones seguidas comparten UN solo script y reciben la librería al cargar',
    function () {
      var d = falsoDoc(),
        w = {},
        rec = [],
        c = ACX.crea(d, w);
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
      eq([d.creados.length, d.head.anadidos.length, rec.length], [1, 1, 0]);
      w.XLSX = { v: 1 };
      d.creados[0].onload();
      eq(rec, ['a1', 'b1']);
    },
  );
  P('SheetJS a demanda: con la librería ya cargada responde al momento y no crea otro script', function () {
    var d = falsoDoc(),
      w = { XLSX: { v: 2 } },
      rec = [],
      c = ACX.crea(d, w);
    c.demana(
      function (x) {
        rec.push(x.v);
      },
      function () {
        rec.push('error');
      },
    );
    eq([rec, d.creados.length], [[2], 0]);
  });
  P(
    'SheetJS a demanda: si el script falla, todos reciben el error, se retira el script y se puede reintentar',
    function () {
      var d = falsoDoc(),
        w = {},
        rec = [],
        c = ACX.crea(d, w);
      function ko(e) {
        rec.push(/lib\/xlsx\.full\.min\.js/.test(e.message));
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
      eq(d.creados.length, 2);
      w.XLSX = { v: 3 };
      d.creados[1].onload();
      eq(rec[2], 3);
    },
  );
  P('SheetJS a demanda: un script que carga pero no deja la librería se trata como fallo', function () {
    var d = falsoDoc(),
      rec = [],
      c = ACX.crea(d, {});
    c.demana(
      function () {
        rec.push('ok');
      },
      function () {
        rec.push('ko');
      },
    );
    d.creados[0].onload();
    eq(rec, ['ko']);
  });
  P(
    'SheetJS a demanda: un único <script> clásico, con src fijo ../lib/xlsx.full.min.js (la ruta no se puede cambiar)',
    function () {
      var d = falsoDoc(),
        c = ACX.crea(d, {}, 'otra-ruta.js'); // un tercer argumento se ignora
      c.demana(
        function () {},
        function () {},
      );
      eq(
        [d.creados[0].tag, d.creados[0].src, d.creados[0].type, d.head.anadidos[0] === d.creados[0]],
        ['script', '../lib/xlsx.full.min.js', undefined, true],
      );
      eq(ACX.RUTA, '../lib/xlsx.full.min.js');
    },
  );
})();
