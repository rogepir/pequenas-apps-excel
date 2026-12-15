/* =====================================================================
   REGLAS · Números esmorzar: extras facturables por residente (R-30 … R-39)
   Lógica pura. Cada residente tiene derecho a una bebida y un sólido
   (o cereales con dos bebidas); lo que sobra de ese núcleo se cobra. El orden de las sustituciones importa:
   cualquier cambio altera importes que se facturan.
   ===================================================================== */
(function () {
  'use strict';

  var ESM = {},
    C = window.COMUN,
    X = window.XIO;
  // En JS el \b no entiende letras acentuadas (Ñ, É…): estos límites sí.
  var B = '(?<![\\p{L}\\p{N}_])',
    E = '(?![\\p{L}\\p{N}_])';
  function rx(p, f) {
    return new RegExp(p, 'u' + (f || ''));
  }

  ESM.EXTRES_SETMANALS = ['XOCOLATINA', 'BOLLITO', 'XOCOLATA', 'PASTA'];
  ESM.PREU_EXTRA_SETMANAL_DEFECTE = 1;
  ESM.PREU_XOCOLATA = 1;

  /* ---------- R-30 · Precio de un extra: gana siempre el nombre MÁS LARGO que encaje ----------
     (si se recorriera el tarifario en orden, «FORMATGET» nunca cobraría su precio porque «FORMATGE» iría antes) */
  ESM.buscaPreu = function (nomItem, preuDefecte, preus) {
    var nom = nomItem.toUpperCase(),
      millor = null;
    Object.keys(preus).forEach(function (clau) {
      if (nom.indexOf(clau) > -1 && (millor === null || clau.length > millor.length)) millor = clau;
    });
    return millor === null ? [preuDefecte, false, null] : [preus[millor], true, millor];
  };
  // Tarifario vigente: nombre en mayúsculas sin espacios sobrantes y precio como número; lo ilegible se ignora
  ESM.preusNets = function (dict) {
    var out = {};
    Object.keys(dict || {}).forEach(function (n) {
      var p = Number(dict[n]);
      if (dict[n] !== null && dict[n] !== '' && LIM.enRango(p, LIM.MAX_PREU))
        out[String(n).toUpperCase().trim()] = p;
    }); // M.4: un precio negativo o de más de 1.000 € no es un precio
    return out;
  };

  /* ---------- R-31 · Normalización del texto de esmorzar ---------- */
  var SUB_LLET = [
    [rx('(?:C/\\s*)?LLET\\s+(?:DE\\s+)?SOJA', 'g'), '##LLETSOJA##'],
    [rx('(?:C/\\s*)?LLET\\s+S/(?:LACTOSA|L' + E + ')', 'g'), '##LLETSLACTOSA##'],
    [rx('(?:C/\\s*)?LLET\\s+SENSE\\s+LACTOSA', 'g'), '##LLETSLACTOSA##'],
    [rx('(?:C/\\s*)?LLET\\s+SEMIDESNATADA(?:\\s+1\\s+LITRE)?', 'g'), '##LLET##'],
    [rx('C/\\s*L\\s*L\\s*E\\s*T', 'g'), '##LLET##'],
    [rx('C/\\s*LLET', 'g'), '##LLET##'],
    [rx('C/LELT', 'g'), '##LLET##'],
    [rx(B + 'L\\s*L\\s*E\\s*T' + E, 'g'), '##LLET##'],
    [rx(B + 'LEIT' + E, 'g'), '##LLET##'],
    [rx(B + 'LECHE' + E, 'g'), '##LLET##'],
    [rx(B + 'LLET' + E, 'g'), '##LLET##'],
  ];
  var RESTAURA_LLET = [
    [rx('##LLET##', 'g'), 'LLET SEMIDESNATADA 1 LITRE'],
    [rx('##LLETSOJA##', 'g'), 'LLET SOJA'],
    [rx('##LLETSLACTOSA##', 'g'), 'LLET S/LACTOSA'],
  ];
  var SUB_GENERALS = [
    [rx('CACAO', 'g'), 'CACAU'],
    [rx('MERMEL\\.|MERMEL' + E, 'g'), 'MERMELADA'],
    [rx('QUESITO', 'g'), 'FORMATGET'],
    [rx('NARANJA', 'g'), 'TARONJA'],
    [rx('BOCATA', 'g'), 'ENTREPA'],
    [rx('EMBOTIT', 'g'), 'EMBUTIT'],
    [rx('CEREALES', 'g'), 'CEREALS'],
  ];
  var SEPARADORS = rx('\\s*\\+\\s*|\\s*,\\s*|\\s+I\\s+|\\s+Y\\s+');
  var QUANTITAT = rx('^(\\d+)\\s*(.*)');
  var R_BEGUDA = rx(
    '(LLET SEMIDESNATADA 1 LITRE|LLET SOJA|LLET S/LACTOSA|CAF[EÉ]|CACAU|TE' +
      E +
      '|INFUSIO|POLEO|CAMAMILLA|DESCAF)',
  );
  var R_CEREAL = rx('CEREAL'),
    R_ENTREPA = rx('ENTREPA'),
    R_PA = rx(B + 'PA' + E + '|' + B + 'PAN' + E + '|' + B + 'TORRADES' + E);
  var R_ACOMP = rx(
    'PERNIL|PERNILL|FORMATGE|FORMATGET|MERMELADA|MELMELADA|OLI' + E + '|MANTEGA|CODONYAC|EMBUTIT',
  );
  var R_BOLLERIA = rx('GALETA|GALETES|MAGDALENA|MAGDALENES|MAGDA', 'i');
  // Palabras que describen la dieta o el envase, no un producto a cobrar
  var R_IGNORADES = rx(
    'BASAL|SACARINA|EDULCORANT|NORMAL|TURMIX|DIABETICA|SENSE|MIGADA|MIGAT|SUC(\\s|$)|AIGUA|GOT|SOBRE|S/L|LACTOSA|DESCAFEINAT|AMB' +
      E +
      '|DE' +
      E +
      '|NOUS|SUPLEMENT',
    'i',
  );
  // R-38 · Los productos marcados FILLA no se cobran
  var R_FILLA = rx(B + 'FILLA' + E, 'i');

  ESM.netejarTokensInterns = function (v) {
    return v ? v.replace(/#{2,}/g, '').trim() : v;
  };

  /* Separa el esmorzar entre menú base (incluido) y extras facturables. Devuelve {total, extras, nucleo, filla}.
     extras = lo que se cobra (sin FILLA); filla = extras marcados FILLA, que no se cobran. */
  ESM.analizarEsmorzar = function (texto) {
    if (!texto || typeof texto !== 'string') return { total: 0, extras: [], nucleo: [], filla: [] };
    var t = texto.toUpperCase();
    SUB_LLET.forEach(function (p) {
      t = t.replace(p[0], p[1]);
    });
    RESTAURA_LLET.forEach(function (p) {
      t = t.replace(p[0], p[1]);
    });
    SUB_GENERALS.forEach(function (p) {
      t = t.replace(p[0], p[1]);
    });
    var raw = t
        .split(SEPARADORS)
        .map(function (x) {
          return x.trim();
        })
        .filter(Boolean),
      tokens = [],
      cantidades = 0;
    raw.forEach(function (tok) {
      var m = QUANTITAT.exec(tok);
      if (m) {
        var q = parseInt(m[1], 10),
          item = m[2] || 'UNITAT';
        if (q > LIM.MAX_UNIDADES_TEXTO) {
          cantidades++;
          return;
        } // M.4 · «99999999999 GALETES» colgaba el navegador (un bucle de miles de millones): no se cuenta y se avisa
        for (var i = 0; i < q; i++) tokens.push(item); // "2 GALETES" = dos tokens
      } else tokens.push(tok);
    });
    var nucleo = [];
    function extreure(re, etiqueta) {
      for (var i = 0; i < tokens.length; i++)
        if (re.test(tokens[i])) {
          nucleo.push('[' + etiqueta + '] ' + tokens.splice(i, 1)[0]);
          return true;
        }
      return false;
    }
    var completat = false,
      teCereals = tokens.some(function (x) {
        return R_CEREAL.test(x);
      });
    if (teCereals) {
      // los cereales llevan dos bebidas incluidas
      extreure(R_BEGUDA, 'Beguda 1 (Base Cereals)');
      extreure(R_BEGUDA, 'Beguda 2 (Base Cereals)');
      extreure(R_CEREAL, 'Sòlids Complet (Cereals)');
      completat = true;
    } else {
      extreure(R_BEGUDA, 'Beguda');
      if (!completat && extreure(R_ENTREPA, 'Sòlid (Entrepà)')) completat = true;
      if (!completat && extreure(R_PA, 'Sòlid 1 (Pa)')) {
        extreure(R_ACOMP, 'Sòlid 2 (Acompanyament)');
        completat = true;
      }
      if (!completat) {
        var primer = extreure(R_BOLLERIA, 'Sòlid 1 (Bolleria)'),
          segon = extreure(R_BOLLERIA, 'Sòlid 2 (Bolleria)');
        if (primer || segon) completat = true;
      }
    }
    var extras = tokens
      .filter(function (x) {
        return !R_IGNORADES.test(x);
      })
      .map(ESM.netejarTokensInterns)
      .filter(Boolean);
    var filla = extras.filter(function (x) {
      return R_FILLA.test(x);
    });
    extras = extras.filter(function (x) {
      return !R_FILLA.test(x);
    });
    return {
      total: extras.length,
      extras: extras,
      nucleo: nucleo.map(ESM.netejarTokensInterns),
      filla: filla,
      cantidades_excesivas: cantidades,
    };
  };

  /* ---------- Guía de Servir ---------- */
  var PLANTA_VALIDA = /planta\s*\d/i; // pestañas «Planta 1», «Planta 2»…; «CUINA» e «INSTRUCCIONS» no son plantas
  function esEsmorzar(c) {
    return X.text(c).trim().toUpperCase().indexOf('ESMORZAR') === 0;
  } // ESMORZAR (guía antigua) o ESMORZARS (v9+)
  function norm(c) {
    return X.text(c).trim().toUpperCase();
  }
  function noVacio(v) {
    return v !== null && v !== undefined && v !== '' && v !== 0 && v !== false;
  }

  // R-32 · días del mes y semanas equivalentes (días ÷ 7, 4 decimales). mes: 0-11
  ESM.diesISetmanes = function (mes, any) {
    var dies = new Date(Date.UTC(any, mes + 1, 0)).getUTCDate();
    return [dies, Number(C.fijo(dies / 7, 4))];
  };

  /* Procesa un libro ya leído: hojas = [{nombre, filas}] (filas crudas). Devuelve el informe. */
  ESM.analizarHojas = function (hojas, mes, any, preuDefecte, preus) {
    var ds = ESM.diesISetmanes(mes, any),
      dies = ds[0],
      setmanes = ds[1];
    var residents = [],
      plantes = {},
      noReconegudes = [],
      vistes = {},
      lect = LIM.nuevaLectura();

    hojas.forEach(function (h) {
      var sup = h.nombre.toUpperCase();
      if (sup.indexOf('CUINA') > -1 || sup.indexOf('INSTRUCCIONS') > -1) return;
      if (!PLANTA_VALIDA.test(h.nombre)) return;
      var nomPlanta = h.nombre.trim().replace(/\.+$/, '').trim(),
        rows = h.filas,
        hi = -1,
        i;
      for (i = 0; i < Math.min(15, rows.length); i++) {
        // la cabecera no siempre está en la primera fila: se busca la que tenga RESIDENT y ESMORZAR(S)
        if (!rows[i].length) continue;
        if (
          rows[i].some(function (c) {
            return norm(c) === 'RESIDENT';
          }) &&
          rows[i].some(esEsmorzar)
        ) {
          hi = i;
          break;
        }
      }
      if (hi === -1) return;
      var cab = rows[hi],
        iRes = cab.findIndex(function (c) {
          return norm(c) === 'RESIDENT';
        }),
        iEsm = cab.findIndex(esEsmorzar),
        iDieta = cab.findIndex(function (c) {
          return norm(c) === 'DIETA';
        });
      if (iRes === -1) return;
      if (!plantes[nomPlanta]) plantes[nomPlanta] = { total_residents: 0, cost_diari: 0, cost_setmanal: 0 };
      lect = LIM.sumaLectura(lect, rows.lectura); // solo de las hojas de planta que se leen de verdad

      for (i = hi + 1; i < rows.length; i++) {
        var row = rows[i];
        if (!row.length || iRes >= row.length || !noVacio(row[iRes])) continue;
        var nomRes = X.text(row[iRes]);
        if (nomRes.toUpperCase().indexOf('TOTAL') > -1) continue;
        var textEsm = iEsm >= 0 && iEsm < row.length ? X.text(row[iEsm]) : '';

        // R-33 · extras semanales: columnas propias con una cantidad
        var cntSet = 0,
          costSet = 0,
          detSet = [];
        ESM.EXTRES_SETMANALS.forEach(function (extra) {
          var j = cab.findIndex(function (c) {
            return norm(c) === extra;
          });
          if (j === -1 || j >= row.length || !noVacio(row[j])) return;
          var s = X.text(row[j]).replace(/,/g, '.').trim();
          if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return;
          var q = Math.trunc(Number(s));
          if (q <= 0) return;
          if (!(q <= LIM.MAX_EXTRA_SETMANAL)) {
            lect.cantidades++;
            return;
          } // M.4 · 1e308 «XOCOLATINA» por semana: no se cuenta y se avisa
          var preuU =
            extra === 'XOCOLATINA' || extra === 'XOCOLATA'
              ? ESM.PREU_XOCOLATA
              : ESM.PREU_EXTRA_SETMANAL_DEFECTE;
          cntSet += q;
          costSet += q * preuU;
          detSet.push(q + 'x ' + extra + ' (' + C.eur(preuU) + '/u)');
        });

        // R-34 · extras diarios: texto libre de la columna ESMORZAR
        var an = ESM.analizarEsmorzar(textEsm),
          costDiari = 0,
          detDiaris = [];
        lect.cantidades += an.cantidades_excesivas;
        an.extras.forEach(function (nom) {
          var r = ESM.buscaPreu(nom, preuDefecte, preus);
          costDiari += r[0];
          if (!r[1] && !vistes[nom]) {
            vistes[nom] = true;
            noReconegudes.push(nom);
          }
          detDiaris.push({ nom: nom, preu: r[0], reconegut: r[1], filla: false });
        });
        an.filla.forEach(function (nom) {
          detDiaris.push({ nom: nom, preu: 0, reconegut: true, filla: true });
        }); // R-38: se muestra, no se cobra

        var costMesDiari = costDiari * dies,
          costMesSet = costSet * setmanes,
          pl = plantes[nomPlanta];
        pl.total_residents++;
        pl.cost_diari += costMesDiari;
        pl.cost_setmanal += costMesSet;
        residents.push({
          nom: nomRes,
          planta: nomPlanta,
          dieta:
            iDieta >= 0 && iDieta < row.length && noVacio(row[iDieta]) ? X.text(row[iDieta]) : 'Sense Dieta',
          text_esmorzar: textEsm || 'Cap',
          nucleo_gratis: an.nucleo,
          llista_extres_diaris: detDiaris,
          total_extres_diaris: an.total,
          cost_mensual_diari: costMesDiari,
          llista_extres_setmanals: detSet,
          total_extres_setmanals: cntSet,
          cost_mensual_setmanal: costMesSet,
          cost_mensual_total: costMesDiari + costMesSet,
        });
      }
    });

    if (!residents.length) {
      throw X.ExcelError(
        "No s'ha trobat cap resident al fitxer.\n\nEl Motor busca pestanyes de planta (Planta 1, Planta 2...) amb una fila de capçalera que contingui alhora RESIDENT i ESMORZAR.\n\nPestanyes trobades: " +
          hojas
            .map(function (h) {
              return h.nombre;
            })
            .join(', '),
      );
    }
    residents.sort(function (a, b) {
      return b.cost_mensual_total - a.cost_mensual_total;
    });
    Object.keys(plantes).forEach(function (k) {
      plantes[k].total = plantes[k].cost_diari + plantes[k].cost_setmanal;
    });
    var inf = {
      residents: residents,
      plantes: plantes,
      paraules_no_reconegudes: noReconegudes,
      mes: mes,
      any: any,
      dies_del_mes: dies,
      setmanes_del_mes: setmanes,
      preu_extra_defecte: preuDefecte,
      lectura: lect,
    };
    inf.impacte_total = Object.keys(plantes).reduce(function (s, k) {
      return s + plantes[k].cost_diari + plantes[k].cost_setmanal;
    }, 0);
    inf.total_residents = Object.keys(plantes).reduce(function (s, k) {
      return s + plantes[k].total_residents;
    }, 0);
    inf.nom_periode = C.NOMS_MESOS[mes] + ' ' + any;
    return inf;
  };

  ESM.analizar = function (XLSX, buffer, nombre, mes, any, preuDefecte, preus) {
    var libro = X.abrir(XLSX, buffer, nombre);
    return ESM.analizarHojas(
      libro.SheetNames.map(function (n) {
        return { nombre: n, filas: X.filasDeHoja(XLSX, libro.Sheets[n]) };
      }),
      mes,
      any,
      preuDefecte,
      preus,
    );
  };

  window.ESM = ESM;
})();
