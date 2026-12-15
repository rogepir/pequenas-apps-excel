/* Casos de prueba · Activación de producto (F-2c), parte 1: ronda, fechas, incluir/excluir, filas y código de centro (R-27 … R-34).
   Todos los datos son INVENTADOS. Los resultados esperados están escritos a mano a partir de docs/REGLAS_NEGOCIO.md (R-27 … R-45)
   (nunca copiados de lo que devuelve el código). La parte 2 está en pruebas-activacio-salida.js y comparte las ayudas de aquí. */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual;

  /* ---------- datos de prueba ---------- */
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
  function codigos(res) {
    return res.motivos.map(function (m) {
      return m.codigo;
    });
  }
  function lanza(fn) {
    try {
      fn();
      return false;
    } catch (e) {
      return true;
    }
  }
  var HOY = new Date(2026, 11, 6); // 06/12/2026

  /* ================= R-27 · tope de 20 ================= */
  P('R-27: caben 20 productos y el máximo es 20', function () {
    eq(ACT.MAX_PRODUCTOS, 20);
    eq(llena(20).length, 20);
  });
  P('R-27: el producto 21 NO entra, avisa con TOPE y la ronda sigue siendo la misma de 20', function () {
    var r = llena(20),
      x = ACT.anadir(r, entrada(21));
    eq([x.ok, codigos(x), x.ronda === r, x.ronda.length], [false, ['TOPE'], true, 20]);
  });
  P('R-27: con la ronda llena, un repetido o un dato malo también dice TOPE (el tope manda)', function () {
    var r = llena(20);
    eq(codigos(ACT.anadir(r, entrada(1))), ['TOPE'], 'repetido');
    eq(codigos(ACT.anadir(r, entrada(21, { fecha_inicio: 'xx' }))), ['TOPE'], 'fecha mala');
  });
  P('R-27: al quitar una línea vuelve a haber hueco para una', function () {
    var r = ACT.quitar(llena(20), 5).ronda,
      x = ACT.anadir(r, entrada(21));
    eq([r.length, x.ok, x.ronda.length], [19, true, 20]);
  });
  P('R-27: una ronda de 21 líneas fabricada a mano no se genera', function () {
    var falsa = [];
    for (var i = 1; i <= 21; i++)
      falsa.push(Object.assign(prod(i), { fecha_inicio: '2026-12-04', fecha_fin: '', accion: 'INCLUIR' }));
    var g = ACT.generar(falsa, 'DEMO-08', HOY);
    eq([g.ok, codigos(g)], [false, ['TOPE']]);
  });

  /* ================= R-28 / R-29 · generar vacía la ronda ================= */
  P('R-28: al generar, la ronda siguiente está vacía (empieza de cero)', function () {
    var g = ACT.generar(llena(3), 'DEMO-08', HOY);
    eq([g.ok, g.n, g.rondaSiguiente.length, ACT.hayPendiente(g.rondaSiguiente)], [true, 3, 0, false]);
  });
  P('R-28: generar no toca la ronda que entró (sigue con sus 3 líneas)', function () {
    var r = llena(3);
    ACT.generar(r, 'DEMO-08', HOY);
    eq(r.length, 3);
  });
  P('R-28: la segunda ronda no suma sobre la primera: su Excel solo lleva lo nuevo', function () {
    var g1 = ACT.generar(llena(2), 'DEMO-08', HOY);
    var r2 = ACT.anadir(g1.rondaSiguiente, entrada(7)).ronda,
      g2 = ACT.generar(r2, 'DEMO-08', HOY);
    eq([g1.hojas[0].filas.length, g2.hojas[0].filas.length, g2.hojas[0].filas[1][4]], [3, 2, '9107']);
  });
  P('R-28: si generar falla (sin centro), la ronda NO se vacía y no se pierde nada', function () {
    var r = llena(3),
      g = ACT.generar(r, '', HOY);
    eq([g.ok, codigos(g), g.rondaSiguiente === r, g.rondaSiguiente.length], [false, ['CENTRO'], true, 3]);
  });
  P('R-29: una ronda vacía no genera archivo (VACIA)', function () {
    eq(codigos(ACT.generar(ACT.rondaVacia(), 'DEMO-08', HOY)), ['VACIA']);
    eq(codigos(ACT.generar(null, 'DEMO-08', HOY)), ['VACIA'], 'ronda que no es una lista');
    eq(codigos(ACT.generar(undefined, 'DEMO-08', HOY)), ['VACIA'], 'ronda sin definir');
  });

  /* ================= R-30 · fecha de inicio ================= */
  P(
    'R-30: acepta aaaa-mm-dd y dd/mm/aaaa (también con punto, guion y sin ceros) y lo deja en aaaa-mm-dd',
    function () {
      [
        ['2026-12-04', '2026-12-04'],
        ['04/12/2026', '2026-12-04'],
        ['4/12/2026', '2026-12-04'],
        ['4.2.2027', '2027-02-04'],
        ['04-12-2026', '2026-12-04'],
        ['  04/12/2026 ', '2026-12-04'],
        ['12/11/2021', '2021-11-12'],
        ['2026-1-5', '2026-01-05'],
      ].forEach(function (c) {
        var r = ACT.fechaInicio(c[0]);
        eq([c[0], r.ok, r.iso], [c[0], true, c[1]]);
      });
    },
  );
  P('R-30: la fecha de inicio no tiene por qué ser hoy: una de 2021 vale', function () {
    eq(ACT.fechaInicio('12/11/2021').ok, true);
  });
  P('R-30: vacía o sin definir = falta (INICIO_FALTA), nunca se rellena sola', function () {
    ['', '   ', null, undefined].forEach(function (v) {
      eq(ACT.fechaInicio(v).motivo.codigo, 'INICIO_FALTA', String(v));
    });
  });
  P(
    'R-30: formato raro = INICIO_FORMATO (año de 2 cifras, texto, número de Excel, etiquetas y fórmulas)',
    function () {
      [
        'mañana',
        '04/12/26',
        '2026/12/04',
        '04 de diciembre',
        '46000',
        46000,
        '=1+1',
        '<script>alert(1)</script>',
        '04/12/2026 10:00',
        '12/2026',
        {},
        [],
        true,
      ].forEach(function (v) {
        eq([JSON.stringify(v), ACT.fechaInicio(v).motivo.codigo], [JSON.stringify(v), 'INICIO_FORMATO']);
      });
    },
  );
  P(
    'R-30: fechas que no existen = INICIO_CALENDARIO (31/02, mes 13, día 0, 29/02 de un año sin bisiesto)',
    function () {
      [
        '31/02/2026',
        '2026-13-01',
        '00/12/2026',
        '2026-12-00',
        '29/02/2027',
        '31/04/2026',
        '32/01/2026',
      ].forEach(function (v) {
        eq([v, ACT.fechaInicio(v).motivo.codigo], [v, 'INICIO_CALENDARIO']);
      });
      eq(ACT.fechaInicio('29/02/2028').iso, '2028-02-29', '2028 sí es bisiesto');
    },
  );
  P('R-30: año absurdo = INICIO_ANIO (antes de 2000 o después de 2099); 2000 y 2099 valen', function () {
    ['01/01/1999', '01/01/2100', '0026-12-04', '9999-01-01', '01/01/0001'].forEach(function (v) {
      eq([v, ACT.fechaInicio(v).motivo.codigo], [v, 'INICIO_ANIO']);
    });
    eq([ACT.fechaInicio('01/01/2000').ok, ACT.fechaInicio('31/12/2099').ok], [true, true]);
  });
  P('R-30: ningún valor raro revienta (texto enorme, símbolo, función)', function () {
    var enorme = new Array(100000).join('9');
    eq(ACT.fechaInicio(enorme).motivo.codigo, 'INICIO_FORMATO');
    eq(
      lanza(function () {
        ACT.fechaInicio(Symbol('x'));
        ACT.fechaInicio(function () {});
        ACT.fechaInicio(new Date());
      }),
      false,
    );
  });

  /* ================= R-31 · fecha de fin ================= */
  P(
    'R-31: sin fecha fin se escribe un guion «-», nunca vacío (vacía, espacios, guion, raya, sin definir)',
    function () {
      ['', '   ', '-', '–', '—', null, undefined].forEach(function (v) {
        var r = ACT.fechaFin(v, '2026-12-04');
        eq([String(v), r.ok, r.texto, r.iso, r.sinFin], [String(v), true, '-', '', true]);
      });
    },
  );
  P('R-31: una fecha fin válida se acepta; igual al inicio vale (un solo día)', function () {
    eq(
      [ACT.fechaFin('10/12/2026', '2026-12-08').iso, ACT.fechaFin('2026-12-08', '2026-12-08').ok],
      ['2026-12-10', true],
    );
  });
  P(
    'R-31: fecha fin ANTERIOR al inicio = FIN_ANTERIOR (no se intercambian ni se corrigen solas)',
    function () {
      var r = ACT.fechaFin('03/12/2026', '2026-12-04');
      eq([r.ok, r.motivo.codigo], [false, 'FIN_ANTERIOR']);
      eq(ACT.fechaFin('31/12/2025', '2026-01-01').motivo.codigo, 'FIN_ANTERIOR', 'cambio de año');
    },
  );
  P(
    'R-31: una fecha fin con errata NO se convierte en «-» (activaría el producto para siempre): es un error',
    function () {
      ['abc', '31/02/2026', '10/12/26', '2150-01-01', '=1+1'].forEach(function (v) {
        var r = ACT.fechaFin(v, '2026-12-04');
        eq([v, r.ok], [v, false]);
      });
      eq(
        [
          ACT.fechaFin('abc', '').motivo.codigo,
          ACT.fechaFin('31/02/2026', '').motivo.codigo,
          ACT.fechaFin('2150-01-01', '').motivo.codigo,
        ],
        ['FIN_FORMATO', 'FIN_CALENDARIO', 'FIN_ANIO'],
      );
    },
  );
  P(
    'R-31: si el inicio es inválido, el fin se valida solo en sí mismo (no se compara y no revienta)',
    function () {
      eq(codigos(ACT.anadir(ACT.rondaVacia(), entrada(1, { fecha_inicio: 'xx', fecha_fin: '10/12/2026' }))), [
        'INICIO_FORMATO',
      ]);
      eq(codigos(ACT.anadir(ACT.rondaVacia(), entrada(1, { fecha_inicio: '', fecha_fin: '' }))), [
        'INICIO_FALTA',
      ]);
    },
  );
  P(
    'R-31: las dos fechas malas salen las dos en la misma respuesta, para corregirlas de una vez',
    function () {
      eq(codigos(ACT.anadir(ACT.rondaVacia(), entrada(1, { fecha_inicio: 'xx', fecha_fin: 'yy' }))), [
        'INICIO_FORMATO',
        'FIN_FORMATO',
      ]);
    },
  );

  /* ================= R-32 · incluir / excluir ================= */
  P(
    'R-32: solo existen INCLUIR y EXCLUIR; se aceptan minúsculas y espacios y se escriben siempre en mayúsculas',
    function () {
      eq(ACT.ACCIONES.slice(), ['INCLUIR', 'EXCLUIR']);
      [
        ['INCLUIR', 'INCLUIR'],
        ['incluir', 'INCLUIR'],
        ['  Excluir ', 'EXCLUIR'],
        ['EXCLUIR', 'EXCLUIR'],
      ].forEach(function (c) {
        eq(ACT.accion(c[0]).valor, c[1], c[0]);
      });
    },
  );
  P(
    'R-32: texto libre = ACCION: la errata «INCÚUIR» del ejemplo, vacío, sí/no, dos valores juntos, fórmulas',
    function () {
      [
        'INCÚUIR',
        'INCLUIR.',
        'INCLUÍR',
        '',
        null,
        undefined,
        'SI',
        'NO',
        'INCLUIR;EXCLUIR',
        '=INCLUIR',
        'I',
        'E',
        1,
        true,
      ].forEach(function (v) {
        eq([String(v), ACT.accion(v).ok], [String(v), false]);
      });
    },
  );
  P('R-32: no hay valor por defecto: sin elegir no se puede añadir', function () {
    var e = entrada(1);
    delete e.accion;
    eq(codigos(ACT.anadir(ACT.rondaVacia(), e)), ['ACCION']);
  });

  /* ================= R-33 · un producto por fila ================= */
  P('R-33: tres productos = tres filas de datos, hacia abajo y en el orden en que se añadieron', function () {
    var g = ACT.generar(llena(3), 'DEMO-08', HOY),
      f = g.hojas[0].filas;
    eq([f.length, f[1][4], f[2][4], f[3][4]], [4, '9101', '9102', '9103']);
  });
  P(
    'R-33: cada fila lleva exactamente 9 celdas, todas texto y ninguna vacía; cada fila es un solo producto',
    function () {
      var f = ACT.generar(llena(5), 'DEMO-08', HOY).hojas[0].filas;
      f.forEach(function (fila, i) {
        eq(fila.length, 9, 'fila ' + i);
        fila.forEach(function (c) {
          eq([typeof c, c !== ''], ['string', true], 'fila ' + i);
        });
      });
      eq(
        f.slice(1).map(function (x) {
          return x[5];
        }),
        [
          'ARTICLE DE PROVA 1',
          'ARTICLE DE PROVA 2',
          'ARTICLE DE PROVA 3',
          'ARTICLE DE PROVA 4',
          'ARTICLE DE PROVA 5',
        ],
      );
    },
  );
  P('R-33: quitar una línea saca solo esa y respeta el orden de las demás', function () {
    var q = ACT.quitar(llena(4), 1).ronda;
    eq(
      q.map(function (l) {
        return l.cod_articulo;
      }),
      ['9101', '9103', '9104'],
    );
  });
  P(
    'R-33: quitar con un índice que no existe (-1, 4, 1.5, texto, vacío) no cambia nada y no revienta',
    function () {
      var r = llena(4);
      [-1, 4, 1.5, 'x', null, undefined, NaN, Infinity].forEach(function (i) {
        var q = ACT.quitar(r, i);
        eq([String(i), q.ok, q.ronda === r], [String(i), false, true]);
      });
      eq(ACT.quitar(ACT.rondaVacia(), 0).ok, false, 'ronda vacía');
    },
  );

  /* ================= R-34 · el código de centro en todas las filas ================= */
  P(
    'R-34: el código de centro y su descripción salen en TODAS las filas, no solo en la primera',
    function () {
      var f = ACT.generar(llena(20), 'DEMO-08', HOY).hojas[0].filas.slice(1);
      eq(f.length, 20);
      eq(
        f.filter(function (x) {
          return x[0] === 'DEMO-08' && x[1] === 'Colegio Cumbres de Cartón (demo) DEMO-08';
        }).length,
        20,
      );
    },
  );
  // OJO: los títulos de abajo están escritos a mano (los del plan inicial). Si llega la plantilla definitiva y las cabeceras bailan, se cambian las constantes ACT.CABECERA_* y esta prueba.
  P('R-34/R-40: un caso de ejemplo (3 líneas) sale tal cual, con datos inventados', function () {
    var r = ACT.rondaVacia();
    r = ACT.anadir(r, {
      producto: {
        cod_proveedor: 'ESR9001',
        proveedor: 'PROVEÏDOR A, S.L.',
        cod_articulo: '100001',
        articulo: 'GALETA DE PROVA 100G',
        precio: 2,
        um: 'UN',
        fecha_desde: '2026-01-01',
      },
      fecha_inicio: '2026-12-04',
      fecha_fin: '',
      accion: 'INCLUIR',
    }).ronda;
    r = ACT.anadir(r, {
      producto: {
        cod_proveedor: 'ESR9002',
        proveedor: 'proveïdor b',
        cod_articulo: '9213',
        articulo: 'plats de prova',
        precio: 3,
        um: 'UN',
        fecha_desde: '2026-01-01',
      },
      fecha_inicio: '08/12/2026',
      fecha_fin: '10/12/2026',
      accion: 'incluir',
    }).ronda;
    r = ACT.anadir(r, {
      producto: {
        cod_proveedor: 'ESR9003',
        proveedor: 'PROVEÏDOR C',
        cod_articulo: 2319687634,
        articulo: 'BAGUETTE DE PROVA',
        precio: 0,
        um: 'UN',
        fecha_desde: '',
      },
      fecha_inicio: '12/11/2021',
      fecha_fin: '-',
      accion: 'EXCLUIR',
    }).ronda;
    eq(ACT.generar(r, 'DEMO-08', HOY).hojas[0].filas, [
      [
        'Código centro',
        'Centro',
        'Código proveedor',
        'Proveedor',
        'Código artículo',
        'Artículo',
        'Fecha inicio',
        'Fecha fin',
        'Acción',
      ],
      [
        'DEMO-08',
        'Colegio Cumbres de Cartón (demo) DEMO-08',
        'ESR9001',
        'PROVEÏDOR A, S.L.',
        '100001',
        'GALETA DE PROVA 100G',
        '04/12/2026',
        '-',
        'INCLUIR',
      ],
      [
        'DEMO-08',
        'Colegio Cumbres de Cartón (demo) DEMO-08',
        'ESR9002',
        'proveïdor b',
        '9213',
        'plats de prova',
        '08/12/2026',
        '10/12/2026',
        'INCLUIR',
      ],
      [
        'DEMO-08',
        'Colegio Cumbres de Cartón (demo) DEMO-08',
        'ESR9003',
        'PROVEÏDOR C',
        '2319687634',
        'BAGUETTE DE PROVA',
        '12/11/2021',
        '-',
        'EXCLUIR',
      ],
    ]);
  });
  P('R-34: la descripción del centro cambia con el centro elegido, en todas las filas', function () {
    var f = ACT.generar(llena(3), 'demo-07', HOY).hojas[0].filas.slice(1);
    eq(
      f.map(function (x) {
        return [x[0], x[1]];
      }),
      [
        ['DEMO-07', 'Residencia Playa Inventada (demo) DEMO-07'],
        ['DEMO-07', 'Residencia Playa Inventada (demo) DEMO-07'],
        ['DEMO-07', 'Residencia Playa Inventada (demo) DEMO-07'],
      ],
    );
  });

  // ayudas compartidas con la parte 2 (pruebas-activacio-salida.js)
  window.ACTP = { prod: prod, entrada: entrada, llena: llena, codigos: codigos, lanza: lanza, HOY: HOY };
})();
