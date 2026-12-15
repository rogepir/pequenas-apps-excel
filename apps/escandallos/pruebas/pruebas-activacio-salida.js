/* Casos de prueba · Activación de producto, parte 2: centros, repetidos, nombre del archivo, hojas, ficha y texto (R-35 … R-44).
   Datos INVENTADOS. Usa las ayudas de pruebas-activacio.js (window.ACTP), que se carga antes (pruebas-activacio.js). */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual,
    T = window.ACTP;
  var prod = T.prod,
    entrada = T.entrada,
    llena = T.llena,
    codigos = T.codigos,
    lanza = T.lanza,
    HOY = T.HOY;

  /* ================= R-35 / R-36 · centros ================= */
  P('R-35: hay 9 centros, con código de centro único y con la forma DEMO-nn', function () {
    eq(ACT.CENTROS.length, 9);
    eq(
      ACT.CENTROS.map(function (c) {
        return c.codigo;
      }).filter(function (c, i, a) {
        return a.indexOf(c) === i;
      }).length,
      9,
      'únicos',
    );
    eq(
      ACT.CENTROS.filter(function (c) {
        return !/^DEMO-\d{2}$/.test(c.codigo);
      }).length,
      0,
    );
  });
  P(
    'R-35: los 9 centros son los de la lista de demostración, con su código de centro y su sociedad',
    function () {
      eq(
        ACT.CENTROS.map(function (c) {
          return [c.nombre, c.codigo, c.sociedad];
        }),
        [
          ['Residencia Los Almendros (demo)', 'DEMO-01', 'Sociedad Demo A'],
          ['Colegio Río Claro (demo)', 'DEMO-02', 'Sociedad Demo A'],
          ['Centro de Día Villa Ficticia (demo)', 'DEMO-03', 'Sociedad Demo A'],
          ['Residencia Campo de Estrellas (demo)', 'DEMO-04', 'Sociedad Demo A'],
          ['Colegio Monte Imaginario (demo)', 'DEMO-05', 'Sociedad Demo B'],
          ['Comedor Valle de Mentira (demo)', 'DEMO-06', 'Sociedad Demo B'],
          ['Residencia Playa Inventada (demo)', 'DEMO-07', 'Sociedad Demo B'],
          ['Colegio Cumbres de Cartón (demo)', 'DEMO-08', 'Sociedad Demo A'],
          ['Centro Isla de Papel (demo)', 'DEMO-09', 'Sociedad Demo A'],
        ],
      );
    },
  );
  P(
    'R-35: la descripción es nombre + un espacio + código de centro («Colegio Cumbres de Cartón (demo) DEMO-08»), sin espacios sobrantes',
    function () {
      eq(ACT.descripcionCentro(ACT.buscarCentro('DEMO-08')), 'Colegio Cumbres de Cartón (demo) DEMO-08');
      ACT.CENTROS.forEach(function (c) {
        eq(
          [
            ACT.descripcionCentro(c) === c.nombre + ' ' + c.codigo,
            c.nombre === c.nombre.trim(),
            /\s{2}/.test(ACT.descripcionCentro(c)),
          ],
          [true, true, false],
          c.codigo,
        );
      });
    },
  );
  P(
    'R-35: un centro solo lleva nombre, código de centro y sociedad: ningún dato de persona viaja en la lista',
    function () {
      ACT.CENTROS.forEach(function (c) {
        eq(Object.keys(c), ['nombre', 'codigo', 'sociedad']);
      });
      eq(JSON.stringify(ACT.CENTROS).toUpperCase().indexOf('RESPONSABLE'), -1);
    },
  );
  P('R-35: la sociedad no se escribe en el Excel', function () {
    var g = ACT.generar(llena(2), 'DEMO-05', HOY),
      todo = JSON.stringify(g.hojas);
    eq([todo.indexOf('Sociedad'), todo.indexOf('Demo B')], [-1, -1]);
  });
  P(
    'R-35: el código de centro se busca exacto, sin distinguir mayúsculas ni espacios de los lados',
    function () {
      eq(
        [ACT.buscarCentro(' demo-08 ').nombre, ACT.buscarCentro('DEMO-01').nombre],
        ['Colegio Cumbres de Cartón (demo)', 'Residencia Los Almendros (demo)'],
      );
    },
  );
  P(
    'R-35: un centro que no está en la lista no existe (vacío, parecido, nombre en vez de código de centro, números, objetos)',
    function () {
      [
        '',
        '  ',
        'DEMO-99',
        'DEMO-0',
        'DEMO-080',
        'Colegio Cumbres de Cartón (demo)',
        'Residencia Playa Inventada (demo)',
        'DEMO-08;DEMO-07',
        '<script>',
        null,
        undefined,
        0,
        {},
        [],
        ['DEMO-08'],
      ].forEach(function (v) {
        eq([JSON.stringify(v), ACT.buscarCentro(v)], [JSON.stringify(v), null]);
      });
    },
  );
  P(
    'R-43: generar con un centro que no está en la lista NO genera (CENTRO) y la ronda se conserva',
    function () {
      var r = llena(2);
      ['DEMO-99', '', null, 'Residencia Playa Inventada (demo)'].forEach(function (c) {
        var g = ACT.generar(r, c, HOY);
        eq([String(c), g.ok, codigos(g), g.rondaSiguiente === r], [String(c), false, ['CENTRO'], true]);
      });
    },
  );
  P(
    'R-36: el último centro se recuerda por su código de centro y al volver pasa otra vez por la lista',
    function () {
      eq(ACT.valorARecordar('demo-06'), 'DEMO-06');
      eq(ACT.centroRecordado('DEMO-06').nombre, 'Comedor Valle de Mentira (demo)');
      eq(ACT.centroRecordado(ACT.valorARecordar('DEMO-09')).nombre, 'Centro Isla de Papel (demo)');
    },
  );
  P(
    'R-36: un valor guardado que no es de la lista (borrado, viejo, manipulado) = ningún centro, y nunca se elige otro por su cuenta',
    function () {
      [null, undefined, '', 'DEMO-98', '<img src=x onerror=1>', '{"codigo":"DEMO-08"}', 42].forEach(
        function (v) {
          eq([String(v), ACT.centroRecordado(v), ACT.valorARecordar(v)], [String(v), null, null]);
        },
      );
    },
  );

  /* ================= R-37 · producto repetido ================= */
  P(
    'R-37: el mismo proveedor + artículo dos veces = REPETIDO; la ronda no cambia y no gasta hueco',
    function () {
      var r = llena(3),
        x = ACT.anadir(r, entrada(2, { fecha_inicio: '2027-01-01', accion: 'EXCLUIR' }));
      eq([x.ok, codigos(x), x.ronda === r, x.ronda.length], [false, ['REPETIDO'], true, 3]);
    },
  );
  P('R-37: se compara sin distinguir mayúsculas ni espacios de los lados', function () {
    var r = llena(1),
      x = ACT.anadir(
        r,
        entrada(1, { producto: prod(1, { cod_proveedor: ' esrt01 ', cod_articulo: '9101 ' }) }),
      );
    eq(codigos(x), ['REPETIDO']);
  });
  P(
    'R-37: el mismo artículo de OTRO proveedor sí entra (son dos filas distintas), y el mismo proveedor con otro artículo también',
    function () {
      var r = llena(1);
      eq(
        ACT.anadir(r, entrada(1, { producto: prod(1, { cod_proveedor: 'ESRT99' }) })).ok,
        true,
        'otro proveedor',
      );
      eq(
        ACT.anadir(r, entrada(1, { producto: prod(1, { cod_articulo: '9999' }) })).ok,
        true,
        'otro artículo',
      );
    },
  );
  P('R-37: con 19 líneas, un repetido se rechaza y un producto nuevo todavía cabe', function () {
    var r = llena(19),
      rep = ACT.anadir(r, entrada(3)),
      nuevo = ACT.anadir(r, entrada(20));
    eq([codigos(rep), nuevo.ok, nuevo.ronda.length], [['REPETIDO'], true, 20]);
  });
  P('R-37: una ronda fabricada a mano con un repetido no se genera (REPETIDO en la línea 2)', function () {
    var l = Object.assign(prod(1), { fecha_inicio: '2026-12-04', fecha_fin: '', accion: 'INCLUIR' });
    var g = ACT.generar([l, Object.assign({}, l)], 'DEMO-08', HOY);
    eq([g.ok, codigos(g), g.motivos[0].linea], [false, ['REPETIDO'], 2]);
  });

  /* ================= R-38 / R-39 · nombre del archivo ================= */
  P('R-38: fecha delante y «activacio productes»: «2026-12-06 activacio productes.xlsx»', function () {
    eq(ACT.nombreArchivo(HOY), { ok: true, nombre: '2026-12-06 activacio productes.xlsx' });
    eq(ACT.generar(llena(2), 'DEMO-08', HOY).archivo, '2026-12-06 activacio productes.xlsx');
  });
  P('R-38: el nombre no lleva el de ningún artículo, ni el código de centro, ni el centro', function () {
    var n = ACT.generar(llena(3), 'DEMO-07', HOY).archivo;
    eq(
      [
        n.indexOf('ARTICLE'),
        n.indexOf('DEMO-07'),
        n.indexOf('Residencia Playa Inventada (demo)'),
        n.indexOf('PROVA'),
      ],
      [-1, -1, -1, -1],
    );
  });
  P('R-38: días y meses de una cifra salen con cero, y se acepta también aaaa-mm-dd', function () {
    eq(ACT.nombreArchivo(new Date(2027, 0, 5)).nombre, '2027-01-05 activacio productes.xlsx');
    eq(ACT.nombreArchivo('2026-12-31').nombre, '2026-12-31 activacio productes.xlsx');
  });
  P(
    'R-38: el nombre pasa tal cual por BR.nombreSeguro del motor (nada de rutas ni caracteres raros)',
    function () {
      var n = ACT.nombreArchivo(HOY).nombre;
      eq(BR.nombreSeguro(n), n);
    },
  );
  P('R-39: la fecha del nombre es la de generar, no la de inicio de ningún producto', function () {
    var l = ACT.anadir(ACT.rondaVacia(), entrada(1, { fecha_inicio: '12/11/2021' })).ronda;
    eq(ACT.generar(l, 'DEMO-08', new Date(2026, 11, 7)).archivo, '2026-12-07 activacio productes.xlsx');
  });
  P(
    'R-39: una fecha de hoy rota (Date inválida, vacío, año absurdo, texto) = HOY, sin reventar y sin vaciar la ronda',
    function () {
      [new Date('x'), '', null, undefined, new Date(1999, 0, 1), 'hoy', 5].forEach(function (v) {
        eq([String(v), ACT.nombreArchivo(v).ok], [String(v), false]);
      });
      var r = llena(2),
        g = ACT.generar(r, 'DEMO-08', new Date('x'));
      eq([g.ok, codigos(g), g.rondaSiguiente === r], [false, ['HOY'], true]);
    },
  );

  /* ================= R-40 · las dos hojas de la plantilla ================= */
  P('R-40: las dos hojas, con el nombre exacto y en este orden', function () {
    var h = ACT.generar(llena(1), 'DEMO-08', HOY).hojas;
    eq(
      h.map(function (x) {
        return x.nombre;
      }),
      ['Solicitud', 'Importación'],
    );
  });
  P('R-40: la hoja Solicitud tiene 9 columnas, y la hoja Importación 6', function () {
    var h = ACT.generar(llena(2), 'DEMO-08', HOY).hojas;
    eq([h[0].filas[0].length, h[1].filas[0].length], [9, 6]);
  });
  // OJO: los títulos de abajo están escritos a mano (los del plan inicial). Si llega la plantilla definitiva y las cabeceras bailan, se cambian las constantes ACT.CABECERA_* y esta prueba.
  P(
    'R-40: la hoja Importación lleva SOLO los títulos, aunque haya productos (la app no la rellena)',
    function () {
      var h = ACT.generar(llena(5), 'DEMO-08', HOY).hojas[1];
      eq(h.filas, [['Código artículo', 'Zona', 'Código proveedor', 'Fecha inicio', 'Fecha fin', 'Acción']]);
    },
  );
  P('R-40: las fechas se escriben dd/mm/aaaa y la fecha fin sin dato es «-», nunca vacía', function () {
    var r = ACT.anadir(
      ACT.anadir(ACT.rondaVacia(), entrada(1, { fecha_inicio: '2026-12-04', fecha_fin: '' })).ronda,
      entrada(2, { fecha_inicio: '2026-12-08', fecha_fin: '2026-12-10' }),
    ).ronda;
    var f = ACT.generar(r, 'DEMO-08', HOY).hojas[0].filas;
    eq([f[1][6], f[1][7], f[2][6], f[2][7]], ['04/12/2026', '-', '08/12/2026', '10/12/2026']);
  });
  P('R-40: el resultado de generar está congelado: no se puede cambiar por fuera', function () {
    var g = ACT.generar(llena(1), 'DEMO-08', HOY);
    eq(
      [
        lanza(function () {
          g.hojas.push(1);
        }),
        lanza(function () {
          g.hojas[0].filas.push([]);
        }),
        lanza(function () {
          g.rondaSiguiente.push(1);
        }),
      ],
      [true, true, true],
    );
  });

  /* ================= R-41 · ficha y aviso de precio 0 ================= */
  P(
    'R-41: la ficha trae código y nombre de artículo y proveedor, precio, unidad y fecha de tarifa',
    function () {
      var f = ACT.ficha(prod(1, { precio: 12.5, um: 'KG', fecha_desde: '2026-05-24' }));
      eq(
        [f.ok, f.avisos.length, f.ficha],
        [
          true,
          0,
          {
            cod_proveedor: 'ESRT01',
            proveedor: 'PROVEÏDOR DE PROVA 1',
            cod_articulo: '9101',
            articulo: 'ARTICLE DE PROVA 1',
            precio: 12.5,
            um: 'KG',
            fecha_desde: '2026-05-24',
          },
        ],
      );
    },
  );
  P(
    'R-41: precio 0 avisa en amarillo (PRECIO_CERO) pero NO bloquea: el producto se puede añadir',
    function () {
      var x = ACT.anadir(ACT.rondaVacia(), entrada(1, { producto: prod(1, { precio: 0 }) }));
      eq(
        [
          x.ok,
          x.avisos.map(function (a) {
            return a.codigo;
          }),
          x.ronda.length,
        ],
        [true, ['PRECIO_CERO'], 1],
      );
    },
  );
  P(
    'R-41: precio ilegible o negativo cuenta como 0 y avisa igual (texto, vacío, NaN, negativo, sin definir)',
    function () {
      ['abc', '', NaN, -3, undefined, null, Infinity].forEach(function (v) {
        var f = ACT.ficha(prod(1, { precio: v }));
        eq([String(v), f.ok, f.ficha.precio, f.avisos.length], [String(v), true, 0, 1]);
      });
    },
  );
  P('R-41: la fecha de tarifa rota se queda en blanco sin tumbar la ficha', function () {
    ['', 'ayer', null, 99999, '2026-02-31'].forEach(function (v) {
      eq([String(v), ACT.ficha(prod(1, { fecha_desde: v })).ficha.fecha_desde], [String(v), '']);
    });
  });
  P('R-41: sin código o sin nombre (de artículo o proveedor) no hay ficha: PRODUCTO', function () {
    ['cod_proveedor', 'proveedor', 'cod_articulo', 'articulo'].forEach(function (k) {
      var o = {};
      o[k] = '';
      var f = ACT.ficha(prod(1, o));
      eq([k, f.ok, f.motivos[0].codigo], [k, false, 'PRODUCTO']);
    });
    [null, undefined, 'x', 5].forEach(function (v) {
      eq([JSON.stringify(v), ACT.ficha(v).ok], [JSON.stringify(v), false]);
    });
    eq(
      codigos(
        ACT.anadir(ACT.rondaVacia(), { producto: null, fecha_inicio: '2026-12-04', accion: 'INCLUIR' }),
      ),
      ['PRODUCTO'],
    );
    eq(codigos(ACT.anadir(ACT.rondaVacia(), null)), ['PRODUCTO'], 'entrada nula');
  });

  /* ================= R-42 · texto de la tarifa ================= */
  P('R-42: espacios sobrantes, saltos de línea, caracteres de control e invisibles se limpian', function () {
    var f = ACT.ficha(
      prod(1, { articulo: '  GALETA\n\tMARIA   200G\u0000 ', proveedor: 'PRO​VEÏDOR﻿ X' }),
    ).ficha;
    eq([f.articulo, f.proveedor], ['GALETA MARIA 200G', 'PROVEÏDOR X']);
  });
  P(
    'R-42: un código que llega como número de Excel (170787) sale como texto «170787», sin decimales',
    function () {
      var g = ACT.generar(
        ACT.anadir(ACT.rondaVacia(), entrada(1, { producto: prod(1, { cod_articulo: 170787 }) })).ronda,
        'DEMO-08',
        HOY,
      );
      eq([g.hojas[0].filas[1][4], typeof g.hojas[0].filas[1][4]], ['170787', 'string']);
    },
  );
  P(
    'R-42: un nombre que parece fórmula o HTML pasa como texto, sin cambiarlo (el escritor lo guarda como texto y la pantalla usa textContent)',
    function () {
      ['=HYPERLINK("x";"y")', '<script>alert(1)</script>', '@SUMA(1)', '+34 600', '-1'].forEach(function (t) {
        var f = ACT.generar(
          ACT.anadir(ACT.rondaVacia(), entrada(1, { producto: prod(1, { articulo: t }) })).ronda,
          'DEMO-08',
          HOY,
        ).hojas[0].filas[1][5];
        eq([f, typeof f], [t, 'string']);
      });
    },
  );
  P('R-42: un texto de 200 letras entra; de 201, no (TEXTO_LARGO): no se recorta en silencio', function () {
    var l200 = new Array(201).join('A'),
      l201 = new Array(202).join('A');
    eq(ACT.anadir(ACT.rondaVacia(), entrada(1, { producto: prod(1, { articulo: l200 }) })).ok, true);
    var x = ACT.anadir(ACT.rondaVacia(), entrada(1, { producto: prod(1, { proveedor: l201 }) }));
    eq([x.ok, codigos(x), x.motivos[0].campo], [false, ['TEXTO_LARGO'], 'proveedor']);
  });
  P(
    'R-42: al generar se vuelve a comprobar cada línea: una ronda manipulada por fuera no se cuela',
    function () {
      var buena = Object.assign(prod(1), { fecha_inicio: '2026-12-04', fecha_fin: '', accion: 'INCLUIR' });
      var casos = [
        ['fecha_inicio', 'xx', 'INICIO_FORMATO'],
        ['fecha_fin', '01/01/2020', 'FIN_ANTERIOR'],
        ['accion', 'BORRAR', 'ACCION'],
        ['articulo', '', 'PRODUCTO'],
      ];
      casos.forEach(function (c) {
        var mala = Object.assign(prod(2), { fecha_inicio: '2026-12-04', fecha_fin: '', accion: 'INCLUIR' });
        mala[c[0]] = c[1];
        var g = ACT.generar([buena, mala], 'DEMO-08', HOY);
        eq([c[0], g.ok, codigos(g), g.motivos[0].linea], [c[0], false, [c[2]], 2]);
      });
      eq(codigos(ACT.generar([null], 'DEMO-08', HOY)), ['PRODUCTO'], 'una línea nula');
    },
  );
  P(
    'R-42: al generar se escribe el valor LIMPIO de la línea (una ronda manipulada con espacios sale sin ellos)',
    function () {
      var l = Object.assign(prod(1), {
        articulo: '  A   B ',
        fecha_inicio: '4/12/2026',
        fecha_fin: '',
        accion: 'incluir',
      });
      var f = ACT.generar([l], 'DEMO-08', HOY).hojas[0].filas[1];
      eq([f[5], f[6], f[8]], ['A B', '04/12/2026', 'INCLUIR']);
    },
  );

  /* ================= R-44 · ronda a medias ================= */
  P(
    'R-44: hay pendiente solo si la ronda tiene líneas; deja de haberlo al generar o al quitarlas todas',
    function () {
      var r = ACT.rondaVacia();
      eq(ACT.hayPendiente(r), false, 'vacía');
      r = ACT.anadir(r, entrada(1)).ronda;
      eq(ACT.hayPendiente(r), true, 'con una');
      eq(ACT.hayPendiente(ACT.quitar(r, 0).ronda), false, 'quitada');
      eq(ACT.hayPendiente(ACT.generar(r, 'DEMO-08', HOY).rondaSiguiente), false, 'generada');
      eq([ACT.hayPendiente(null), ACT.hayPendiente(undefined), ACT.hayPendiente('x')], [false, false, false]);
    },
  );

  /* ================= Inmutabilidad ================= */
  P('Inmutable: añadir no cambia la ronda que entró, y lo que sale está congelado', function () {
    var r = llena(2),
      antes = JSON.stringify(r),
      x = ACT.anadir(r, entrada(3));
    eq([JSON.stringify(r) === antes, r.length, x.ronda.length, x.ronda === r], [true, 2, 3, false]);
    eq(
      [
        lanza(function () {
          x.ronda.push(1);
        }),
        lanza(function () {
          x.linea.accion = 'EXCLUIR';
        }),
        lanza(function () {
          ACT.CENTROS.push(1);
        }),
        lanza(function () {
          ACT.CENTROS[0].codigo = 'X';
        }),
      ],
      [true, true, true, true],
    );
  });
  P('Inmutable: lo que se pasa a añadir no se toca (ni el producto ni la entrada)', function () {
    var e = entrada(1),
      antes = JSON.stringify(e);
    ACT.anadir(ACT.rondaVacia(), e);
    eq(JSON.stringify(e), antes);
  });
  P(
    'Inmutable: una línea ya añadida no cambia aunque después se cambie el objeto de la tarifa de donde salió',
    function () {
      var p = prod(1),
        x = ACT.anadir(ACT.rondaVacia(), {
          producto: p,
          fecha_inicio: '2026-12-04',
          fecha_fin: '',
          accion: 'INCLUIR',
        });
      p.articulo = 'OTRO';
      p.precio = 99;
      eq([x.ronda[0].articulo, x.ronda[0].precio], ['ARTICLE DE PROVA 1', 1.5]);
    },
  );
})();
