/* =====================================================================
   INFORMES EXCEL · diseño de las hojas de los tres informes y la comparativa . Cada función devuelve {hojas: [...]} para XLSXW.crear.
   Los importes se calculan sin redondear y se redondean a 2 decimales solo al escribirlos (sin redondeos intermedios).
   ===================================================================== */
(function () {
  'use strict';

  var EXP = {},
    C = window.COMUN,
    X = window.XIO;
  var FMT_EUR = '#,##0.00 "€"',
    FMT_NUM = '#,##0',
    FMT_PCT = '+0.0"%";-0.0"%";"="';

  /* ---------- Constructor de hojas con una API mínima de hojas ---------- */
  function Hoja(nombre) {
    this.nombre = nombre;
    this.c = {};
    this.merges = [];
    this.anchos = [];
    this.alturas = {};
    this.congelar = null;
    this.graficos = [];
  }
  Hoja.prototype.cel = function (r, c) {
    var k = r + ',' + c;
    return this.c[k] || (this.c[k] = { r: r, c: c, v: null });
  };
  Hoja.prototype.write = function (r, c, v, o) {
    // o = {fill, fnt, aln, bdr, fmt}
    o = o || {};
    var x = this.cel(r, c);
    x.v = v === undefined ? null : v;
    if (o.fill) x.rel = o.fill;
    if (o.fnt) x.f = o.fnt;
    if (o.aln) x.a = o.aln;
    if (o.bdr) x.b = o.bdr;
    if (o.fmt) x.z = o.fmt;
    return x;
  };
  Hoja.prototype.merge = function (r1, c1, r2, c2) {
    this.merges.push(X.colLetra(c1) + r1 + ':' + X.colLetra(c2) + r2);
  };
  Hoja.prototype.styleRange = function (r1, c1, r2, c2, o) {
    for (var r = r1; r <= r2; r++)
      for (var c = c1; c <= c2; c++) {
        var x = this.cel(r, c);
        if (o.fill) x.rel = o.fill;
        if (o.bdr) x.b = o.bdr;
      }
  };
  Hoja.prototype.widths = function (a) {
    this.anchos = a.slice();
  };
  Hoja.prototype.height = function (r, h) {
    this.alturas[r] = h;
  };
  Hoja.prototype.spec = function () {
    return {
      nombre: this.nombre,
      cuadricula: true,
      anchos: this.anchos,
      alturas: this.alturas,
      congelar: this.congelar,
      combinar: this.merges,
      graficos: this.graficos,
      celdas: Object.keys(this.c).map(function (k) {
        var x = this.c[k],
          e = {};
        if (x.f) e.f = x.f;
        if (x.rel) e.rel = x.rel;
        if (x.b) e.b = x.b;
        if (x.a) e.a = x.a;
        if (x.z) e.z = x.z;
        return { r: x.r, c: x.c, v: x.v, e: Object.keys(e).length ? e : null };
      }, this),
    };
  };
  function font(o) {
    o = o || {};
    return { n: 'Arial', s: o.size || 10, b: !!o.bold, i: !!o.italic, c: o.color || '000000' };
  }
  function align(o) {
    o = o || {};
    return { h: o.h || 'left', v: o.v || 'center', w: !!o.wrap };
  }
  function border(rgb) {
    var l = ['thin', rgb || 'BBBBBB'];
    return { l: l, r: l, t: l, bt: l };
  }
  function bottomBorder(rgb) {
    return { bt: ['thin', rgb || 'CBD5E1'] };
  }
  function r2(x) {
    return Number(C.fijo(x || 0, 2));
  } // redondeo a 2 decimales (la mitad va al par)
  function pyFloat(x) {
    return Number.isInteger(x) ? x.toFixed(1) : String(x);
  } // 4.0, 4.2857

  /* =============== Informe de ventas =============== */
  (function () {
    var BLAU = '00529B',
      NAVY = '1E293B',
      GRIS_TOTAL = 'E2E8F0',
      BLAU_COL = '2563EB',
      LILA_RES = '9333EA';
    function titol(ws, row, text, last) {
      ws.merge(row, 1, row, last);
      ws.styleRange(row, 1, row, last, { fill: BLAU });
      ws.write(row, 1, text, {
        fill: BLAU,
        fnt: font({ bold: true, color: 'FFFFFF', size: 16 }),
        aln: align({ h: 'center' }),
      });
      ws.height(row, 28);
    }
    function seccio(ws, row, text, last) {
      ws.merge(row, 1, row, last);
      ws.styleRange(row, 1, row, last, { fill: NAVY });
      ws.write(row, 1, text, {
        fill: NAVY,
        fnt: font({ bold: true, color: 'FFFFFF', size: 12 }),
        aln: align({ h: 'left' }),
      });
      ws.height(row, 20);
    }
    function parella(ws, row, etq, valor, fmt) {
      ws.write(row, 1, etq, {
        fnt: font({ bold: true, color: '475569' }),
        aln: align({ h: 'left' }),
        bdr: bottomBorder(),
      });
      ws.write(row, 2, valor, {
        fnt: font({ bold: true, color: fmt === FMT_EUR ? '059669' : '0F172A' }),
        aln: align({ h: 'right' }),
        bdr: bottomBorder(),
        fmt: fmt,
      });
    }
    var CAP = [
      ['Data de Consum', 18],
      ['Total Pax', 12],
      ['Total Dia (€)', 15],
      ['Col/Pers (Pax)', 15],
      ['Col/Pers (€)', 15],
      ['Resid. (Pax)', 15],
      ['Resid. (€)', 15],
      ['Sencers (Tot)', 14],
      ['Sencers (Col)', 14],
      ['Sencers (Res)', 14],
      ['Mitjos (Tot)', 14],
      ['Mitjos (Col)', 14],
      ['Mitjos (Res)', 14],
      ['Entrepans (Tot)', 14],
      ['Entrepans (Col)', 14],
      ['Entrepans (Res)', 14],
    ];

    EXP.vendes = function (inf) {
      var ws = new Hoja('Resum General');
      ws.widths([38, 22]);
      titol(ws, 1, 'AUDITORIA DE VENDES - CENTRE DEMO', 2);
      var row = 3;
      seccio(ws, row, '▶ MÈTRIQUES GLOBALS', 2);
      row++;
      [
        ['Ingressos Nets Totals', inf.total_revenue, FMT_EUR],
        ['Menús Sencers (Total)', inf.menus_enteros, FMT_NUM],
        ['Ingressos Menús Sencers', inf.ingresos_menus, FMT_EUR],
        ['Mitjos Menús (Total)', inf.medios_menus, FMT_NUM],
        ['Ingressos Mitjos Menús', inf.ingresos_medios, FMT_EUR],
        ['Entrepans (Total)', inf.bocadillos, FMT_NUM],
        ['Ingressos Entrepans', inf.ingresos_bocadillos, FMT_EUR],
      ].forEach(function (p) {
        parella(ws, row, p[0], p[1], p[2]);
        row++;
      });
      row++;
      seccio(ws, row, '▶ ORIGEN COMENSALS (PAX)', 2);
      row++;
      parella(ws, row, 'Residència (Total Pax)', inf.pax_residencia, FMT_NUM);
      row++;
      parella(ws, row, 'Col·legi / Personal (Total Pax)', inf.pax_colegio, FMT_NUM);
      row += 2;
      seccio(ws, row, '▶ ACUMULAT: MENÚS SENCERS', 2);
      row++;
      [
        ['Residència (Pax)', inf.un_menu_res, FMT_NUM],
        ['Residència (Ingressos)', inf.in_menu_res, FMT_EUR],
        ['Col·legi / Personal (Pax)', inf.un_menu_col, FMT_NUM],
        ['Col·legi / Personal (Ingressos)', inf.in_menu_col, FMT_EUR],
      ].forEach(function (p) {
        parella(ws, row, p[0], p[1], p[2]);
        row++;
      });
      row++;
      seccio(ws, row, '▶ ACUMULAT: MITJOS MENÚS', 2);
      row++;
      [
        ['Residència (Pax)', inf.un_med_res, FMT_NUM],
        ['Residència (Ingressos)', inf.in_med_res, FMT_EUR],
        ['Col·legi / Personal (Pax)', inf.un_med_col, FMT_NUM],
        ['Col·legi / Personal (Ingressos)', inf.in_med_col, FMT_EUR],
      ].forEach(function (p) {
        parella(ws, row, p[0], p[1], p[2]);
        row++;
      });

      var wd = new Hoja('Desglossament Diari');
      wd.widths(
        CAP.map(function (c) {
          return c[1];
        }),
      );
      CAP.forEach(function (c, i) {
        wd.write(1, i + 1, c[0], {
          fill: NAVY,
          fnt: font({ bold: true, color: 'FFFFFF' }),
          aln: align({ h: 'center', wrap: true }),
          bdr: border('CBD5E1'),
        });
      });
      wd.height(1, 30);
      var totals = [];
      for (var t = 0; t < 15; t++) totals.push(0);
      var estils = [
        [FMT_NUM, '000000', false],
        [FMT_EUR, '000000', true],
        [FMT_NUM, BLAU_COL, false],
        [FMT_EUR, BLAU_COL, false],
        [FMT_NUM, LILA_RES, false],
        [FMT_EUR, LILA_RES, false],
        [FMT_NUM, '000000', false],
        [FMT_NUM, BLAU_COL, false],
        [FMT_NUM, LILA_RES, false],
        [FMT_NUM, '000000', false],
        [FMT_NUM, BLAU_COL, false],
        [FMT_NUM, LILA_RES, false],
        [FMT_NUM, '000000', false],
        [FMT_NUM, BLAU_COL, false],
        [FMT_NUM, LILA_RES, false],
      ];
      var r = 2;
      inf.daily_breakdown.forEach(function (d, i) {
        var bg = i % 2 === 0 ? 'F8FAFC' : 'F1F5F9';
        var valors = [
          d.total_comensales,
          d.total_revenue,
          d.colegio_comensales,
          d.colegio_revenue,
          d.residencia_comensales,
          d.residencia_revenue,
          d.platos_enteros,
          d.col_enteros,
          d.res_enteros,
          d.platos_medios,
          d.col_medios,
          d.res_medios,
          d.platos_bocadillos,
          d.col_bocadillos,
          d.res_bocadillos,
        ];
        totals = totals.map(function (x, k) {
          return x + valors[k];
        });
        wd.write(r, 1, d.date, {
          fill: bg,
          fnt: font({ bold: true }),
          aln: align({ h: 'center' }),
          bdr: border('CBD5E1'),
        });
        valors.forEach(function (v, k) {
          var s = estils[k];
          wd.write(r, k + 2, s[0] === FMT_EUR ? r2(v) : v, {
            fill: bg,
            fnt: font({ bold: s[2], size: 9, color: s[1] }),
            aln: align({ h: 'center' }),
            bdr: border('CBD5E1'),
            fmt: s[0],
          });
        });
        r++;
      });
      wd.write(r, 1, 'TOTALS ➔', {
        fill: GRIS_TOTAL,
        fnt: font({ bold: true, color: NAVY, size: 12 }),
        aln: align({ h: 'center' }),
        bdr: border('CBD5E1'),
      });
      var fm = [FMT_NUM, FMT_EUR, FMT_NUM, FMT_EUR, FMT_NUM, FMT_EUR].concat([
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
        FMT_NUM,
      ]);
      totals.forEach(function (v, k) {
        wd.write(r, k + 2, fm[k] === FMT_EUR ? r2(v) : v, {
          fill: GRIS_TOTAL,
          fnt: font({ bold: true, color: NAVY, size: 12 }),
          aln: align({ h: 'center' }),
          bdr: border('CBD5E1'),
          fmt: fm[k],
        });
      });
      wd.congelar = 'A2';
      return { hojas: [ws.spec(), wd.spec()] };
    };
    EXP.nombreVendes = function (hoy) {
      return 'Informe_Vendes_Demo_' + C.isoDia(hoy) + '.xlsx';
    };
  })();

  /* =============== Informe de esmorzars =============== */
  (function () {
    var NAVY = '1B2A4A',
      NAVY_MID = '243B61',
      NAVY_LIGHT = '2C4770',
      TEAL = '0D6E6E',
      TEAL_LITE = 'E0F2F1',
      GREEN = '1A7A4A',
      AMBER = 'FFF3CD',
      AMBER_DARK = '7B5800',
      GREY_DARK = '444455',
      WHITE = 'FFFFFF',
      ROW_ALT = 'F0FAF0',
      OR_KPI = '8B6914';
    function banner(ws, row, c1, c2, text, o) {
      o = o || {};
      var bg = o.bg || NAVY;
      ws.merge(row, c1, row, c2);
      ws.styleRange(row, c1, row, c2, { fill: bg, bdr: border() });
      ws.write(row, c1, text, {
        fill: bg,
        fnt: font({ bold: true, size: o.size || 15, color: WHITE }),
        aln: align({ h: 'center' }),
        bdr: border(),
      });
      ws.height(row, o.height || 42);
    }
    function section(ws, row, c1, c2, text, bg) {
      bg = bg || TEAL;
      ws.merge(row, c1, row, c2);
      ws.styleRange(row, c1, row, c2, { fill: bg, bdr: border('999999') });
      ws.write(row, c1, text, {
        fill: bg,
        fnt: font({ bold: true, size: 10, color: WHITE }),
        aln: align({ h: 'left' }),
        bdr: border('999999'),
      });
      ws.height(row, 22);
    }
    function th(ws, row, col, text, bg) {
      ws.write(row, col, text, {
        fill: bg || NAVY_LIGHT,
        fnt: font({ bold: true, size: 9, color: WHITE }),
        aln: align({ h: 'center', wrap: true }),
        bdr: border(),
      });
    }
    function td(ws, row, col, v, o) {
      o = o || {};
      ws.write(row, col, v, {
        fill: o.bg || WHITE,
        fnt: font({ bold: !!o.bold, size: 9, color: o.color || '000000' }),
        aln: align({ h: o.h || 'center', v: 'top', wrap: !!o.wrap }),
        bdr: border(),
        fmt: o.fmt,
      });
    }
    function note(ws, row, cLabel, label, c1, c2, text, height) {
      ws.write(row, cLabel, label, {
        fill: 'EEEEF8',
        fnt: font({ bold: true, size: 9, color: '333355' }),
        aln: align({ h: 'left' }),
        bdr: border(),
      });
      ws.merge(row, c1, row, c2);
      ws.styleRange(row, c1, row, c2, { fill: WHITE, bdr: border() });
      ws.write(row, c1, text, {
        fill: WHITE,
        fnt: font({ size: 9, italic: true, color: '444444' }),
        aln: align({ h: 'left', wrap: true }),
        bdr: border(),
      });
      ws.height(row, height || 18);
    }
    function plantaPlana(inf) {
      return Object.keys(inf.plantes).map(function (nom) {
        var p = inf.plantes[nom];
        return [
          nom,
          p.total_residents,
          r2(p.cost_diari),
          r2(p.cost_setmanal),
          r2(p.cost_diari + p.cost_setmanal),
        ];
      });
    }

    EXP.esmorzars = function (inf, preus, hoy) {
      // 1 · Resum executiu
      var ws = new Hoja('Resum Executiu');
      ws.widths([2, 28, 14, 14, 15, 15, 16, 2]);
      var plantes = plantaPlana(inf),
        totalDiari = r2(
          plantes.reduce(function (s, p) {
            return s + p[2];
          }, 0),
        ),
        totalSet = r2(
          plantes.reduce(function (s, p) {
            return s + p[3];
          }, 0),
        ),
        totalMes = r2(totalDiari + totalSet);
      var periode = inf.nom_periode;
      banner(ws, 1, 2, 7, "CENTRE DEMO  ·  INFORME DE FACTURACIÓ D'ESMORZARS", { size: 17, height: 48 });
      ws.merge(2, 2, 2, 7);
      ws.styleRange(2, 2, 2, 7, { fill: NAVY_MID });
      ws.write(
        2,
        2,
        'Període: ' +
          periode +
          '  ·  ' +
          inf.dies_del_mes +
          ' dies  ·  ' +
          pyFloat(inf.setmanes_del_mes) +
          ' setmanes equivalents  ·  Emès: ' +
          C.fechaEs(hoy),
        { fill: NAVY_MID, fnt: font({ size: 10, color: WHITE, italic: true }), aln: align({ h: 'center' }) },
      );
      ws.height(2, 22);
      ws.height(3, 10);
      [
        [[2, 3], NAVY, String(inf.total_residents), 'residents analitzats'],
        [[4, 5], TEAL, C.fijo(totalDiari, 2) + ' €', 'extres diaris × ' + inf.dies_del_mes + ' dies'],
        [[6, 7], OR_KPI, C.fijo(totalSet, 2) + ' €', 'extres setmanals acumulats'],
      ].forEach(function (k) {
        var c1 = k[0][0],
          c2 = k[0][1];
        [4, 5, 6].forEach(function (row) {
          ws.merge(row, c1, row, c2);
          ws.styleRange(row, c1, row, c2, { fill: k[1] });
        });
        ws.write(4, c1, k[2], {
          fill: k[1],
          fnt: font({ bold: true, size: 22, color: WHITE }),
          aln: align({ h: 'center', v: 'bottom' }),
        });
        ws.write(5, c1, k[3], {
          fill: k[1],
          fnt: font({ size: 9, color: 'CCDDEE', italic: true }),
          aln: align({ h: 'center', v: 'top' }),
        });
      });
      ws.height(4, 36);
      ws.height(5, 16);
      ws.height(6, 6);
      banner(
        ws,
        7,
        2,
        7,
        'TOTAL FACTURABLE  ' + periode.toUpperCase() + ':    ' + C.fijo(totalMes, 2) + ' €',
        { size: 16, height: 40, bg: GREEN },
      );
      ws.height(8, 14);
      section(ws, 9, 2, 7, '  DESGLOSSAMENT PER PLANTA');
      ws.height(10, 32);
      ws.merge(10, 2, 10, 3);
      ws.styleRange(10, 2, 10, 3, { fill: NAVY_LIGHT, bdr: border() });
      th(ws, 10, 2, 'PLANTA');
      th(ws, 10, 4, 'RESIDENTS');
      th(ws, 10, 5, 'EXTRES DIARIS\n× ' + inf.dies_del_mes + ' dies (€)');
      th(ws, 10, 6, 'EXTRES SET.\n(€/mes)');
      th(ws, 10, 7, 'TOTAL MES (€)');
      var row = 11;
      plantes.forEach(function (p, i) {
        var bg = i % 2 === 0 ? TEAL_LITE : WHITE;
        ws.height(row, 18);
        ws.merge(row, 2, row, 3);
        ws.styleRange(row, 2, row, 3, { fill: bg, bdr: border() });
        td(ws, row, 2, p[0], { bg: bg, bold: true, color: TEAL, h: 'left' });
        td(ws, row, 4, p[1], { bg: bg });
        td(ws, row, 5, p[2], { bg: bg, fmt: FMT_EUR });
        td(ws, row, 6, p[3], { bg: bg, fmt: FMT_EUR });
        td(ws, row, 7, p[4], { bg: bg, bold: true, color: GREEN, fmt: FMT_EUR });
        row++;
      });
      ws.height(row, 22);
      ws.merge(row, 2, row, 3);
      ws.styleRange(row, 2, row, 3, { fill: GREEN, bdr: border() });
      ws.write(row, 2, 'TOTAL', {
        fill: GREEN,
        fnt: font({ bold: true, size: 11, color: WHITE }),
        aln: align({ h: 'left' }),
        bdr: border(),
      });
      [
        [4, inf.total_residents, null],
        [5, totalDiari, FMT_EUR],
        [6, totalSet, FMT_EUR],
        [7, totalMes, FMT_EUR],
      ].forEach(function (x) {
        ws.write(row, x[0], x[1], {
          fill: GREEN,
          fnt: font({ bold: true, size: 11, color: WHITE }),
          aln: align({ h: 'center' }),
          bdr: border(),
          fmt: x[2] || undefined,
        });
      });
      row += 2;
      section(ws, row, 2, 7, '  METODOLOGIA DE CÀLCUL', GREY_DARK);
      row++;
      [
        [
          'Extres diaris (€/mes)',
          'Cost diari acumulat × ' + inf.dies_del_mes + ' dies del mes (' + periode + ')',
        ],
        [
          'Extres setmanals (€/mes)',
          'Cost setmanal acumulat × ' +
            pyFloat(inf.setmanes_del_mes) +
            ' setmanes (' +
            inf.dies_del_mes +
            ' ÷ 7)',
        ],
        ['Total mensual', 'Suma dels extres diaris mensuals + extres setmanals mensuals per planta'],
        ['Arrodoniment', 'Tots els imports arrodonits a 2 decimals'],
      ].forEach(function (n) {
        note(ws, row, 2, n[0], 3, 7, n[1]);
        row++;
      });

      // 2 · Justificació per resident
      var wj = new Hoja('Justificació per Resident');
      wj.widths([2, 22, 10, 14, 38, 28, 14, 15, 16, 2]);
      banner(wj, 1, 2, 9, 'JUSTIFICACIÓ DETALLADA PER RESIDENT  ·  ' + periode, { size: 14, height: 40 });
      wj.height(2, 8);
      wj.height(3, 34);
      [
        [2, 'RESIDENT / PLANTA'],
        [3, 'DIETA'],
        [4, 'ESMORZAR (TEXT ORIGINAL)'],
        [5, 'MENÚ BASE (INCLÒS)'],
        [6, 'EXTRES FACTURABLES (Detall + Preu/u)'],
        [7, 'Qt.\nExtres'],
        [8, 'EXTRES SET.\n(Detall)'],
        [9, 'TOTAL\nMES (€)'],
      ].forEach(function (h) {
        th(wj, 3, h[0], h[1], TEAL);
      });
      var fact = inf.residents.filter(function (r) {
          return r.cost_mensual_total > 0;
        }),
        rr = 4,
        clean = window.ESM.netejarTokensInterns;
      fact.forEach(function (res, i) {
        var bg = i % 2 === 0 ? ROW_ALT : WHITE,
          nucleo = res.nucleo_gratis.map(clean).join('\n') || 'No determinat';
        var detall =
          res.llista_extres_diaris
            .map(function (e) {
              return e.filla
                ? clean(e.nom) + ' (no es cobra · FILLA)'
                : clean(e.nom) + ' (' + C.fijo(e.preu, 2) + '€)' + (e.reconegut ? '' : ' ⚠');
            })
            .join('\n') || 'Cap';
        wj.height(rr, Math.max(36, detall.split('\n').length * 14));
        wj.write(rr, 2, res.nom + '\n' + res.planta, {
          fill: bg,
          fnt: font({ bold: true, size: 9, color: TEAL }),
          aln: align({ h: 'left', wrap: true }),
          bdr: border(),
        });
        td(wj, rr, 3, res.dieta, { bg: bg, wrap: true });
        td(wj, rr, 4, res.text_esmorzar, { bg: bg, h: 'left', wrap: true, color: '555555' });
        td(wj, rr, 5, nucleo, { bg: bg, h: 'left', wrap: true, color: GREEN });
        td(wj, rr, 6, detall, {
          bg: bg,
          h: 'left',
          wrap: true,
          color: res.llista_extres_diaris.some(function (e) {
            return !e.reconegut;
          })
            ? 'B8600B'
            : '222222',
        });
        td(wj, rr, 7, res.total_extres_diaris, { bg: bg, bold: true });
        td(wj, rr, 8, res.llista_extres_setmanals.join('\n') || '—', {
          bg: bg,
          h: 'left',
          wrap: true,
          color: GREEN,
        });
        td(wj, rr, 9, r2(res.cost_mensual_total), { bg: bg, bold: true, color: GREEN, fmt: FMT_EUR });
        rr++;
      });
      var totalMes2 = r2(
        Object.keys(inf.plantes).reduce(function (s, k) {
          return s + inf.plantes[k].cost_diari + inf.plantes[k].cost_setmanal;
        }, 0),
      );
      wj.height(rr, 22);
      wj.merge(rr, 2, rr, 7);
      wj.styleRange(rr, 2, rr, 8, { fill: GREEN, bdr: border() });
      wj.write(
        rr,
        2,
        'TOTAL FACTURABLE ' +
          periode.toUpperCase() +
          ' — ' +
          fact.length +
          ' RESIDENTS AMB EXTRES FACTURABLES',
        {
          fill: GREEN,
          fnt: font({ bold: true, size: 10, color: WHITE }),
          aln: align({ h: 'left' }),
          bdr: border(),
        },
      );
      wj.write(rr, 9, totalMes2, {
        fill: GREEN,
        fnt: font({ bold: true, size: 12, color: WHITE }),
        aln: align({ h: 'center' }),
        bdr: border(),
        fmt: FMT_EUR,
      });
      rr += 2;
      section(wj, rr, 2, 9, '  FÓRMULES APLICADES', GREY_DARK);
      rr++;
      [
        ['Cost mensual diari (€)', '= Σ (preu extra unitari) × ' + inf.dies_del_mes + ' dies del mes'],
        [
          'Cost mensual setmanal (€)',
          '= Σ (unitats × preu unitari) × ' +
            pyFloat(inf.setmanes_del_mes) +
            ' setmanes (' +
            inf.dies_del_mes +
            ' ÷ 7)',
        ],
        ['Total resident (€)', '= Cost mensual diari + Cost mensual setmanal'],
        [
          'Menú base (inclòs al servei)',
          '1 beguda calenta/llet + pa o torrada + 1 acompanyament per resident i dia',
        ],
        ['Extres ⚠ (ambre)', "Producte no trobat al tarifari oficial → s'aplica preu genèric configurable"],
      ]
        .concat(
          inf.residents.some(function (r) {
            return r.llista_extres_diaris.some(function (e) {
              return e.filla;
            });
          })
            ? [['Extres FILLA', 'Els productes marcats FILLA es mostren però no es cobren']]
            : [],
        )
        .forEach(function (n) {
          note(wj, rr, 2, n[0], 3, 9, n[1]);
          rr++;
        });
      wj.congelar = 'A4';

      // 3 · Tarifari
      var wt = new Hoja('Tarifari de Preus');
      wt.widths([2, 28, 18, 2]);
      banner(wt, 1, 2, 3, 'TARIFARI OFICIAL DE PRODUCTES  ·  CENTRE DEMO', { size: 13, height: 38 });
      wt.height(2, 8);
      wt.height(3, 24);
      th(wt, 3, 2, 'PRODUCTE', TEAL);
      th(wt, 3, 3, 'PREU (€/unitat)', TEAL);
      var tr = 4;
      Object.keys(preus).forEach(function (prod, i) {
        var bg = i % 2 === 0 ? ROW_ALT : WHITE;
        wt.height(tr, 17);
        td(wt, tr, 2, prod, { bg: bg, h: 'left', bold: true });
        td(wt, tr, 3, preus[prod], { bg: bg, fmt: FMT_EUR });
        tr++;
      });
      wt.height(tr, 10);
      tr++;
      wt.height(tr, 18);
      td(wt, tr, 2, '⚠ Extres NO llistats (preu genèric)', {
        bg: AMBER,
        bold: true,
        color: AMBER_DARK,
        h: 'left',
      });
      td(wt, tr, 3, inf.preu_extra_defecte, { bg: AMBER, bold: true, color: AMBER_DARK, fmt: FMT_EUR });
      return { hojas: [ws.spec(), wj.spec(), wt.spec()] };
    };
    EXP.nombreEsmorzars = function (inf, hoy) {
      return 'Demo_Facturacio_' + C.NOMS_MESOS[inf.mes] + inf.any + '_' + C.isoDia(hoy) + '.xlsx';
    };
  })();

  /* =============== Comparativa con gráficos nativos =============== */
  (function () {
    var NAVY = '1B2A4A',
      TEAL = '0D6E6E',
      GREEN = '1A7A4A',
      WHITE = 'FFFFFF',
      ROW_ALT = 'F0FAF0';
    function banner(ws, row, c1, c2, text, o) {
      o = o || {};
      ws.merge(row, c1, row, c2);
      ws.styleRange(row, c1, row, c2, { fill: NAVY, bdr: border() });
      ws.write(row, c1, text, {
        fill: NAVY,
        fnt: font({ bold: true, size: o.size || 15, color: WHITE }),
        aln: align({ h: 'center' }),
        bdr: border(),
      });
      ws.height(row, o.height || 40);
    }
    function th(ws, row, col, text) {
      ws.write(row, col, text, {
        fill: TEAL,
        fnt: font({ bold: true, size: 9, color: WHITE }),
        aln: align({ h: 'center', wrap: true }),
        bdr: border(),
      });
    }
    function td(ws, row, col, v, o) {
      o = o || {};
      ws.write(row, col, v, {
        fill: o.bg || WHITE,
        fnt: font({ bold: !!o.bold, size: 9, color: o.color || '000000' }),
        aln: align({ h: o.h || 'center' }),
        bdr: border(),
        fmt: o.fmt,
      });
    }
    EXP.comparativa = function (comp) {
      var hojas = [],
        ws = new Hoja('Evolució de vendes');
      ws.widths([2, 16, 15, 12, 13, 13, 12, 12, 12, 12]);
      banner(ws, 1, 2, 10, 'EVOLUCIÓ MENSUAL DE VENDES  ·  CENTRE DEMO', { size: 15 });
      ws.height(2, 8);
      [
        'Mes',
        'Ingressos (€)',
        'Variació',
        'Pax total',
        'Pax residència',
        'Pax col·legi',
        'Sencers',
        'Mitjos',
        'Entrepans',
      ].forEach(function (t, o) {
        th(ws, 3, 2 + o, t);
      });
      ws.height(3, 28);
      var fila = 4,
        anterior = null;
      comp.vendes.forEach(function (m, i) {
        var bg = i % 2 === 0 ? ROW_ALT : WHITE,
          v = anterior ? window.CMP.variacio(m.ingressos, anterior.ingressos) : null;
        td(ws, fila, 2, m.nom_llarg, { bg: bg, bold: true, color: TEAL, h: 'left' });
        td(ws, fila, 3, r2(m.ingressos), { bg: bg, fmt: FMT_EUR, bold: true, color: GREEN });
        td(ws, fila, 4, v !== null ? Number(C.fijo(v, 1)) : '—', { bg: bg, fmt: FMT_PCT });
        td(ws, fila, 5, m.pax_total, { bg: bg, fmt: FMT_NUM });
        td(ws, fila, 6, m.pax_residencia, { bg: bg, fmt: FMT_NUM });
        td(ws, fila, 7, m.pax_colegi, { bg: bg, fmt: FMT_NUM });
        td(ws, fila, 8, m.menus_sencers, { bg: bg, fmt: FMT_NUM });
        td(ws, fila, 9, m.mitjos_menus, { bg: bg, fmt: FMT_NUM });
        td(ws, fila, 10, m.entrepans, { bg: bg, fmt: FMT_NUM });
        anterior = m;
        fila++;
      });
      hojas.push(ws);
      if (comp.vendes.length) {
        var ultima = fila - 1;
        function sum(k) {
          return comp.vendes.reduce(function (s, m) {
            return s + m[k];
          }, 0);
        }
        td(ws, fila, 2, 'TOTAL', { bg: GREEN, bold: true, color: WHITE, h: 'left' });
        td(
          ws,
          fila,
          3,
          r2(
            comp.vendes.reduce(function (s, m) {
              return s + m.ingressos;
            }, 0),
          ),
          { bg: GREEN, fmt: FMT_EUR, bold: true, color: WHITE },
        );
        td(ws, fila, 4, '', { bg: GREEN });
        [
          sum('pax_total'),
          sum('pax_residencia'),
          sum('pax_colegi'),
          sum('menus_sencers'),
          sum('mitjos_menus'),
          sum('entrepans'),
        ].forEach(function (v, o) {
          td(ws, fila, 5 + o, v, { bg: GREEN, fmt: FMT_NUM, bold: true, color: WHITE });
        });
        ws.graficos.push({
          tipo: 'linea',
          titulo: 'Ingressos nets per mes (€)',
          ancla: 'B' + (fila + 3),
          ancho: 20,
          alto: 8,
          series: [{ titulo: 'C3', cat: 'B4:B' + ultima, val: 'C4:C' + ultima }],
        });
        ws.graficos.push({
          tipo: 'columnas',
          titulo: 'Comensals per origen',
          ancla: 'B' + (fila + 21),
          ancho: 20,
          alto: 8,
          series: [
            { titulo: 'F3', cat: 'B4:B' + ultima, val: 'F4:F' + ultima },
            { titulo: 'G3', cat: 'B4:B' + ultima, val: 'G4:G' + ultima },
          ],
        });
      }
      if (comp.esmorzars.length) {
        var we = new Hoja("Evolució d'esmorzars");
        we.widths([2, 16, 16, 12, 12]);
        banner(we, 1, 2, 5, "EVOLUCIÓ DE LA FACTURACIÓ D'ESMORZARS", { size: 14 });
        we.height(2, 8);
        ['Mes', 'Facturat (€)', 'Variació', 'Residents'].forEach(function (t, o) {
          th(we, 3, 2 + o, t);
        });
        we.height(3, 28);
        var f2 = 4,
          ant = null;
        comp.esmorzars.forEach(function (m, i) {
          var bg = i % 2 === 0 ? ROW_ALT : WHITE,
            v = ant ? window.CMP.variacio(m.total_facturat, ant.total_facturat) : null;
          td(we, f2, 2, m.nom_llarg, { bg: bg, bold: true, color: TEAL, h: 'left' });
          td(we, f2, 3, r2(m.total_facturat), { bg: bg, fmt: FMT_EUR, bold: true, color: GREEN });
          td(we, f2, 4, v !== null ? Number(C.fijo(v, 1)) : '—', { bg: bg, fmt: FMT_PCT });
          td(we, f2, 5, m.residents, { bg: bg, fmt: FMT_NUM });
          ant = m;
          f2++;
        });
        var ult2 = f2 - 1;
        td(we, f2, 2, 'TOTAL', { bg: GREEN, bold: true, color: WHITE, h: 'left' });
        td(
          we,
          f2,
          3,
          r2(
            comp.esmorzars.reduce(function (s, m) {
              return s + m.total_facturat;
            }, 0),
          ),
          { bg: GREEN, fmt: FMT_EUR, bold: true, color: WHITE },
        );
        td(we, f2, 4, '', { bg: GREEN });
        td(we, f2, 5, '', { bg: GREEN });
        we.graficos.push({
          tipo: 'columnas',
          titulo: "Facturació d'extres per mes (€)",
          ancla: 'B' + (f2 + 3),
          ancho: 18,
          alto: 8,
          series: [{ titulo: 'C3', cat: 'B4:B' + ult2, val: 'C4:C' + ult2 }],
        });
        hojas.push(we);
      }
      return {
        hojas: hojas.map(function (h) {
          return h.spec();
        }),
      };
    };
    EXP.nombreComparativa = function (hoy) {
      return 'MotorRR_Comparativa_' + C.isoDia(hoy) + '.xlsx';
    };
  })();

  window.EXP = EXP;
})();
