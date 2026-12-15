/* Casos de prueba · Motor RR.
   El resultado esperado de cada caso está calculado a mano en docs/CASOS_PRUEBA.md (nunca copiado de lo que devuelve el código).
   Los Excel (leer, escribir, parchear) se prueban con los archivos de demo/ (ver README.md). */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual,
    C = window.COMUN,
    X = window.XIO;
  var cerca = function (a, b) {
    return Math.abs(a - b) < 1e-9;
  };

  /* ================= A mano (docs/CASOS_PRUEBA.md) ================= */
  function fila(estado, tipo, email, unidades, importe, prod, fecha) {
    return [
      'DEMO01',
      'T1',
      fecha === undefined ? '2026-05-04' : fecha,
      tipo,
      estado,
      'Persona X',
      email,
      'R',
      '',
      '',
      '',
      '',
      unidades,
      importe,
      prod,
    ];
  }
  var CAB = ['Centre', 'Ticket', 'Data'],
    CORREO_RESI = 'usuari.resi@resi.demo.example',
    COLE = 'professor.cole@cole.demo.example';
  P('Formato (C1): 1234,5 -> 1.234,50 € · el cero y el menos cero salen sin signo', function () {
    eq([C.eur(1234.5), C.num(-0.001), C.eur(0)], ['1.234,50 €', '0,00', '0,00 €']);
  });
  P(
    'Formato (C2): el redondeo es «al par»: 0,125 -> 0,12 · 2,675 -> 2,67 · 46,875 -> 46,88 · 1,005 -> 1,00',
    function () {
      eq(
        [C.eur(0.125), C.eur(2.675), C.eur(46.875), C.eur(1.005)],
        ['0,12 €', '2,67 €', '46,88 €', '1,00 €'],
      );
    },
  );
  P('SHA-256 (C3): "abc" y la cadena vacía dan los valores de referencia', function () {
    eq(
      [C.sha256Hex('abc'), C.sha256Hex('')],
      [
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      ],
    );
  });
  P(
    'R-03 (C4): resi.demo = Residència, cole.demo = Col·legi, sin importar mayúsculas ni espacios',
    function () {
      eq(
        [COR.clasifica(' USUARI@RESI.DEMO.EXAMPLE ', {}), COR.clasifica('x@cole.demo.example', {})],
        [
          [true, true],
          [false, true],
        ],
      );
    },
  );
  P(
    'R-03 (C5): un correo desconocido cuenta como Col·legi y se avisa; uno de la lista se clasifica sin avisar',
    function () {
      var mapa = {};
      mapa[COR.huella('amiga@correo.example')] = true;
      eq(
        [COR.clasifica('Amiga@Correo.Example ', mapa), COR.clasifica('nadie@correo.example', mapa)],
        [
          [true, true],
          [false, false],
        ],
      );
    },
  );
  P('R-01/R-02 (C6): una venta de «Menú completo» de 5 € de la Residència', function () {
    var r = VEN.analizarFilas(
      [CAB.concat(new Array(12).fill('')), fila('Aceptado', 'Venta', CORREO_RESI, 1, -5, 'Menú completo')],
      {},
    );
    eq(
      [
        r.total_revenue,
        r.menus_enteros,
        r.ingresos_menus,
        r.pax_residencia,
        r.pax_colegio,
        r.un_menu_res,
        r.in_menu_res,
      ],
      [5, 1, 5, 1, 0, 1, 5],
    );
  });
  P('R-04 (C7): una devolución resta el dinero y las unidades, pero NO cuenta como comensal', function () {
    var r = VEN.analizarFilas(
      [
        fila('Aceptado', 'Venta', CORREO_RESI, 1, -5, 'Menú completo'),
        fila('Aceptado', 'Devolución', CORREO_RESI, 1, 5, 'Menú completo'),
      ],
      {},
    );
    eq([cerca(r.total_revenue, 0), r.menus_enteros, r.pax_residencia], [true, 0, 1]);
  });
  P(
    'R-01 (C8): una fila no aceptada o de otro producto (Aigua) no cuenta; si no queda ninguna, error claro',
    function () {
      var error = '';
      try {
        VEN.analizarFilas(
          [
            fila('Rechazado', 'Venta', CORREO_RESI, 1, -5, 'Menú completo'),
            fila('Aceptado', 'Venta', CORREO_RESI, 1, -1, 'Aigua'),
          ],
          {},
        );
      } catch (e) {
        error = e.message;
      }
      eq(/cap no s'ha pogut interpretar/.test(error), true);
    },
  );
  P(
    'R-02 (C9): «Medio menú» y «Entrepà» se reparten en su cajón; el medio menú de un colegio entra en Cole',
    function () {
      var r = VEN.analizarFilas(
        [
          fila('Aceptado', 'Venta', COLE, 2, -4, 'Medio menú'),
          fila('Aceptado', 'Venta', CORREO_RESI, 1, -3, 'Entrepà de pernil'),
        ],
        {},
      );
      eq(
        [r.medios_menus, r.un_med_col, r.in_med_col, r.bocadillos, r.pax_colegio, r.pax_residencia],
        [2, 2, 4, 1, 2, 1],
      );
    },
  );
  P('R-03 (C10): correo desconocido -> Col·legi y consta en correus_desconeguts', function () {
    var r = VEN.analizarFilas(
      [fila('Aceptado', 'Venta', 'persona@otro.example', 1, -5, 'Menú completo')],
      {},
    );
    eq([r.pax_colegio, r.correus_desconeguts], [1, ['persona@otro.example']]);
  });
  P('R-05 (C11): una venta sin fecha suma a los totales pero no sale en ningún día', function () {
    var r = VEN.analizarFilas([fila('Aceptado', 'Venta', CORREO_RESI, 1, -5, 'Menú completo', '')], {});
    eq([r.total_revenue, r.daily_breakdown.length, r.mes_predominant], [5, 0, null]);
  });
  P('R-06 (C12): el mes predominante es el de más comensales (7 en mayo frente a 5 en abril)', function () {
    eq(
      VEN.mesPredominante([
        { date: '2026-04-30', total_comensales: 5 },
        { date: '2026-05-01', total_comensales: 3 },
        { date: '2026-05-02', total_comensales: 4 },
      ]),
      [2026, 5],
    );
  });
  P(
    'R-21 (C13): «Bistec (x3)» son 3 raciones; «Bistec x3» NO (se avisa); «(x3)» solo o «(x0)» no se interpretan',
    function () {
      eq(
        [
          COC.separaMultiplicador('Bistec (x3)'),
          COC.separaMultiplicador('Bistec x3'),
          COC.separaMultiplicador('(x3)'),
          COC.separaMultiplicador('Pollastre (x0)'),
        ],
        [
          ['Bistec', 3],
          ['Bistec x3', 1],
          ['(x3)', 1],
          ['Pollastre (x0)', 1],
        ],
      );
    },
  );
  function reg(hora, menu, estado, obs) {
    var r = { Estado: estado || 'Aceptado', 'Hora entr.': hora, Menú: menu, Comensal: 'P' };
    if (obs) r['Observ.'] = obs;
    return r;
  }
  P(
    'R-20 (C14): se descartan las canceladas, se agrupa por hora y plato y se suman los multiplicadores',
    function () {
      var c = COC.analizarRegistros([
        reg('13:30:00', 'Bistec (x3)'),
        reg('13:30', 'Bistec'),
        reg('13:30', 'Sopa', 'Cancelado'),
        reg('14:00', 'Sopa'),
      ]);
      eq(
        [
          c.blocs.map(function (b) {
            return b.hour;
          }),
          c.blocs[0].dishes.map(function (d) {
            return d.name + '=' + d.count;
          }),
          COC.totalPlats(c),
        ],
        [['13:30', '14:00'], ['Bistec=4'], 5],
      );
    },
  );
  P('R-22 (C15): una hora ilegible no pierde el pedido: va a «Hora no reconeguda» y se avisa', function () {
    var c = COC.analizarRegistros([reg('tarde', 'Sopa'), reg('', 'Sopa')]);
    eq([c.blocs[0].hour, c.blocs[0].dishes[0].count, c.sense_hora.length], [COC.HORA_DESCONEGUDA, 2, 2]);
  });
  P('R-23 (C16): todo cancelado -> error claro', function () {
    var error = '';
    try {
      COC.analizarRegistros([reg('13:00', 'Sopa', 'Cancelado')]);
    } catch (e) {
      error = e.message;
    }
    eq(/No hi ha cap comanda activa/.test(error), true);
  });
  P(
    'R-24 (C17): corregir el nombre a uno que ya existe fusiona sumando raciones y observaciones',
    function () {
      var a = { name: 'Bistek', count: 2, obs: ['sense sal'] },
        b = { name: 'Bistec', count: 3, obs: [] },
        bloc = { hour: '13:00', dishes: [a, b] };
      eq(COC.buscaGemelo(bloc, a, 'bistec') === b, true);
      COC.renombra(bloc, a, 'bistec');
      eq([bloc.dishes.length, b.count, b.obs], [1, 5, ['sense sal']]);
    },
  );
  P('R-31 (C18): «LLET + PA + FORMATGE» no tiene extras; con «+ IOGURT» el extra es IOGURT', function () {
    var a = ESM.analizarEsmorzar('LLET + PA + FORMATGE'),
      b = ESM.analizarEsmorzar('LLET + PA + FORMATGE + IOGURT');
    eq([a.total, a.extras, b.total, b.extras], [0, [], 1, ['IOGURT']]);
  });
  P(
    'R-35 (C19): con cereales van incluidas dos bebidas; «2 GALETES» son dos bollerías incluidas',
    function () {
      eq(
        [
          ESM.analizarEsmorzar('CEREALS + LLET + CACAU').total,
          ESM.analizarEsmorzar('2 GALETES').total,
          ESM.analizarEsmorzar('CEREALS + LLET + CACAU + GALETA').extras,
        ],
        [0, 0, ['GALETA']],
      );
    },
  );
  P('R-38 (C20): lo marcado FILLA se muestra pero no se cobra', function () {
    var a = ESM.analizarEsmorzar('TE + PA + FILLA');
    eq([a.total, a.extras, a.filla], [0, [], ['FILLA']]);
  });
  P(
    'R-30 (C21): gana el nombre más largo: «FORMATGET» cuesta 2 y no 1 de «FORMATGE»; lo desconocido usa el precio genérico',
    function () {
      var pr = { FORMATGE: 1, FORMATGET: 2 };
      eq(
        [ESM.buscaPreu('formatget', 3, pr), ESM.buscaPreu('IOGURT', 3, pr)],
        [
          [2, true, 'FORMATGET'],
          [3, false, null],
        ],
      );
    },
  );
  P(
    'R-32 (C22): días y semanas: abril 2026 = 30 días / 4,2857 sem. · febrero 2028 (bisiesto) = 29 / 4,1429',
    function () {
      eq(
        [ESM.diesISetmanes(3, 2026), ESM.diesISetmanes(1, 2028)],
        [
          [30, 4.2857],
          [29, 4.1429],
        ],
      );
    },
  );
  P(
    'R-33/R-34 (C23): residente con IOGURT y 2 XOCOLATINA en abril 2026 = 30 + 8,57 = 38,57 €; IOGURT no reconocido',
    function () {
      var inf = ESM.analizarHojas(
        [
          {
            nombre: 'Planta 2',
            filas: [
              ['RESIDENT', 'DIETA', 'ESMORZARS', 'XOCOLATINA'],
              ['Persona A', 'Diabètica', 'LLET + PA + IOGURT', 2],
            ],
          },
        ],
        3,
        2026,
        1,
        {},
      );
      var r = inf.residents[0];
      eq(
        [
          cerca(r.cost_mensual_diari, 30),
          cerca(r.cost_mensual_setmanal, 2 * 4.2857),
          cerca(inf.impacte_total, 30 + 2 * 4.2857),
          inf.paraules_no_reconegudes,
          r.dieta,
          inf.nom_periode,
        ],
        [true, true, true, ['IOGURT'], 'Diabètica', 'Abril 2026'],
      );
    },
  );
  P(
    'R-37 (C24): la hoja sin residentes ni cabecera RESIDENT/ESMORZAR da error claro con las pestañas',
    function () {
      var error = '';
      try {
        ESM.analizarHojas(
          [
            { nombre: 'Planta 2', filas: [['A', 'B']] },
            { nombre: 'CUINA', filas: [] },
          ],
          3,
          2026,
          1,
          {},
        );
      } catch (e) {
        error = e.message;
      }
      eq(/No s'ha trobat cap resident/.test(error) && /Planta 2/.test(error), true);
    },
  );
  P(
    'R-60..R-62 (C25): 100 sencers y 50 mitjos a 1 / 2 = 200 € de retorno; 80 sencers + 10 mitjos Cole × 0,5 = 85 menús profesor',
    function () {
      var m = { sencers_cole: 80, mitjos_cole: 10, sencers_resi: 20, mitjos_resi: 40 };
      eq(
        [
          cerca(CAL.bonifTotal(m, 1, 2), 200),
          cerca(CAL.menusProfessors(m, 0.5), 85),
          CAL.totalSencers(m),
          CAL.totalMitjos(m),
        ],
        [true, true, 100, 50],
      );
    },
  );
  P(
    'R-62 (C26): un mes sin ninguna cifra no suma ni sale como relleno (retorno y profesores vacíos)',
    function () {
      var m = { sencers_cole: null, mitjos_cole: null, sencers_resi: null, mitjos_resi: null };
      eq([CAL.bonifTotal(m, 1, 2), CAL.menusProfessors(m, 0.5), CAL.mesTieneDatos(m)], [null, null, false]);
    },
  );
  P(
    'R-63 (C27): solo se proponen los meses cuyas 4 cifras difieren de las del full; las cifras decimales se truncan',
    function () {
      var full = {
        mesos: [
          { nom: 'Gener', mes: 1, sencers_cole: 10, mitjos_cole: 5, sencers_resi: 20, mitjos_resi: 2 },
          {
            nom: 'Febrer',
            mes: 2,
            sencers_cole: null,
            mitjos_cole: null,
            sencers_resi: null,
            mitjos_resi: null,
          },
        ],
      };
      var c = CAL.proponCanvis(full, { 1: [10, 5, 20, 2], 2: [7.9, 1, 2, 3] });
      eq([c.length, c[0].mes, c[0].despres, c[0].es_nou], [1, 2, [7, 1, 2, 3], true]);
    },
  );
  P(
    'R-64 (C28): del historial solo se llevan al full los meses del año del full que traen el desglose por origen',
    function () {
      var comp = {
        vendes: [
          { any: 2026, mes: 5, sencers_cole: 1, mitjos_cole: 2, sencers_resi: 3, mitjos_resi: 4 },
          { any: 2025, mes: 6, sencers_cole: 9, mitjos_cole: 9, sencers_resi: 9, mitjos_resi: 9 },
          { any: 2026, mes: 7, sencers_cole: 0, mitjos_cole: 0, sencers_resi: 0, mitjos_resi: 0 },
        ],
      };
      eq(CAL.datosDelMotor(comp, 2026), { 5: [1, 2, 3, 4] });
    },
  );
  P('R-60 (C29): el año del full sale del título («2026»), si no de la hoja o del archivo', function () {
    eq(
      [
        CAL.anyDelFull({ titol: 'CÀLCUL 2026', nom_full: 'x', nom_fitxer: 'y.xlsx' }),
        CAL.anyDelFull({ titol: '', nom_full: 'Full 2027', nom_fitxer: 'y.xlsx' }),
        CAL.anyDelFull({ titol: '', nom_full: '', nom_fitxer: 'a_2028.xlsx' }),
        CAL.anyDelFull({ titol: 'sin año', nom_full: '', nom_fitxer: '' }),
      ],
      [2026, 2027, 2028, null],
    );
  });
  function ficha(id, modul, creat, nom, periode, resum) {
    return { id: id, modul: modul, creat_el: creat, nom: nom, periode: periode, resum: resum };
  }
  var HIST = [
    ficha(1, 'vendes', '2026-05-01T10:00:00', 'informe_maig.xlsx', 'Maig 2026', 'Ingressos 1.500'),
    ficha(2, 'esmorzar', '2026-05-02T10:00:00', 'factura.xlsx', 'Maig 2026', 'Planta 2a'),
    ficha(3, 'vendes', '2026-06-01T10:00:00', 'informe_juny.xlsx', 'Juny 2026', 'x'),
  ];
  P(
    'R-51 (C30): buscar «maig» encuentra 2 informes, el más reciente primero; filtrar por módulo y texto sin acentos exactos',
    function () {
      eq(
        [
          HIS.cerca(HIST, 'maig').map(function (r) {
            return r.id;
          }),
          HIS.cerca(HIST, '', 'vendes').map(function (r) {
            return r.id;
          }),
          HIS.cerca(HIST, 'JUNY').length,
        ],
        [[2, 1], [3, 1], 1],
      );
    },
  );
  P('R-50 (C31): a 20/11/2027 caducan los informes anteriores al 20/11/2026', function () {
    eq(
      HIS.caducados(
        [
          ficha(1, 'vendes', '2026-11-19T23:59:59', 'a', '', ''),
          ficha(2, 'vendes', '2026-11-21T00:00:00', 'b', '', ''),
        ],
        '2027-11-20T00:00:00',
      ).map(function (r) {
        return r.id;
      }),
      [1],
    );
  });
  P(
    'R-52 (C32): el mes del informe sale del detalle, de «AAAA-MM-DD a …» o de «Maig 2026»; sin período -> nada',
    function () {
      eq(
        [
          CMP.mesDelRegistro({ detall: { any: 2026, mes: 3 }, periode: 'x' }),
          CMP.mesDelRegistro({ periode: '2026-05-04 a 2026-05-31' }),
          CMP.mesDelRegistro({ periode: 'Maig 2026' }),
          CMP.mesDelRegistro({ periode: '' }),
        ],
        [[2026, 3], [2026, 5], [2026, 5], null],
      );
    },
  );
  P('R-54 (C33): variación 100 -> 110 = +10 % · 100 -> 90 = −10 % · desde 0 no hay variación', function () {
    eq([CMP.variacio(110, 100), CMP.variacio(90, 100), CMP.variacio(5, 0)], [10, -10, null]);
  });
  P('R-50 (C34): tamaño legible: 0 -> —, 500 B, 2048 -> 2 KB', function () {
    eq([HIS.formatMida(0), HIS.formatMida(500), HIS.formatMida(2048)], ['—', '500 B', '2 KB']);
  });

  /* ================= Datos sucios y casos trampa ================= */
  P('D-03 (T1): un correo o plato con HTML o fórmula se guarda como texto, nunca se interpreta', function () {
    var malo = '<img src=x onerror=alert(1)>',
      c = COC.analizarRegistros([reg('13:00', malo, 'Aceptado', '=1+1')]);
    eq(
      [
        c.blocs[0].dishes[0].name,
        c.blocs[0].dishes[0].obs[0],
        document.querySelectorAll('img[src="x"]').length,
      ],
      [malo, '=1+1', 0],
    );
  });
  P('D-01 (T2): fila TOTAL en la guía de servir no cuenta como residente', function () {
    var inf = ESM.analizarHojas(
      [
        {
          nombre: 'Planta 3',
          filas: [
            ['RESIDENT', 'ESMORZARS'],
            ['Persona A', 'TE + PA'],
            ['TOTAL', ''],
          ],
        },
      ],
      0,
      2026,
      1,
      {},
    );
    eq(inf.total_residents, 1);
  });
  P(
    'R-23 (T3): una celda sin texto en los pedidos ("Menú" vacío) se ignora sin romper la comanda',
    function () {
      var c = COC.analizarRegistros([reg('13:00', '   '), reg('13:00', 'Sopa')]);
      eq(COC.totalPlats(c), 1);
    },
  );
  P('R-30 (T4): un tarifario con un precio ilegible lo ignora en vez de poner 0', function () {
    eq(ESM.preusNets({ 'formatge ': '0,5', IOGURT: 'abc', CACAU: 3 }), { CACAU: 3 });
  });

  /* ---- Cambios 12/2026: año de contrato (R-70…R-75). Resultado calculado a mano ---- */
  P(
    'R-70 (C35): el año de contrato va de enero a diciembre: 31/12/2026 es del contrato 2026 y 01/01/2027 del 2027',
    function () {
      eq(
        [CON.periodoDe('2026-12-31'), CON.periodoDe('2027-01-01')],
        [
          { any: 2026, clau: '12' },
          { any: 2027, clau: '1' },
        ],
      );
    },
  );
  P('R-70 (C36): cada mes es una fila del full; septiembre ya no se parte', function () {
    eq(
      [CON.periodoDe('2026-09-09'), CON.periodoDe('2026-09-10'), CON.periodoDe('2026-10-01')],
      [
        { any: 2026, clau: '9' },
        { any: 2026, clau: '9' },
        { any: 2026, clau: '10' },
      ],
    );
  });
  P(
    'R-70 (C37): las etiquetas de las filas del full: «Gener 2026», «Setembre 2026», «Desembre 2026»',
    function () {
      eq(
        [CON.etiqueta(2026, '1'), CON.etiqueta(2026, '9'), CON.etiqueta(2026, '12'), CON.nomAny(2026)],
        ['Gener 2026', 'Setembre 2026', 'Desembre 2026', '2026'],
      );
    },
  );
  function cab15() {
    return [
      'Centre',
      'Ticket',
      'Data',
      'Tipus',
      'Estat',
      'Nom',
      'Mail',
      'Ref',
      'C9',
      'Fecha Entrega',
      'C11',
      'C12',
      'Unitats',
      'Import',
      'Producte',
    ];
  }
  function venta(contab, entrega, mail, uds, imp, prod) {
    return [
      'DEMO01',
      'T1',
      contab,
      'Venta',
      'Aceptado',
      'Persona X',
      mail,
      'R',
      '',
      entrega,
      '',
      '',
      uds,
      imp,
      prod,
    ];
  }
  P(
    'R-70 (C38): con «Fecha Entrega» en la cabecera manda esa fecha, no la de contabilización; 31/12 y 01/01 caen en años distintos',
    function () {
      var r = VEN.analizarFilas(
        [
          cab15(),
          venta('2027-01-05', '2026-12-31', 'a@resi.demo.example', 1, -5, 'Menú Completo'),
          venta('2027-01-05', '2027-01-04', 'b@cole.demo.example', 1, -5, 'Menú Completo'),
          venta('2027-01-05', '2027-01-04', 'b@cole.demo.example', 2, -4, 'Medio Menú Primero'),
        ],
        {},
      );
      eq(r.contracte, [
        { any: 2026, clau: '12', valors: [0, 0, 1, 0] },
        { any: 2027, clau: '1', valors: [1, 2, 0, 0] },
      ]);
    },
  );
  P('R-70 (C39): sin «Fecha Entrega» se sigue usando la mayor fecha de la fila ', function () {
    var f = venta('2026-11-05', '', 'a@resi.demo.example', 1, -5, 'Menú Completo'),
      h = cab15();
    h[9] = 'Otra';
    eq(VEN.analizarFilas([h, f], {}).contracte, [{ any: 2026, clau: '11', valors: [0, 0, 1, 0] }]);
  });
  P(
    'R-70 (C40): una devolución resta de su mes; una venta sin fecha no se asigna a ningún mes y se cuenta aparte',
    function () {
      var dev = venta('2026-11-03', '2026-11-03', 'a@cole.demo.example', 1, 5, 'Menú Completo');
      dev[3] = 'Devolución';
      var r = VEN.analizarFilas(
        [
          cab15(),
          venta('2026-11-02', '2026-11-02', 'a@cole.demo.example', 1, -5, 'Menú Completo'),
          venta('2026-11-02', '2026-11-02', 'a@cole.demo.example', 1, -5, 'Menú Completo'),
          dev,
          venta('', '', 'a@cole.demo.example', 1, -5, 'Menú Completo'),
        ],
        {},
      );
      eq(
        [r.contracte[0].valors, r.contracte_sin_fecha],
        [
          [1, 0, 0, 0],
          [1, 0, 0, 0],
        ],
      );
    },
  );
  function libroCalcul(filas) {
    var ws = XLSX.utils.aoa_to_sheet(filas),
      wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Menús');
    return wb;
  }
  function calcul(p1, p2, p3) {
    return [
      [null, 'Càlcul de menús'],
      [
        null,
        'x',
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        'Any contracte 2026 · gener – desembre 2026',
      ],
      [],
      [],
      [],
      [null, 'PARÀMETRES', 'Bonificació al client per menú sencer (€)', null, null, null, p1],
      [null, null, 'Bonificació al client per mitjà menú (€)', null, null, null, p2],
      [null, null, 'Equivalència: 1 mitjà menú = x sencer', null, null, null, p3],
      [],
      [],
      [],
      [null, 'Mes', 'Sencers\nCole', 'Mitjos\nCole', 'Sencers\nResi', 'Mitjos\nResi', 'Total\nSencers'],
      [null, 'Setembre 2026', 210, 64, 48, 60],
      [null, 'Octubre 2026', 300, 52, 55, 90],
      [null, 'Novembre 2026'],
      [null, 'Gener 2026'],
      [null, 'Desembre 2026'],
      [null, 'TOTAL ANY'],
    ];
  }
  P('R-73 (C41): se lee el full Calcul: año de contrato, parámetros y columnas de entrada', function () {
    var c = CAL.leeContracte(XLSX, libroCalcul(calcul(1, 2, 0.5)), 'x.xlsx');
    eq(
      [c.any, c.params, c.cols, c.fila_totals],
      [2026, { bonif_sencer: 1, bonif_mitja: 2, equivalencia: 0.5 }, { sc: 3, mc: 4, sr: 5, mr: 6 }, 18],
    );
  });
  P('R-73 (C42): cada mes del full: su fila y sus 4 cifras (vacío = null)', function () {
    var c = CAL.leeContracte(XLSX, libroCalcul(calcul(1, 2, 0.5)), 'x.xlsx');
    eq(
      [c.files['9'], c.files['10'], c.files['11'], c.files['1'].fila, c.files['12'].fila],
      [
        { fila: 13, etiqueta: 'Setembre 2026', valors: [210, 64, 48, 60] },
        { fila: 14, etiqueta: 'Octubre 2026', valors: [300, 52, 55, 90] },
        { fila: 15, etiqueta: 'Novembre 2026', valors: [null, null, null, null] },
        16,
        17,
      ],
    );
  });
  P('R-73 (C43): un Excel que no es el Calcul da un error que explica qué se esperaba', function () {
    var error = '';
    try {
      CAL.leeContracte(
        XLSX,
        libroCalcul([
          ['hola', 'adeu'],
          [1, 2],
        ]),
        'otra.xlsx',
      );
    } catch (e) {
      error = e.message;
    }
    eq(/no sembla el full Calcul/.test(error) && /Sencers Cole/.test(error), true);
  });
  P('R-73 (C44): sin parámetros en el full se usan 1 / 1 / 0,5 y se marca que son por defecto', function () {
    var c = CAL.leeContracte(XLSX, libroCalcul(calcul(null, null, null)), 'x.xlsx');
    eq(
      [c.params, c.params_per_defecte.bonif_sencer],
      [{ bonif_sencer: 1, bonif_mitja: 1, equivalencia: 0.5 }, true],
    );
  });
  P(
    'R-72 (C45): acumulado: septiembre 258 sencers / 124 mitjos + octubre 355 / 142 → 613 + 532 = 1145 € de retorno y 568 menús de profesores (tarifas 1 / 2, equivalencia 0,5)',
    function () {
      var r = CON.resumen(CAL.leeContracte(XLSX, libroCalcul(calcul(1, 2, 0.5)), 'x.xlsx'), null);
      eq(
        [
          r.mesos_omplerts,
          r.total.valors,
          r.total.ts,
          r.total.tm,
          cerca(r.total.ret, 1145),
          cerca(r.total.prof, 568),
        ],
        [2, [510, 116, 103, 150], 613, 266, true, true],
      );
    },
  );
  P(
    'R-72 (C46): al aplicar noviembre 325/48/72/95 la fila sale «nou»: 397 sencers, 143 mitjos, 683 € (397×1 + 143×2)',
    function () {
      var r = CON.resumen(CAL.leeContracte(XLSX, libroCalcul(calcul(1, 2, 0.5)), 'x.xlsx'), {
          11: [325, 48, 72, 95],
        }),
        nov = r.filas.filter(function (x) {
          return x.clau === '11';
        })[0];
      eq(
        [nov.ts, nov.tm, cerca(nov.ret, 683), nov.nuevo, nov.cambia, r.mesos_omplerts],
        [397, 143, true, true, true, 3],
      );
    },
  );
  P(
    'R-72 (C47): si el mes aplicado trae las mismas cifras que el full, se marca «nuevo» pero sin cambio',
    function () {
      var r = CON.resumen(CAL.leeContracte(XLSX, libroCalcul(calcul(1, 2, 0.5)), 'x.xlsx'), {
          10: [300, 52, 55, 90],
        }),
        oct = r.filas.filter(function (x) {
          return x.clau === '10';
        })[0];
      eq([oct.nuevo, oct.cambia], [true, false]);
    },
  );
  P(
    'R-74 (C48): por defecto solo se marcan las filas del mes principal del archivo (octubre suelto no)',
    function () {
      var inf = {
        mes_predominant: [2026, 11],
        contracte: [
          { any: 2026, clau: '10', valors: [1, 0, 0, 0] },
          { any: 2026, clau: '11', valors: [9, 0, 0, 0] },
        ],
      };
      eq(CONV.seleccionDefecto(inf), { '2026|10': false, '2026|11': true });
    },
  );
  P('R-74 (C49): en un archivo de enero con entregas del 30/12, solo se marca enero (año 2027)', function () {
    var inf = {
      mes_predominant: [2027, 1],
      contracte: [
        { any: 2026, clau: '12', valors: [1, 0, 0, 0] },
        { any: 2027, clau: '1', valors: [2, 0, 0, 0] },
      ],
    };
    eq(CONV.seleccionDefecto(inf), { '2026|12': false, '2027|1': true });
  });
  P(
    'R-74 (C50): solo se escriben en el full las filas marcadas y del año de contrato de ese full',
    function () {
      var calc = {
        any: 2026,
        files: {
          10: { valors: [1, 1, 1, 1] },
          11: { valors: [2, 2, 2, 2] },
          9: { valors: [0, 0, 0, 0] },
        },
      };
      var inf = {
        contracte: [
          { any: 2026, clau: '10', valors: [5, 5, 5, 5] },
          { any: 2026, clau: '11', valors: [6, 6, 6, 6] },
          { any: 2025, clau: '12', valors: [7, 7, 7, 7] },
        ],
      };
      eq(CONV.nuevosDe(calc, inf, { '2026|10': false, '2026|11': true, '2025|12': true }), {
        11: [6, 6, 6, 6],
      });
    },
  );

  /* ---- Cambios 12/2026: hojas de comedor y de bistec (R-80…R-86). Resultado calculado a mano ---- */
  function ped(ticket, nombre, correo, hora, menu, estado, obs) {
    var r = {
      'Número de ticket': ticket,
      Comensal: nombre,
      Email: correo,
      'Hora entr.': hora,
      Menú: menu,
      Estado: estado || 'Aceptado',
    };
    if (obs) r['Observ.'] = obs;
    return r;
  }
  var DIA = '27/11/2026 ';
  var MAPA = {
    sopa: 'primer',
    ensalada: 'primer',
    pollo: 'segon',
    'bistec de ternera': 'segon',
    flan: 'altre',
  };
  var PEDIDOS = [
    ped('T1', 'Berta', 'b@correo.example', DIA + '13:00:00', 'Sopa'),
    ped('T1', 'Berta', 'b@correo.example', DIA + '13:00:00', 'Pollo (x2)', 'Aceptado', 'sense sal'),
    ped('T2', 'Àlex', 'a@correo.example', DIA + '13:00:00', 'Bistec de ternera'),
    ped('T3', 'Anna', 'anna@correo.example', DIA + '13:00:00', 'Ensalada'),
    ped('T4', '', 'nom.cognom@correo.example', DIA + '14:00:00', 'Bistec de ternera'),
    ped('T4', '', 'nom.cognom@correo.example', DIA + '14:00:00', 'Flan'),
    ped('T5', 'Cris', 'c@correo.example', DIA + '14:00:00', 'Sopa', 'Cancelado'),
    ped('T6', 'Dani', 'd@correo.example', DIA + '14:00:00', 'Pollo'),
  ];
  P('R-81 (C51): la fecha sale de «Hora entr.»: dd/mm/aaaa o aaaa-mm-dd; si no hay fecha, nada', function () {
    eq(
      [
        COC.fechaDe('30/9/2026 14:00:00'),
        COC.fechaDe('2026-11-27 13:00'),
        COC.fechaDe('tarde'),
        COC.fechaDe(''),
      ],
      ['2026-09-30', '2026-11-27', null, null],
    );
  });
  P('R-81 (C52): 27/11/2026 es viernes; 26/11/2026 (jueves) y 25/11/2026 (miércoles) no', function () {
    eq(
      [
        COC.esViernes('2026-11-27'),
        COC.esViernes('2026-11-26'),
        COC.esViernes('2026-11-25'),
        COC.esViernes(null),
        COC.DIES[COC.diaSemana('2026-11-27')],
      ],
      [true, false, false, false, 'divendres'],
    );
  });
  P(
    'D1 (C53): un comensal sin nombre se muestra con la parte del correo antes de la @ («nom.cognom» → «Nom Cognom»)',
    function () {
      eq(
        [
          COC.nombreDeCorreo('nom.cognom@correo.example'),
          COC.nombreDeCorreo('joan_perez-x@correo.example'),
          COC.nombreDeCorreo(''),
        ],
        ['Nom Cognom', 'Joan Perez X', ''],
      );
    },
  );
  P(
    'R-80 (C54): cada ticket es un comensal con sus platos; los cancelados no cuentan; el multiplicador (x2) se separa del nombre',
    function () {
      var c = COC.analizarRegistros(PEDIDOS),
        b = c.comensals.filter(function (x) {
          return x.nom === 'Berta';
        })[0];
      eq(
        [
          c.comensals.length,
          b.hora,
          b.platos,
          c.data,
          c.comensals.filter(function (x) {
            return x.nom === 'Cris';
          }).length,
        ],
        [
          5,
          '13:00',
          [
            { nom: 'Sopa', unitats: 1, obs: '' },
            { nom: 'Pollo', unitats: 2, obs: 'sense sal' },
          ],
          '2026-11-27',
          0,
        ],
      );
    },
  );
  P(
    'R-80 (C55): el comensal sin nombre toma el del correo, y el resto de datos agregados de la comanda no cambian',
    function () {
      var c = COC.analizarRegistros(PEDIDOS);
      eq(
        [
          c.comensals.some(function (x) {
            return x.nom === 'Nom Cognom';
          }),
          COC.totalPlats(c),
          c.blocs.map(function (b) {
            return b.hour;
          }),
        ],
        [true, 8, ['13:00', '14:00']],
      );
    },
  );
  P(
    'R-82 (C56): el tipo de plato se busca por nombre sin acentos ni mayúsculas; sin tipo = null',
    function () {
      eq(
        [
          COC.tipusDe('  SOPA ', MAPA),
          COC.tipusDe('Bistec de Ternera', MAPA),
          COC.tipusDe('Paella', MAPA),
          COC.normaPlat('Llentíes  Estofades'),
        ],
        ['primer', 'segon', null, 'llenties estofades'],
      );
    },
  );
  P(
    'R-82 (C57): sugerencia: gana la palabra clave que sale antes («Arroz con pollo» → 1r, «Pollo con arroz» → 2n); sin pista, nada',
    function () {
      eq(
        [
          COC.sugiereTipus('Arroz con pollo'),
          COC.sugiereTipus('Pollo con arroz'),
          COC.sugiereTipus('Plat estrany'),
          COC.sugiereTipus('Crema de verduras'),
          COC.sugiereTipus('Merluza al horno'),
        ],
        ['primer', 'segon', null, 'primer', 'segon'],
      );
    },
  );
  P('R-82 (C58): los platos sin tipo se piden una sola vez cada uno, con sus raciones', function () {
    var c = COC.analizarRegistros(
      PEDIDOS.concat([
        ped('T9', 'Eva', 'e@correo.example', DIA + '14:00:00', 'Paella'),
        ped('T10', 'Fer', 'f@correo.example', DIA + '13:00:00', 'Paella'),
      ]),
    );
    eq(
      COC.platosSinTipo(c, MAPA).map(function (p) {
        return [p.nom, p.unitats, p.sugerit];
      }),
      [['Paella', 2, null]],
    );
  });
  P(
    'R-83 (C59): hoja de cocina: platos de una franja por tipo (1r, 2n, altres), alfabéticos en el orden del archivo, sin los de 0 raciones',
    function () {
      var c = COC.analizarRegistros(PEDIDOS),
        g = COC.agrupaPerTipus(c.blocs[1], MAPA);
      eq(
        [
          g.primer.map(function (d) {
            return d.name;
          }),
          g.segon.map(function (d) {
            return d.name + ':' + d.count;
          }),
          g.altre.map(function (d) {
            return d.name;
          }),
          g.sense.length,
        ],
        [[], ['Bistec de ternera:1', 'Pollo:1'], ['Flan'], 0],
      );
    },
  );
  P(
    'R-84 (C60): comedor 13:00: Àlex, Anna y Berta por orden alfabético (la À cuenta como A); Berta con sopa y pollo (x2)',
    function () {
      var l = COC.llistaComedor(COC.analizarRegistros(PEDIDOS), '13:00', MAPA);
      eq(
        l.map(function (x) {
          return x.nom;
        }),
        ['Àlex', 'Anna', 'Berta'],
      );
      eq(
        [l[0].primer, l[0].segon, l[2].primer, l[2].segon, l[2].obs],
        [[], ['Bistec de ternera'], ['Sopa'], ['Pollo (x2)'], ['sense sal']],
      );
    },
  );
  P(
    'R-84 (C61): solo salen las horas con comensales, ordenadas, y «Hora no reconeguda» la última',
    function () {
      var c = COC.analizarRegistros(
        PEDIDOS.concat([
          ped('T11', 'Gil', 'g@correo.example', 'sin hora', 'Sopa'),
          ped('T12', 'Hug', 'h@correo.example', DIA + '12:30:00', 'Sopa'),
        ]),
      );
      eq(COC.horesComensals(c), ['12:30', '13:00', '14:00', COC.HORA_DESCONEGUDA]);
    },
  );
  P(
    'R-85 (C62): bistec: solo quien lo pidió, por hora, con su plato; el flan del mismo comensal no sale; 14:00 → «Nom Cognom»',
    function () {
      var b = COC.llistaBistec(COC.analizarRegistros(PEDIDOS), MAPA);
      eq(
        b.map(function (h) {
          return [
            h.hora,
            h.comensals.map(function (x) {
              return x.nom + ':' + x.segon.concat(x.altre).join('/');
            }),
            h.racions,
          ];
        }),
        [
          ['13:00', ['Àlex:Bistec de ternera'], 1],
          ['14:00', ['Nom Cognom:Bistec de ternera'], 1],
        ],
      );
    },
  );
  P(
    'R-85 (C63): qué es bistec: «Bistec de ternera», «bistek», «Bisté»; no «Pollo» ni «Hamburguesa»',
    function () {
      eq(['Bistec de ternera', 'BISTEK a la plancha', 'Bisté', 'Pollo', 'Hamburguesa'].map(COC.esBistec), [
        true,
        true,
        true,
        false,
        false,
      ]);
    },
  );
  P(
    'R-24 (C64): corregir el nombre de un plato en una hora lo cambia también en la lista de comensales de esa hora (no en otras)',
    function () {
      var c = COC.analizarRegistros(
        PEDIDOS.concat([
          ped('T20', 'Eva', 'e@correo.example', DIA + '13:00:00', 'Sopa'),
          ped('T21', 'Fer', 'f@correo.example', DIA + '14:00:00', 'Sopa'),
        ]),
      );
      COC.renombraEnComensals(c, '13:00', 'Sopa', 'Sopa de peix');
      eq(
        c.comensals
          .filter(function (x) {
            return x.platos[0].nom === 'Sopa de peix';
          })
          .map(function (x) {
            return x.nom;
          }),
        ['Berta', 'Eva'],
      );
    },
  );

  /* ================= Carga a demanda de SheetJS (M.1 · velocidad). No toca ningún cálculo ================= */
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
  P('M.1: la librería Excel no se pide mientras nadie la necesita', function () {
    var d = falsoDoc();
    XLSX_DEMANDA.crea(d, {});
    eq([d.creados.length, d.head.anadidos.length], [0, 0]);
  });
  P(
    'M.1: dos peticiones seguidas comparten UN solo script y las dos reciben la librería al cargar',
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
    'M.1: con la librería ya cargada, pedirla otra vez responde al momento y no crea otro script',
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
    'M.1: si el script falla, todos los que esperaban reciben el error, se retira el script y se puede reintentar',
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
  P('M.1: un script que carga pero no deja la librería disponible se trata como fallo', function () {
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
    'M.1: se crea un único <script> clásico cuyo src es siempre lib/xlsx.full.min.js (la ruta no se puede cambiar)',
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

  /* ================= M.3 · lo que antes estaba copiado en varios archivos y ahora se escribe una sola vez ================= */
  P('M.3: fechas en hora local con ceros delante (5 mar 2026 09:05:03 y 25 dic 2026 23:59:59)', function () {
    var d = new Date(2026, 2, 5, 9, 5, 3),
      f = new Date(2026, 11, 25, 23, 59, 59);
    eq(
      [C.cero2(7), C.cero2(10), C.fechaEs(d), C.isoDia(d), C.horaMin(d), C.isoDiaHora(d)],
      ['07', '10', '05/03/2026', '2026-03-05', '09:05', '2026-03-05T09:05:03'],
    );
    eq(
      [C.fechaEs(f), C.isoDia(f), C.horaMin(f), C.isoDiaHora(f)],
      ['25/12/2026', '2026-12-25', '23:59', '2026-12-25T23:59:59'],
    );
  });
  P(
    'M.3: letras de columna de Excel: 1 = A, 26 = Z, 27 = AA, 52 = AZ, 702 = ZZ, 703 = AAA, y al revés',
    function () {
      var n = [1, 26, 27, 52, 53, 702, 703],
        l = ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA'];
      eq(
        [
          n.map(function (x) {
            return X.colLetra(x);
          }),
          l.map(function (x) {
            return X.colNum(x);
          }),
        ],
        [l, n],
      );
    },
  );
  P(
    'M.3: el desplegable de tipo de plato sale de COC.TIPUS y COC.ETIQUETA_TIPUS: 1r, 2n, Altres, en ese orden',
    function () {
      eq(
        COC.TIPUS.map(function (t) {
          return COC.ETIQUETA_TIPUS[t];
        }),
        ['1r', '2n', 'Altres'],
      );
    },
  );

  /* ---- Avisos del motor al elegir archivo: salen en catalán (LIM.traduce) ---- */
  // Nota: estas pruebas alimentan a LIM.traduce con el castellano del motor antiguo; el motor nuevo ya lanza estos avisos en catalán, así que prueban la red de seguridad, no lo que el motor genera hoy.
  var PROHIBIDAS = /Tipo de archivo|no admitido|Archivo demasiado grande|se aceptan|máx\./;
  P(
    'Avisos de archivo: «Archivo demasiado grande» sale en catalán con el tope que dice el motor',
    function () {
      var t = LIM.traduce(new Error('Archivo demasiado grande (máx. 25 MB)'));
      eq([t, PROHIBIDAS.test(t)], ['El fitxer és massa gran (màxim 25 MB).', false]);
    },
  );
  P(
    'Avisos de archivo: «Tipo de archivo no admitido» sale en catalán con el nombre y las extensiones',
    function () {
      var t = LIM.traduce('Tipo de archivo no admitido: notes (1).txt (se aceptan .xlsx, .xlsm, .xls)');
      eq(
        [t, PROHIBIDAS.test(t)],
        [
          "Aquest tipus de fitxer no es pot carregar aquí: «notes (1).txt». S'accepten: .xlsx, .xlsm, .xls.",
          false,
        ],
      );
    },
  );
  P('Avisos de archivo: cualquier otro mensaje (texto o Error) pasa tal cual', function () {
    eq(
      [
        LIM.traduce('El fitxer està buit (0 bytes).'),
        LIM.traduce(new Error('Error de prova')),
        LIM.traduce('Archivo demasiado grande'),
      ],
      ['El fitxer està buit (0 bytes).', 'Error de prova', 'Archivo demasiado grande'],
    );
  });

  BR.ejecutarPruebas(BR.$('#resultado'));
})();
