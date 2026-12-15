/* =====================================================================
   EXCEL INTERNO · diseño de la hoja (uso interno): filas, textos, fuentes, colores, bordes, formatos de número, anchos y altos.
   EXC.hoja(escandall, resultado, logo) -> especificación para XLSXW.crear. logo = {png, ancho, alto} o null.
   ===================================================================== */
(function () {
  'use strict';

  var EXC = {};
  var ACENTO = '1F6F6A',
    ACENTO_OSCURO = '174F4B',
    ACENTO_TINT = 'E3EFEE',
    FILA_ALTERNA = 'F4F6F7',
    BORDE = 'CBD6D5',
    BLANCO = 'FFFFFF',
    TINTA = '22262B',
    GRIS = '5C646C',
    VERDE = '2F8A52',
    AMBAR = 'B87914';
  var FMT_EUR = '#,##0.00" €"',
    FMT_EUR_3 = '#,##0.000" €"',
    FMT_CANT = '#,##0.##',
    FMT_ENTERO = '0',
    FMT_HORAS = '0.0';
  var FUENTE = 'Segoe UI',
    MONO = 'Consolas';
  EXC.ANCHOS = [34, 11, 10, 9, 12, 12];

  function texto(s, b, c, i) {
    return { n: FUENTE, s: s || 10, b: !!b, i: !!i, c: c || TINTA };
  }
  function cifra(s, b, c, i) {
    return { n: MONO, s: s || 10, b: !!b, i: !!i, c: c || TINTA };
  }
  var LADO = ['thin', BORDE],
    MEDIO = ['medium', ACENTO_OSCURO];
  var BORDE_CELDA = { l: LADO, r: LADO, t: LADO, bt: LADO };
  function al(h) {
    return { h: h, v: 'center' };
  }
  function r4(x) {
    return Number(CALC.fijo(x, 4));
  } // round(x, 4) de Python

  EXC.nombreFichero = function (esc, ahora) {
    // "{cliente} - {evento} AAAAMMDD_HHMM.xlsx"
    var partes = [esc.cliente, esc.evento]
        .map(function (t) {
          return LIM.limpia(t || '');
        })
        .filter(Boolean),
      base =
        LIM.retalla(partes.length ? partes.join(' - ') : 'Escandall', LIM.MAX_NOMBRE_ARCHIVO).trim() ||
        'Escandall'; // el motor corta a 120 letras: la extensión no puede quedar fuera
    function z(n) {
      return (n < 10 ? '0' : '') + n;
    }
    var f =
      ahora.getFullYear() +
      z(ahora.getMonth() + 1) +
      z(ahora.getDate()) +
      '_' +
      z(ahora.getHours()) +
      z(ahora.getMinutes());
    return (base + ' ' + f + '.xlsx').replace(/\//g, '-');
  };

  EXC.hoja = function (esc, res, logo) {
    var celdas = [],
      alturas = {},
      fila = 0,
      indice = 0;
    function put(r, c, v, e) {
      celdas.push({ r: r, c: c, v: v, e: e });
    }

    // --- Cabecera (A1:F1) ---
    alturas[1] = 26;
    for (var c = 1; c <= 6; c++)
      put(
        1,
        c,
        c === 1 ? (logo ? '            Escandall (ús intern)' : 'Escandall (ús intern)') : null,
        c === 1
          ? { f: { n: FUENTE, s: 14, b: true, i: false, c: BLANCO }, rel: ACENTO, a: al('left') }
          : { rel: ACENTO },
      );

    // --- Bloque de datos (A3:B8) ---
    var datos = [
      ['Client', esc.cliente || '-', null],
      ['Esdeveniment', esc.evento || '-', null],
      ['Data', esc.fecha || '-', null],
      ['Comensals (PAX)', esc.pax || 0, FMT_ENTERO],
      ["Hores mà d'obra", esc.horas_mano_obra, FMT_HORAS],
      ["Tarifa mà d'obra (€/h)", r4(res.tarifa_mano_obra), FMT_EUR],
    ];
    fila = 3;
    datos.forEach(function (d) {
      put(fila, 1, d[0], { f: texto(10, true), rel: ACENTO_TINT, a: al('left') });
      put(fila, 2, d[1], d[2] ? { f: cifra(), z: d[2], a: al('left') } : { f: texto() });
      fila++;
    });

    // --- Cabecera de la tabla (fila 10) ---
    var cabTabla = ['Producte', 'Tipus', 'Quantitat', 'UM', 'Preu/u', 'Total'];
    cabTabla.forEach(function (t, i) {
      put(10, i + 1, t, {
        f: texto(10, true, BLANCO),
        rel: ACENTO,
        b: BORDE_CELDA,
        a: { h: 'center', v: 'center', w: true },
      });
    });
    alturas[10] = 20;
    fila = 11;

    function pintaFila(vals, colorTipo, cursiva) {
      // vals = 6 × [valor, formato, tipo]
      var alterna = indice % 2 === 1;
      vals.forEach(function (v, i) {
        var e = { b: BORDE_CELDA };
        if (alterna) e.rel = FILA_ALTERNA;
        if (v[1]) e.z = v[1];
        if (v[2] === 'cifra') {
          e.f = cifra(10, false, TINTA, cursiva);
          e.a = al('right');
        } else if (v[2] === 'tipus') {
          e.f = texto(10, true, colorTipo || GRIS, cursiva);
          e.a = al('center');
        } else if (v[2] === 'um') {
          e.f = texto(10, false, GRIS, cursiva);
          e.a = al('center');
        } else {
          e.f = texto(10, false, TINTA, cursiva);
          e.a = al('left');
        }
        put(fila, i + 1, v[0], e);
      });
      fila++;
      indice++;
    }
    function tituloSeccion(t, color) {
      for (var c2 = 1; c2 <= 6; c2++) {
        var e = { rel: ACENTO_TINT, b: { t: ['thin', color], bt: LADO } };
        if (c2 === 1) {
          e.f = { n: FUENTE, s: 10, b: true, i: false, c: color };
          e.a = al('left');
        }
        put(fila, c2, c2 === 1 ? t : null, e);
      }
      alturas[fila] = 18;
      fila++;
      indice = 0;
    }
    function subtotalSeccion(t, importe, color) {
      put(fila, 5, t, { f: texto(10, true, color), a: al('right'), b: { t: ['thin', color] } });
      put(fila, 6, CALC.eur(importe), {
        f: cifra(10, true, color),
        z: FMT_EUR,
        a: al('right'),
        b: { t: ['thin', color] },
      });
      fila++;
    }

    var comida = esc.lineas.filter(function (l) {
        return !l.es_material;
      }),
      material = esc.lineas.filter(function (l) {
        return l.es_material;
      });
    [
      ['MENJAR', comida, VERDE, res.subtotal_comida],
      ['MATERIAL', material, AMBAR, res.subtotal_material],
    ].forEach(function (g) {
      if (!g[1].length) return;
      tituloSeccion(g[0], g[2]);
      g[1].forEach(function (l) {
        pintaFila(
          [
            [l.descripcion, null, 'texto'],
            [l.es_material ? 'Material' : 'Menjar', null, 'tipus'],
            [l.cantidad, FMT_CANT, 'cifra'],
            [l.um || '', null, 'um'],
            [r4(l.precio_unitario), FMT_EUR_3, 'cifra'],
            [CALC.eur(CALC.totalLinea(l)), FMT_EUR, 'cifra'],
          ],
          g[2],
          false,
        );
      });
      subtotalSeccion('Subtotal ' + g[0].toLowerCase(), g[3], g[2]);
      fila++; // aire entre bloques
    });

    tituloSeccion("MÀ D'OBRA", GRIS);
    pintaFila(
      [
        ["Mà d'obra", null, 'texto'],
        ['—', null, 'tipus'],
        [res.horas_mano_obra, FMT_CANT, 'cifra'],
        ['hores', null, 'um'],
        [r4(res.tarifa_mano_obra), FMT_EUR_3, 'cifra'],
        [CALC.eur(res.importe_mano_obra), FMT_EUR, 'cifra'],
      ],
      GRIS,
      true,
    );

    // --- Bloque de totales (columnas E y F) ---
    fila++;
    var totales = [
      ['Subtotal menjar', res.subtotal_comida, 'normal'],
      ['Subtotal material', res.subtotal_material, 'normal'],
      ["Mà d'obra", res.importe_mano_obra, 'normal'],
      ['COST', res.coste, 'cost'],
      ['Benefici (' + CALC.fijo(res.beneficio * 100, 0) + '%)', res.beneficio_importe, 'normal'],
      ['TOTAL (sense IVA)', res.total, 'total'],
      ['Total / PAX', res.total_pax, 'pax'],
    ];
    totales.forEach(function (t) {
      var eE = { a: al('right') },
        eV = { z: FMT_EUR, a: al('right') };
      if (t[2] === 'total') {
        eE.rel = eV.rel = ACENTO;
        eE.b = eV.b = { t: MEDIO, bt: MEDIO };
        eE.f = { n: FUENTE, s: 12, b: true, i: false, c: BLANCO };
        eV.f = { n: MONO, s: 12, b: true, i: false, c: BLANCO };
        alturas[fila] = 22;
      } else if (t[2] === 'cost') {
        eE.rel = eV.rel = ACENTO_TINT;
        eE.b = eV.b = { t: MEDIO };
        eE.f = texto(10, true);
        eV.f = cifra(10, true);
      } else if (t[2] === 'pax') {
        eE.f = texto(10, false, GRIS, true);
        eV.f = cifra(10, false, GRIS, true);
      } else {
        eE.f = texto(10, true);
        eV.f = cifra(10, true);
      }
      put(fila, 5, t[0], eE);
      put(fila, 6, CALC.eur(t[1]), eV);
      fila++;
    });

    fila += 2;
    put(fila, 1, "Generat amb l'app d'escandalls · Motor RR", { f: texto(9, false, GRIS, true) });

    return {
      nombre: 'Escandall',
      cuadricula: false,
      anchos: EXC.ANCHOS,
      alturas: alturas,
      congelar: 'A11',
      combinar: ['A1:F1'],
      celdas: celdas,
      imagen: logo || null,
    };
  };

  window.EXC = EXC;
})();
