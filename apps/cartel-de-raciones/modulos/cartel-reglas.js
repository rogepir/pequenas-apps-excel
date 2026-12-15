/* =====================================================================
   REGLAS · Geometría y texto del cartel (R-05, R-06, R-07, R-08)
   Lógica pura. Portada de plantilla.py y pdf_gen.py (Python original).
   Coordenadas en puntos PDF con el eje Y hacia ARRIBA, como el original;
   el dibujo SVG (cartel-dibujo.js) las pasa a eje Y hacia abajo.
   Anchos de letra: datos/poppins-metricas.js (los mismos que usaba reportlab).
   ===================================================================== */
(function () {
  'use strict';

  var CARTEL = {};

  CARTEL.AMPLADA = 842.25;
  CARTEL.ALCADA = 595.5;

  var COL_ESQ_X0 = 45.09,
    COL_ESQ_X1 = 391.32; // columna "1r plat"
  var COL_DRE_X0 = 448.04,
    COL_DRE_X1 = 793.38; // columna "2n plat"
  var BANDA_DALT = 103.84,
    BANDA_ALT = 292.07,
    BANDA_CENTRE = BANDA_DALT + BANDA_ALT / 2;
  var SEPARACIO = 17.02,
    ALCADA_MAX_CAIXA = 123.4,
    RADI_CANTONADA = 11.26,
    GRUIX_VORA = 6.0023;

  var MARGE_H = 20.0,
    MARGE_V = 13.0,
    COS_NOM_MAX = 42.0,
    COS_NOM_MIN = 8.0,
    INTERLINIAT = 1.18,
    MAX_LINIES_NOM = 2;
  var FONT_NOM = 'Poppins-SemiBold',
    FONT_RACIO = 'Poppins-Bold';
  var PROPORCIO_RACIO = 0.28,
    COS_RACIO_MAX = 36.0,
    SEPARACIO_NOM_RACIO = 0.12;
  var ALT_MAJUSCULES = 0.72,
    DESCENDENT = 0.25; // métricas de Poppins en fracciones del cuerpo

  var COLORS = { blanc: '#FFFFFF', negre: '#000000', gris: '#4A4B4D', accent: '#1F6F6A' };

  // Textos fijos (posiciones calcadas del PDF original)
  var PEU_COS = 33.0124;
  var DATA_COS = 15.0,
    DATA_BASE = 84.0;
  var TITOL_COS = 44.0,
    TITOL_BASE = 520.0,
    TITOL = 'Avui al menjador'; // banda superior (eje Y hacia arriba)
  var MESOS = [
    'gener',
    'febrer',
    'març',
    'abril',
    'maig',
    'juny',
    'juliol',
    'agost',
    'setembre',
    'octubre',
    'novembre',
    'desembre',
  ];

  CARTEL.COLORS = COLORS;
  CARTEL.GRUIX_VORA = GRUIX_VORA;
  CARTEL.RADI_CANTONADA = RADI_CANTONADA;

  /* Ancho de un texto en puntos: suma de anchos de avance, sin kerning (igual que reportlab) */
  CARTEL.ample = function (txt, font, cos) {
    var m = window.POPPINS_METRICAS[font],
      suma = 0;
    Array.from(String(txt)).forEach(function (ch) {
      var a = m.ancho[String(ch.codePointAt(0))];
      suma += a === undefined ? m.porDefecto : a;
    });
    return (suma * cos) / m.upm;
  };

  /* R-06 · Alto de caja para n filas */
  CARTEL.alcadaCaixa = function (nFiles) {
    nFiles = Math.max(1, nFiles);
    return Math.min((BANDA_ALT - SEPARACIO * (nFiles - 1)) / nFiles, ALCADA_MAX_CAIXA);
  };

  function rectanglesColumna(x0, x1, nFiles, alcada) {
    var total = alcada * nFiles + SEPARACIO * (nFiles - 1),
      dalt = BANDA_CENTRE + total / 2,
      out = [];
    for (var i = 0; i < nFiles; i++) out.push([x0, dalt - alcada * (i + 1) - SEPARACIO * i, x1 - x0, alcada]);
    return out;
  }

  // Las dos columnas comparten el alto de la más llena
  CARTEL.rectanglesCaixes = function (nPrimers, nSegons) {
    var alcada = CARTEL.alcadaCaixa(Math.max(nPrimers, nSegons));
    return [
      rectanglesColumna(COL_ESQ_X0, COL_ESQ_X1, nPrimers, alcada),
      rectanglesColumna(COL_DRE_X0, COL_DRE_X1, nSegons, alcada),
    ];
  };

  CARTEL.cosRacioPer = function (rect) {
    return Math.min(COS_RACIO_MAX, rect[3] * PROPORCIO_RACIO);
  };

  /* Divide en líneas que caben en ampleMax. null si no cabe con el máximo de líneas permitido. */
  CARTEL.reparteix = function (txt, font, cos, ampleMax, maxLinies) {
    var paraules = String(txt).split(/\s+/).filter(Boolean);
    if (!paraules.length) return [];
    var linies = [],
      actual = paraules[0];
    for (var i = 1; i < paraules.length; i++) {
      var prova = actual + ' ' + paraules[i];
      if (CARTEL.ample(prova, font, cos) <= ampleMax) actual = prova;
      else {
        linies.push(actual);
        actual = paraules[i];
      }
    }
    linies.push(actual);
    if (linies.length > maxLinies) return null;
    var maxim = Math.max.apply(
      null,
      linies.map(function (l) {
        return CARTEL.ample(l, font, cos);
      }),
    );
    return maxim > ampleMax ? null : linies;
  };

  function altRacio(cosNom, cosRacio) {
    return cosNom * DESCENDENT + cosRacio * (SEPARACIO_NOM_RACIO + ALT_MAJUSCULES);
  }
  function altNom(cos, linies) {
    return cos * ALT_MAJUSCULES + (linies.length - 1) * cos * INTERLINIAT;
  }

  /* R-07 · Mayor cuerpo con el que el nombre cabe en la caja una vez reservado el espacio de la ración */
  CARTEL.mesura = function (rect, nom, racio) {
    var ampleMax = rect[2] - 2 * MARGE_H,
      altMax = rect[3] - 2 * MARGE_V;
    var cosRacio = racio ? CARTEL.cosRacioPer(rect) : 0.0;
    var cos = Math.min(COS_NOM_MAX, rect[3] * 0.42);
    while (cos >= COS_NOM_MIN) {
      var linies = CARTEL.reparteix(nom, FONT_NOM, cos, ampleMax, MAX_LINIES_NOM);
      if (linies !== null) {
        var alt = altNom(cos, linies) + (racio ? altRacio(cos, cosRacio) : cos * DESCENDENT);
        if (alt <= altMax) return { cos: cos, linies: linies };
      }
      cos -= 0.5;
    }
    return { cos: COS_NOM_MIN, linies: [nom] };
  };

  // Mismo cuerpo para todos los nombres del cartel: el menor de los que caben
  CARTEL.cosComu = function (items) {
    if (!items.length) return COS_NOM_MAX;
    return Math.min.apply(
      null,
      items.map(function (it) {
        return CARTEL.mesura(it.rect, it.nom, it.racio).cos;
      }),
    );
  };

  // Textos de una caja: líneas del nombre y, debajo, la ración (devuelve elementos de texto)
  function textosPlat(rect, nom, racio, cos) {
    var x = rect[0],
      y = rect[1],
      amplada = rect[2],
      alcada = rect[3],
      ampleMax = amplada - 2 * MARGE_H;
    var linies = CARTEL.reparteix(nom, FONT_NOM, cos, ampleMax, MAX_LINIES_NOM);
    if (!linies || !linies.length) linies = [nom];
    var cosRacio = racio ? CARTEL.cosRacioPer(rect) : 0.0;
    while (racio && cosRacio > COS_NOM_MIN && CARTEL.ample(racio, FONT_RACIO, cosRacio) > ampleMax)
      cosRacio -= 0.5;
    var altTotal = altNom(cos, linies) + (racio ? altRacio(cos, cosRacio) : cos * DESCENDENT);
    var centreX = x + amplada / 2,
      base = y + alcada / 2 + altTotal / 2 - cos * ALT_MAJUSCULES,
      out = [];
    linies.forEach(function (l) {
      out.push({
        x: centreX - CARTEL.ample(l, FONT_NOM, cos) / 2,
        y: base,
        font: FONT_NOM,
        cos: cos,
        color: COLORS.gris,
        text: l,
        interlletra: 0,
      });
      base -= cos * INTERLINIAT;
    });
    if (racio) {
      base += cos * INTERLINIAT;
      base -= altRacio(cos, cosRacio);
      out.push({
        x: centreX - CARTEL.ample(racio, FONT_RACIO, cosRacio) / 2,
        y: base,
        font: FONT_RACIO,
        cos: cosRacio,
        color: COLORS.accent,
        text: racio,
        interlletra: 0,
      });
    }
    return out;
  }

  /* Aviso A6 · Nombres que no caben en su caja ni con el cuerpo mínimo (8 pt). El cartel se dibuja igual que el original
     (R-07: una línea a 8 pt), pero esos nombres se salen de la caja: solo avisa, no cambia ningún cálculo. */
  CARTEL.nomsQueSurten = function (primers, segons) {
    var plens = function (l) {
      return l.filter(function (p) {
        return String(p[0]).trim();
      });
    };
    primers = plens(primers);
    segons = plens(segons);
    var cx = CARTEL.rectanglesCaixes(primers.length, segons.length),
      out = [];
    [
      [primers, cx[0]],
      [segons, cx[1]],
    ].forEach(function (par) {
      par[0].forEach(function (p, i) {
        var m = CARTEL.mesura(par[1][i], p[0], p[1]),
          ampleMax = par[1][i][2] - 2 * MARGE_H;
        if (
          m.linies.some(function (l) {
            return CARTEL.ample(l, FONT_NOM, m.cos) > ampleMax;
          })
        )
          out.push(p[0]);
      });
    });
    return out;
  };

  /* R-08 · '2 de setembre de 2026'; "d'" si el mes empieza por vocal. iso = 'AAAA-MM-DD' */
  CARTEL.dataEnCatala = function (iso) {
    var p = iso.split('-'),
      mes = MESOS[+p[1] - 1];
    return +p[2] + ' ' + ('aeiou'.indexOf(mes[0]) > -1 ? "d'" : 'de ') + mes + ' de ' + +p[0];
  };

  /* R-05 · Modelo del cartel completo. primers/segons: [[nom, racio]]; las filas sin nombre no salen.
     Devuelve {caixes: [[x,y,w,h]], textos: [...], cos}. */
  CARTEL.disposicio = function (primers, segons, iso) {
    primers = primers.filter(function (p) {
      return String(p[0]).trim();
    });
    segons = segons.filter(function (p) {
      return String(p[0]).trim();
    });
    var textos = [
      {
        x: 40.668,
        y: 27.75,
        font: 'Poppins-Medium',
        cos: PEU_COS,
        color: COLORS.blanc,
        text: 'Gràcies per la teva col·laboració!',
        interlletra: 0.02 * PEU_COS,
      },
      {
        x: 361.307,
        y: 431.864,
        font: 'Poppins-Bold',
        cos: 26.0048,
        color: COLORS.negre,
        text: 'RACIONS',
        interlletra: 0,
      },
      {
        x: 168.611,
        y: 411.663,
        font: 'Poppins-SemiBold',
        cos: 26.0048,
        color: COLORS.gris,
        text: '1r plat',
        interlletra: 0,
      },
      {
        x: 585.069,
        y: 411.663,
        font: 'Poppins-SemiBold',
        cos: 26.0048,
        color: COLORS.gris,
        text: '2n plat',
        interlletra: 0,
      },
    ];
    textos.unshift({
      x: (CARTEL.AMPLADA - CARTEL.ample(TITOL, 'Poppins-Bold', TITOL_COS)) / 2,
      y: TITOL_BASE,
      font: 'Poppins-Bold',
      cos: TITOL_COS,
      color: COLORS.blanc,
      text: TITOL,
      interlletra: 0,
    });
    var cx = CARTEL.rectanglesCaixes(primers.length, segons.length),
      items = [],
      caixes = [];
    [
      [primers, cx[0]],
      [segons, cx[1]],
    ].forEach(function (par) {
      par[0].forEach(function (p, i) {
        if (par[1][i]) items.push({ rect: par[1][i], nom: p[0], racio: p[1] });
      });
    });
    var cos = CARTEL.cosComu(items);
    items.forEach(function (it) {
      caixes.push(it.rect);
      textosPlat(it.rect, it.nom, it.racio, cos).forEach(function (t) {
        textos.push(t);
      });
    });
    var data = CARTEL.dataEnCatala(iso);
    textos.push({
      x: COL_DRE_X1 - CARTEL.ample(data, 'Poppins-Medium', DATA_COS),
      y: DATA_BASE,
      font: 'Poppins-Medium',
      cos: DATA_COS,
      color: COLORS.gris,
      text: data,
      interlletra: 0,
    });
    return { caixes: caixes, textos: textos, cos: cos };
  };

  window.CARTEL = CARTEL;
})();
