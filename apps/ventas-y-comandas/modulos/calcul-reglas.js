/* =====================================================================
   REGLAS · Càlcul de menús: full anual de contabilidad (R-60 … R-66; R-73 lee el full del año de contrato)
   Lógica pura. El Excel calcula, a partir de cuatro cifras por mes (Sencers/Mitjos × Cole/Residència,
   las celdas azules, que son las ÚNICAS que se escriben), la «Bonificació al client» y los «Menús professors».
   La escritura sobre el libro real está en xlsx-parche.js (cambia solo esas celdas del XML y deja fórmulas y formato intactos).
   ===================================================================== */
(function () {
  'use strict';

  var CAL = {},
    C = window.COMUN,
    X = window.XIO;
  // Columna del nombre del mes: la A (1). Solo la usa CAL.lee, del módulo antiguo (R-60), que hoy no llama nadie.
  // Las cifras de esa plantilla anterior iban en B…E (2 a 5) y están fijas en CAL.lee; la app actual lee con CAL.leeContracte (R-73) y las
  // 4 cifras (celdas azules) están en C–F, localizadas por la cabecera del full, no por letra fija.
  CAL.COL_MES = 1;
  // R-60 · cada parámetro se identifica por la etiqueta de su fila. La fila de la equivalencia («1 Mitjà Menú = X Sencer») contiene
  // a la vez «mitjà menú» y «sencer»: por eso las dos tarifas exigen también «bonif».
  var ETIQUETAS = [
    ['equivalencia', ['equivalència']],
    ['bonif_sencer', ['bonif', 'sencer']],
    ['bonif_mitja', ['bonif', 'mitjà']],
  ];

  function pyRound(v) {
    // Redondeo «al par»: la mitad va al par
    var r = Math.round(v);
    return Math.abs(v % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
  }
  function entero(v) {
    if (v === null || v === undefined || v === '') return null;
    if (X.isNumber(v)) return pyRound(v);
    var s = String(v).replace(/,/g, '.').trim();
    return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) ? pyRound(Number(s)) : null;
  }

  CAL.mesTieneDatos = function (m) {
    return [m.sencers_cole, m.mitjos_cole, m.sencers_resi, m.mitjos_resi].some(function (v) {
      return v !== null;
    });
  };
  CAL.totalSencers = function (m) {
    return m.sencers_cole === null && m.sencers_resi === null
      ? null
      : (m.sencers_cole || 0) + (m.sencers_resi || 0);
  };
  CAL.totalMitjos = function (m) {
    return m.mitjos_cole === null && m.mitjos_resi === null
      ? null
      : (m.mitjos_cole || 0) + (m.mitjos_resi || 0);
  };
  // R-61 · Bonificació al client = total sencers × tarifa sencer + total mitjos × tarifa mitjà
  CAL.bonifTotal = function (m, tS, tM) {
    var s = CAL.totalSencers(m),
      mi = CAL.totalMitjos(m);
    if (s === null && mi === null) return null;
    return (s === null ? 0 : s * tS) + (mi === null ? 0 : mi * tM);
  };
  // R-62 · Menús professors = sencers Cole + mitjos Cole × equivalència (solo Cole)
  CAL.menusProfessors = function (m, eq) {
    if (m.sencers_cole === null && m.mitjos_cole === null) return null;
    return (m.sencers_cole || 0) + (m.mitjos_cole || 0) * eq;
  };
  CAL.valorsEntrada = function (m) {
    return [m.sencers_cole, m.mitjos_cole, m.sencers_resi, m.mitjos_resi];
  };

  /* anyDelFull, mesosAmbDades, totalBonif, totalProfessors, mes, proponCanvis, datosDelMotor, valorsEntrada y lee son del módulo antiguo «Càlcul de menús»
     (R-60, R-63, R-64; las sustituyen R-70…R-75, ver docs/REGLAS_NEGOCIO.md). La app ya no las llama: se conservan porque las usan sus pruebas
     (C27, C28, C29). */
  CAL.anyDelFull = function (full) {
    // año del título, del nombre de la hoja o del archivo
    var origenes = [full.titol, full.nom_full, full.nom_fitxer];
    for (var i = 0; i < origenes.length; i++) {
      var d = '';
      for (var k = 0; k < origenes[i].length; k++) {
        var c = origenes[i].charAt(k);
        d = /\d/.test(c) ? d + c : '';
        if (d.length === 4 && d.indexOf('20') === 0) return parseInt(d, 10);
      }
    }
    return null;
  };
  CAL.mesosAmbDades = function (full) {
    return full.mesos.filter(CAL.mesTieneDatos);
  };
  CAL.totalBonif = function (full) {
    return full.mesos.reduce(function (s, m) {
      return s + (CAL.bonifTotal(m, full.bonif_sencer, full.bonif_mitja) || 0);
    }, 0);
  };
  CAL.totalProfessors = function (full) {
    return full.mesos.reduce(function (s, m) {
      return s + (CAL.menusProfessors(m, full.equivalencia) || 0);
    }, 0);
  };
  CAL.mes = function (full, numero) {
    return (
      full.mesos.filter(function (m) {
        return m.mes === numero;
      })[0] || null
    );
  };

  /* Lee la primera hoja de un libro de SheetJS (sin modificarlo). nombre = nombre del archivo. */
  CAL.lee = function (XLSX, libro, nombre) {
    var nomFull = libro.SheetNames[0],
      ws = libro.Sheets[nomFull],
      filas = X.filasDeHoja(XLSX, ws);
    function celda(f, c) {
      var r = filas[f - 1];
      return r ? (r[c - 1] === undefined ? null : r[c - 1]) : null;
    }
    var params = { bonif_sencer: 1, bonif_mitja: 1, equivalencia: 0.5 },
      titol = X.text(celda(1, 1));
    for (var fila = 1; fila <= Math.min(13, filas.length); fila++) {
      var etq = X.text(celda(fila, CAL.COL_MES)).toLowerCase();
      if (!etq) continue;
      for (var k = 0; k < ETIQUETAS.length; k++) {
        if (
          !ETIQUETAS[k][1].every(function (m) {
            return etq.indexOf(m) > -1;
          })
        )
          continue;
        for (var col = 2; col <= 7; col++) {
          var v = celda(fila, col);
          if (X.isNumber(v)) {
            params[ETIQUETAS[k][0]] = v;
            break;
          }
        }
        break; // una fila describe un solo parámetro
      }
    }
    var nombres = {},
      mesos = [],
      filaTotals = null;
    C.NOMS_MESOS.forEach(function (n, i) {
      nombres[n.toLowerCase()] = i + 1;
    });
    for (var f = 1; f <= filas.length; f++) {
      var e = X.text(celda(f, CAL.COL_MES)).trim().toLowerCase();
      if (Object.prototype.hasOwnProperty.call(nombres, e)) {
        mesos.push({
          nom: C.NOMS_MESOS[nombres[e] - 1],
          mes: nombres[e],
          fila: f,
          sencers_cole: entero(celda(f, 2)),
          mitjos_cole: entero(celda(f, 3)),
          sencers_resi: entero(celda(f, 4)),
          mitjos_resi: entero(celda(f, 5)),
        });
      } else if (e.indexOf('total') === 0) filaTotals = f;
    }
    if (!mesos.length)
      throw X.ExcelError(
        "El full no té l'estructura esperada: no s'hi ha trobat cap fila de mes (Gener, Febrer…) a la primera columna.\n\nFitxer: " +
          nombre,
      );
    mesos.sort(function (a, b) {
      return a.mes - b.mes;
    });
    return {
      nom_fitxer: nombre,
      nom_full: nomFull,
      titol: titol,
      bonif_sencer: params.bonif_sencer,
      bonif_mitja: params.bonif_mitja,
      equivalencia: params.equivalencia,
      mesos: mesos,
      fila_totals: filaTotals,
    };
  };

  // R-63 · Cambios propuestos: compara el full con las cifras del Motor RR. dadesPerMes = {mes: [sCole, mCole, sResi, mResi]}
  CAL.proponCanvis = function (full, dadesPerMes) {
    var canvis = [];
    Object.keys(dadesPerMes)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      })
      .forEach(function (num) {
        var m = CAL.mes(full, num);
        if (!m) return;
        var abans = CAL.valorsEntrada(m),
          despres = dadesPerMes[num].map(function (v) {
            return Math.trunc(v);
          });
        var canvia = abans.some(function (v, i) {
          return (v || 0) !== despres[i];
        });
        if (canvia)
          canvis.push({
            mes: num,
            nom: m.nom,
            abans: abans,
            despres: despres,
            es_nou: abans.every(function (v) {
              return v === null;
            }),
          });
      });
    return canvis;
  };

  // R-64 · Cifras de menús por mes que salen del historial de ventas del año del full, solo las que traen el desglose por origen
  CAL.datosDelMotor = function (comparativa, anyFull) {
    var dades = {};
    comparativa.vendes.forEach(function (m) {
      if (anyFull && m.any !== anyFull) return;
      var v = [m.sencers_cole, m.mitjos_cole, m.sencers_resi, m.mitjos_resi];
      if (
        v.some(function (x) {
          return x;
        })
      )
        dades[m.mes] = v;
    });
    return dades;
  };

  /* R-73 · Lee el full «Calcul» del año de contrato (el que ya tienes): meses en la columna «Mes», las 4 cifras de entrada en las columnas
     «Sencers/Mitjos Cole/Resi» (celdas azules) y los parámetros por su etiqueta. No modifica el libro. */
  function norm(t) {
    return String(t === null || t === undefined ? '' : t)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
  var MESOS = {
    gener: 1,
    febrer: 2,
    marc: 3,
    abril: 4,
    maig: 5,
    juny: 6,
    juliol: 7,
    agost: 8,
    setembre: 9,
    set: 9,
    octubre: 10,
    novembre: 11,
    desembre: 12,
  };
  CAL.leeContracte = function (XLSX, libro, nombre) {
    var nomFull = libro.SheetNames[0],
      filas = X.filasDeHoja(XLSX, libro.Sheets[nomFull]);
    function cel(f, c) {
      var r = filas[f - 1];
      return r && r[c - 1] !== undefined ? r[c - 1] : null;
    }
    var hf = 0,
      colMes = 0,
      f,
      c,
      fuera = 0;
    // M.4 · una cifra de menús de más de LIM.MAX_CIFRA_MES (o un 1e308) no es una cifra: se deja vacía y se avisa
    function cifra(v) {
      var r = entero(v);
      if (r !== null && !(Math.abs(r) <= LIM.MAX_CIFRA_MES)) {
        fuera++;
        return null;
      }
      return r;
    }
    for (f = 1; f <= Math.min(filas.length, 30) && !hf; f++)
      for (c = 1; c <= filas[f - 1].length; c++)
        if (norm(cel(f, c)) === 'mes') {
          hf = f;
          colMes = c;
          break;
        }
    var NOMS = { 'sencers cole': 'sc', 'mitjos cole': 'mc', 'sencers resi': 'sr', 'mitjos resi': 'mr' },
      cols = {};
    if (hf)
      for (c = 1; c <= filas[hf - 1].length; c++) {
        var k = NOMS[norm(cel(hf, c))];
        if (k) cols[k] = c;
      }
    if (!hf || !cols.sc || !cols.mc || !cols.sr || !cols.mr) {
      throw X.ExcelError(
        "Aquest fitxer no sembla el full Calcul de menús.\n\nS'hi espera una fila de capçalera amb «Mes», «Sencers Cole», «Mitjos Cole», «Sencers Resi» i «Mitjos Resi».\n\nFitxer: " +
          nombre,
      );
    }
    var params = { bonif_sencer: 1, bonif_mitja: 1, equivalencia: 0.5 },
      porDefecto = { bonif_sencer: true, bonif_mitja: true, equivalencia: true },
      titol = '';
    for (f = 1; f < hf; f++)
      for (c = 1; c <= filas[f - 1].length; c++) {
        var n = norm(cel(f, c));
        if (!n) continue;
        if (!titol && n.indexOf('any contracte') > -1) titol = X.text(cel(f, c)).trim();
        var clave =
          n.indexOf('equival') > -1
            ? 'equivalencia'
            : n.indexOf('bonif') > -1 && n.indexOf('mitja') > -1
              ? 'bonif_mitja'
              : n.indexOf('bonif') > -1 && n.indexOf('sencer') > -1
                ? 'bonif_sencer'
                : null;
        if (!clave) continue;
        for (var d = c + 1; d <= Math.min(c + 8, filas[f - 1].length); d++) {
          var pv = cel(f, d);
          if (!X.isNumber(pv)) continue;
          if (LIM.enRango(pv, LIM.MAX_PARAM_CALCUL)) {
            params[clave] = pv;
            porDefecto[clave] = false;
          } else fuera++; // fuera de 0..100: se usa el de siempre (y el aviso «paràmetres per defecte» sale solo)
          break;
        }
      }
    var files = {},
      anys = {},
      fila_totals = null;
    for (f = hf + 1; f <= filas.length; f++) {
      var etq = X.text(cel(f, colMes)).trim(),
        ne = norm(etq);
      if (!ne) continue;
      if (ne.indexOf('total') === 0) {
        fila_totals = f;
        break;
      }
      var m = MESOS[ne.split(' ')[0].replace(/\.$/, '')];
      if (!m) continue;
      var yr = /\b(20\d\d)\b/.exec(ne),
        any = null,
        clau;
      clau = String(m);
      if (yr) any = Number(yr[1]);
      if (files[clau]) continue; // la primera fila con ese mes manda
      files[clau] = {
        fila: f,
        etiqueta: etq,
        valors: [
          cifra(cel(f, cols.sc)),
          cifra(cel(f, cols.mc)),
          cifra(cel(f, cols.sr)),
          cifra(cel(f, cols.mr)),
        ],
      };
      if (any) anys[any] = (anys[any] || 0) + 1;
    }
    if (!Object.keys(files).length)
      throw X.ExcelError(
        'El full no té cap fila de mes (Octubre, Novembre…) sota la capçalera «Mes».\n\nFitxer: ' + nombre,
      );
    var anyC = Object.keys(anys).sort(function (p, q) {
        return anys[q] - anys[p];
      })[0],
      t = /(20\d\d)/.exec(titol);
    return {
      nom_fitxer: nombre,
      nom_full: nomFull,
      titol: titol,
      any: anyC ? Number(anyC) : t ? Number(t[1]) : null,
      params: params,
      params_per_defecte: porDefecto,
      cols: cols,
      files: files,
      fila_totals: fila_totals,
      lectura: LIM.sumaLectura(filas.lectura, { cantidades: fuera }),
    };
  };

  window.CAL = CAL;
})();
