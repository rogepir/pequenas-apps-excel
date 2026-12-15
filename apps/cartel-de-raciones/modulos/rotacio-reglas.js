/* =====================================================================
   REGLAS · Rotación de menús (R-02, R-03, R-04, R-10, D-02, D-04)
   Lógica pura (sin DOM). Portada de rotacio.py y preferencies.py.
   Una "graella" es una hoja como array de filas; cada fila, array de celdas (índice 0 = fila/columna 1).
   Las fechas se manejan como texto 'AAAA-MM-DD' (sin zonas horarias).
   R.4 (seguridad y robustez): topes de lo que se lee y se guarda, comprobación del archivo antes de abrirlo,
   y validación de lo que vuelve del navegador. Ningún número del cartel depende de nada de esto.
   ===================================================================== */
(function () {
  'use strict';

  var ROTACIO = {};
  ROTACIO.DIES = ['DILLUNS', 'DIMARTS', 'DIMECRES', 'DIJOUS', 'DIVENDRES'];
  var SERVEIS_PRIMER = ['PRIMERO', 'PRIMER', 'VERDURA'];
  var SERVEIS_SEGON = ['SEGUNDO', 'SEGON', 'PLANXA', 'PLANCHA'];
  var SENSE_PLAT = ['', 'NADA', 'NADAS', '-', '--', 'X', 'NO', 'NONE']; // "este día no se ofrece"
  var ERROR_EXCEL =
    /^#(N\/A|N\/D|REF!|¡REF!|VALUE!|¡VALOR!|DIV\/0!|¡DIV\/0!|NAME\?|¿NOMBRE\?|NUM!|¡NUM!|NULL!|¡NULO!|GETTING_DATA|ERROR!)/i;
  var FILA_TOTAL = /^(sub\s*)?totals?(\s|$)|^suma(\s|$)|^resum(en)?(\s|$)/i; // D-04: fila de total o resumen colada en un bloque
  var SENSE_VALOR = '#SENSE_VALOR!'; // fórmula sin valor guardado (Excel hecho por un programa y nunca abierto en Excel)
  var CODIS_ERROR = {
    0: '#NULL!',
    7: '#DIV/0!',
    15: '#VALUE!',
    23: '#REF!',
    29: '#NAME?',
    36: '#NUM!',
    42: '#N/A',
    43: '#GETTING_DATA',
  }; // SheetJS guarda el error como número
  ROTACIO.MAX_PLATS = 3;

  // R.4 · Topes de lo que se lee y de lo que se guarda (un menú normal no se acerca a ninguno)
  ROTACIO.MAX_SETMANES = 60; // semanas distintas
  ROTACIO.MAX_PLATS_DIA = 30; // platos por día y columna (el cartel usa 3: R-03)
  ROTACIO.MAX_NOM = 120; // letras de un plato = maxlength del formulario
  ROTACIO.MAX_FILES = 2000; // filas que se leen de cada hoja
  ROTACIO.MAX_COLS = 300; // columnas que se leen de cada hoja
  ROTACIO.MAX_IGNORADES = 50; // avisos de filas ignoradas que se guardan
  ROTACIO.MAX_GUARDAT = 400000; // letras de JSON de la rotación guardada (el navegador da ~5 MB a TODAS las apps de la carpeta)
  var MAX_DESCOMPRIMIT = 64 * 1024 * 1024,
    MAX_ENTRADES_ZIP = 5000;

  ROTACIO.NoValida =
    "El fitxer no sembla un full de rotació.\n\nHi ha d'haver capçaleres 'SETMANA 1', 'SETMANA 2'... " +
    'i, sota cada una, els dies (DILLUNS, DIMARTS...) amb les files PRIMERO, SEGUNDO, PLANXA i VERDURA.';

  // Error con mensaje ya escrito para la persona (catalán, sin tecnicismos). Cualquier otro error viene de la librería de Excel.
  function errorUsuari(msg) {
    var e = new Error(msg);
    e.usuari = true;
    return e;
  }
  ROTACIO.errorUsuari = errorUsuari;
  function retalla(t, n) {
    // n letras como máximo (las que cuenta maxlength); si el corte parte un emoji por la mitad, se quita la mitad
    t = String(t);
    if (t.length <= n) return t;
    var fin = t.charCodeAt(n - 1);
    return t.slice(0, fin >= 0xd800 && fin <= 0xdbff ? n - 1 : n);
  }
  ROTACIO.retalla = retalla;

  var INVISIBLES =
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;
  function text(graella, fila, col) {
    // fila/col en base 1, como openpyxl
    var f = graella[fila - 1];
    var v = f ? f[col - 1] : undefined;
    // Salto de línea o tabulador dentro de la celda -> espacio (un <input> los borra y pegaría las palabras); sin caracteres invisibles
    return v === undefined || v === null
      ? ''
      : String(v)
          .replace(/[\t\r\n]+/g, ' ')
          .replace(INVISIBLES, '')
          .trim();
  }

  function numeroDeSetmana(t) {
    var net = t.trim().toUpperCase();
    if (net.indexOf('SETMANA') !== 0) return null;
    var digits = net.slice('SETMANA'.length).replace(/\D/g, '');
    var n = digits ? parseInt(digits, 10) : null;
    return n !== null && Number.isSafeInteger(n) ? n : null; // una cifra desmesurada no es una semana (ni cabría como clave al guardar)
  }

  function ampladaMax(graella) {
    return graella.reduce(function (m, f) {
      return Math.max(m, f ? f.length : 0);
    }, 0);
  }

  // {numero_de_setmana: columna donde empieza el bloque}, mirando solo las 10 primeras filas
  function blocsDeSetmana(graella) {
    var blocs = {},
      ncol = ampladaMax(graella);
    for (var fila = 1; fila <= Math.min(graella.length, 10); fila++) {
      for (var col = 1; col <= ncol; col++) {
        var n = numeroDeSetmana(text(graella, fila, col));
        if (n !== null && !Object.prototype.hasOwnProperty.call(blocs, n)) blocs[n] = col;
      }
    }
    return blocs;
  }

  function incidencia(setmana, dia, plat, servei, motiu) {
    return {
      setmana: setmana,
      dia: dia,
      plat: retalla(plat, ROTACIO.MAX_NOM),
      servei: retalla(servei, 40),
      motiu: motiu,
    };
  }

  // R-02 · Días de un bloque: {dia: {primers: [[plat, servei]], segons: [...]}}. ignorades: filas que no entran o se recortan (A2, D-02/A5, D-04, D-05 y los topes de R.4)
  function llegeixBloc(graella, columna, setmana, ignorades) {
    var dies = {},
      dia = null;
    for (var fila = 1; fila <= graella.length; fila++) {
      var etiqueta = text(graella, fila, columna).toUpperCase();
      if (ROTACIO.DIES.indexOf(etiqueta) > -1) {
        dia = etiqueta;
        if (!dies[dia]) dies[dia] = { primers: [], segons: [] };
      }
      if (dia === null) continue;
      var servei = text(graella, fila, columna + 1).toUpperCase();
      var plat = text(graella, fila, columna + 2);
      if (SENSE_PLAT.indexOf(plat.toUpperCase()) > -1) continue;
      if (plat === SENSE_VALOR) {
        ignorades.push(
          incidencia(
            setmana,
            dia,
            '',
            servei,
            "fórmula sense valor desat: obre l'Excel, desa'l i torna'l a carregar",
          ),
        );
        continue;
      }
      if (ERROR_EXCEL.test(plat)) {
        ignorades.push(incidencia(setmana, dia, plat, servei, "error de fórmula d'Excel"));
        continue;
      } // D-02 (aviso A5)
      if (FILA_TOTAL.test(plat)) {
        ignorades.push(incidencia(setmana, dia, plat, servei, 'fila de total o resum'));
        continue;
      } // D-04
      var llista =
        SERVEIS_PRIMER.indexOf(servei) > -1
          ? dies[dia].primers
          : SERVEIS_SEGON.indexOf(servei) > -1
            ? dies[dia].segons
            : null;
      if (!llista) {
        ignorades.push(incidencia(setmana, dia, plat, servei, 'servei desconegut'));
        continue;
      }
      if (llista.length >= ROTACIO.MAX_PLATS_DIA) {
        ignorades.push(
          incidencia(
            setmana,
            dia,
            plat,
            servei,
            'massa plats en un dia (màx. ' + ROTACIO.MAX_PLATS_DIA + ')',
          ),
        );
        continue;
      }
      if (plat.length > ROTACIO.MAX_NOM) {
        // R.4: no se calla que se ha recortado
        ignorades.push(
          incidencia(setmana, dia, plat, servei, 'nom retallat a ' + ROTACIO.MAX_NOM + ' caràcters'),
        );
        plat = retalla(plat, ROTACIO.MAX_NOM);
      }
      llista.push([plat, servei]);
    }
    return dies;
  }

  function llegeixFull(graella, ignorades) {
    var rot = {},
      blocs = blocsDeSetmana(graella);
    if (graella.retallada) ignorades.push(incidencia(0, '', '', '', graella.retallada));
    var setmanes = Object.keys(blocs)
        .map(Number)
        .sort(function (a, b) {
          return a - b;
        }),
      llegides = 0;
    setmanes.forEach(function (s) {
      var dies = llegeixBloc(graella, blocs[s], s, ignorades);
      if (!Object.keys(dies).length) return;
      if (llegides >= ROTACIO.MAX_SETMANES) {
        ignorades.push(
          incidencia(s, '', 'SETMANA ' + s, '', 'massa setmanes (màx. ' + ROTACIO.MAX_SETMANES + ')'),
        );
        return;
      }
      rot[s] = dies;
      llegides++;
    });
    return rot;
  }

  ROTACIO.quantsDies = function (rot) {
    return Object.keys(rot).reduce(function (s, k) {
      return s + Object.keys(rot[k]).length;
    }, 0);
  };

  // R-02 · De varias hojas se queda la que tiene más días (en empate, la primera).
  // Devuelve {rotacio, ignorades}. Lanza Error con ROTACIO.NoValida si ninguna tiene la forma.
  ROTACIO.llegeix = function (graelles) {
    var millor = {},
      ignMillor = [];
    graelles.forEach(function (g) {
      var ign = [],
        cand = llegeixFull(g, ign);
      if (ROTACIO.quantsDies(cand) > ROTACIO.quantsDies(millor)) {
        millor = cand;
        ignMillor = ign;
      }
    });
    if (!Object.keys(millor).length) throw errorUsuari(ROTACIO.NoValida);
    return { rotacio: millor, ignorades: ignMillor };
  };

  function valorCela(c) {
    if (c.t === 'e') return typeof c.w === 'string' && c.w ? c.w : CODIS_ERROR[c.v] || '#ERROR!'; // D-02: SheetJS da el número del error, no su texto
    if (c.v === undefined || c.v === null) return c.f !== undefined ? SENSE_VALOR : '';
    return c.v;
  }

  // Hojas de un libro de SheetJS (XLSX pasado por parámetro) -> graellas (valores en caché, como data_only de openpyxl).
  // Solo se miran las celdas que existen y hasta MAX_FILES x MAX_COLS: una hoja con el rango "A1:XFD1048576" no puede colgar el navegador.
  ROTACIO.graelles = function (XLSX, libro) {
    return libro.SheetNames.map(function (nom) {
      var ws = libro.Sheets[nom],
        graella = [];
      if (!ws) return graella;
      var retallada = !!ws['!fullref'] && ws['!fullref'] !== ws['!ref'];
      Object.keys(ws).forEach(function (ref) {
        if (ref.charAt(0) === '!') return;
        var a = XLSX.utils.decode_cell(ref);
        if (a.r >= ROTACIO.MAX_FILES || a.c >= ROTACIO.MAX_COLS) {
          retallada = true;
          return;
        }
        for (var i = graella.length; i <= a.r; i++) graella.push([]);
        graella[a.r][a.c] = valorCela(ws[ref]);
      });
      if (retallada)
        graella.retallada =
          'full molt gran: només es llegeixen les ' +
          ROTACIO.MAX_FILES +
          ' primeres files i ' +
          ROTACIO.MAX_COLS +
          ' primeres columnes';
      return graella;
    });
  };

  /* ---------- El archivo, antes de abrirlo ---------- */
  // Un .xlsx es un ZIP: empieza por "PK". Se mira también cuánto ocuparía descomprimido (un ZIP trampa de 400 KB puede ocupar gigas).
  // bytes: Uint8Array. Lanza errorUsuari con el motivo; no devuelve nada si todo está bien.
  ROTACIO.comprovaFitxer = function (bytes) {
    var n = bytes.length;
    if (n === 0) throw errorUsuari('El fitxer està buit (0 bytes).');
    if (n >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      throw errorUsuari(
        "Aquest fitxer és un Excel antic (.xls) o un Excel protegit amb contrasenya. Obre'l a Excel i desa'l com a «Llibre d'Excel (.xlsx)» sense contrasenya.",
      );
    }
    if (n < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
      throw errorUsuari(
        "Aquest fitxer no és un Excel (.xlsx): el contingut no coincideix amb l'extensió. Tria el full de rotació desat des d'Excel.",
      );
    }
    var malmes =
      "El fitxer d'Excel està malmès o incomplet. Torna'l a desar des d'Excel (o torna a copiar-lo) i prova-ho de nou.";
    var dv = new DataView(bytes.buffer, bytes.byteOffset, n),
      eocd = -1;
    for (var i = n - 22; i >= Math.max(0, n - 22 - 65535); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw errorUsuari(malmes);
    var entrades = dv.getUint16(eocd + 10, true),
      pos = dv.getUint32(eocd + 16, true),
      suma = 0;
    if (entrades > MAX_ENTRADES_ZIP)
      throw errorUsuari('El fitxer té massa parts per ser un full de rotació.');
    for (var k = 0; k < entrades; k++) {
      if (pos + 46 > n || dv.getUint32(pos, true) !== 0x02014b50) throw errorUsuari(malmes);
      suma += dv.getUint32(pos + 24, true);
      if (suma > MAX_DESCOMPRIMIT)
        throw errorUsuari(
          'El fitxer és massa gran per llegir-lo amb seguretat (descomprimit passa de 64 MB). El full de rotació ha de ser un Excel petit.',
        );
      pos += 46 + dv.getUint16(pos + 28, true) + dv.getUint16(pos + 30, true) + dv.getUint16(pos + 32, true);
    }
  };

  // R-03 · Platos de un día para el formulario: máx. 3 por columna; recortats = los que no caben (A1)
  ROTACIO.platsDelDia = function (rot, setmana, dia) {
    var valors = (rot[setmana] || {})[dia];
    if (!valors) return { primers: [], segons: [], recortats: [] };
    var M = ROTACIO.MAX_PLATS;
    return {
      primers: valors.primers.slice(0, M),
      segons: valors.segons.slice(0, M),
      recortats: valors.primers
        .slice(M)
        .concat(valors.segons.slice(M))
        .map(function (p) {
          return p[0];
        }),
    };
  };

  ROTACIO.resum = function (rot) {
    var s = Object.keys(rot).length,
      d = ROTACIO.quantsDies(rot);
    return s + (s === 1 ? ' setmana' : ' setmanes') + ' i ' + d + (d === 1 ? ' dia' : ' dies');
  };

  /* ---------- R-10 · Lo que vuelve del navegador se valida antes de usarse ---------- */
  function llistaValida(l) {
    return (
      Array.isArray(l) &&
      l.length <= ROTACIO.MAX_PLATS_DIA &&
      l.every(function (p) {
        return (
          Array.isArray(p) &&
          p.length === 2 &&
          typeof p[0] === 'string' &&
          p[0].length <= ROTACIO.MAX_NOM &&
          typeof p[1] === 'string' &&
          p[1].length <= 20
        );
      })
    );
  }
  function objecte(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x);
  }
  function cadena(v, max) {
    return typeof v === 'string' ? v.slice(0, max) : '';
  }

  // o = lo leído de localStorage. Devuelve {rotacio, ignorades} limpio o null si no sirve (nunca lanza error).
  ROTACIO.valida = function (o) {
    try {
      if (!objecte(o) || !objecte(o.rotacio)) return null;
      var claus = Object.keys(o.rotacio);
      if (!claus.length || claus.length > ROTACIO.MAX_SETMANES) return null;
      var ok = claus.every(function (s) {
        var dies = o.rotacio[s];
        return (
          /^\d{1,16}$/.test(s) &&
          objecte(dies) &&
          Object.keys(dies).length > 0 &&
          Object.keys(dies).every(function (d) {
            return (
              ROTACIO.DIES.indexOf(d) > -1 &&
              objecte(dies[d]) &&
              llistaValida(dies[d].primers) &&
              llistaValida(dies[d].segons)
            );
          })
        );
      });
      if (!ok) return null;
      var ignorades = (Array.isArray(o.ignorades) ? o.ignorades : [])
        .slice(0, ROTACIO.MAX_IGNORADES)
        .filter(objecte)
        .map(function (x) {
          return {
            setmana: Number.isSafeInteger(x.setmana) ? x.setmana : 0,
            dia: cadena(x.dia, 12),
            plat: cadena(x.plat, ROTACIO.MAX_NOM),
            servei: cadena(x.servei, 40),
            motiu: cadena(x.motiu, 80),
          };
        });
      var net = { rotacio: o.rotacio, ignorades: ignorades };
      return JSON.stringify(net).length > ROTACIO.MAX_GUARDAT ? null : net;
    } catch {
      return null;
    }
  };

  /* ---------- R-04 · Posición dentro de la rotación (ancla al calendario) ---------- */
  function numDia(iso) {
    var p = iso.split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000;
  }
  function isoDe(n) {
    var d = new Date(n * 86400000),
      z = function (x) {
        return (x < 10 ? '0' : '') + x;
      };
    return d.getUTCFullYear() + '-' + z(d.getUTCMonth() + 1) + '-' + z(d.getUTCDate());
  }
  function mod(a, b) {
    return ((a % b) + b) % b;
  }
  ROTACIO.diaSetmana = function (iso) {
    return mod(numDia(iso) + 3, 7);
  }; // 0 = lunes … 6 = domingo (1970-01-01 fue jueves)
  ROTACIO.dilluns = function (iso) {
    return isoDe(numDia(iso) - ROTACIO.diaSetmana(iso));
  };

  // El ancla guardada ({dilluns, setmana}) solo vale si es un lunes real entre 2000 y 2100 y la semana es un entero seguro >= 0.
  // Es lo que escribe la propia app, así que un ancla buena nunca se descarta. Devuelve el ancla limpia o null.
  ROTACIO.anclaValida = function (a) {
    if (!objecte(a) || typeof a.dilluns !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.dilluns)) return null;
    var any = +a.dilluns.slice(0, 4);
    if (
      any < 2000 ||
      any > 2100 ||
      isoDe(numDia(a.dilluns)) !== a.dilluns ||
      ROTACIO.diaSetmana(a.dilluns) !== 0
    )
      return null;
    if (!Number.isSafeInteger(a.setmana) || a.setmana < 0) return null;
    return { dilluns: a.dilluns, setmana: a.setmana };
  };

  // Sábado y domingo saltan al lunes siguiente
  ROTACIO.diaDeMenu = function (iso) {
    var w = ROTACIO.diaSetmana(iso);
    return w >= 5 ? isoDe(numDia(iso) + 7 - w) : iso;
  };

  // ancla = {dilluns: 'AAAA-MM-DD', setmana: n} o null (sin ancla: semana 1)
  ROTACIO.setmanaDe = function (iso, total, ancla) {
    total = Math.max(1, Math.floor(total));
    if (!ancla) return 1;
    var setmanes = Math.floor((numDia(ROTACIO.dilluns(iso)) - numDia(ancla.dilluns)) / 7);
    return mod(ancla.setmana - 1 + setmanes, total) + 1;
  };

  ROTACIO.posicio = function (iso, total, ancla) {
    var data = ROTACIO.diaDeMenu(iso);
    return {
      data: data,
      setmana: ROTACIO.setmanaDe(data, total, ancla),
      dia: ROTACIO.DIES[ROTACIO.diaSetmana(data)],
    };
  };

  window.ROTACIO = ROTACIO;
})();
