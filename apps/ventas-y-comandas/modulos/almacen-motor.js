/* =====================================================================
   ALMACÉN del Motor RR en este navegador (prefijo br:motor-rr:)
   - Tarifario de extras de esmorzar y lista de correos de comensales (config).
     D-04 · Los correos NO se guardan en claro: solo su huella SHA-256 (ver vendes-reglas.js).
   - Historial de informes: la ficha (cifras clave) en localStorage; la copia del Excel en IndexedDB.
     El informe de esmorzars lleva nombres de residentes: de él NO se guarda copia, solo las cifras.
   Lo leído del navegador se valida antes de usarlo.
   ===================================================================== */
(function () {
  'use strict';

  var alm = BR.almacen('motor-rr'),
    A = {},
    C = window.COMUN;

  /* ---------- Tarifario (R-30) ---------- */
  A.tarifari = {
    base: function () {
      return window.TARIFARI_BASE || {};
    },
    leer: function () {
      // diccionario vigente {NOM: preu}; lo guardado sustituye entero al de fábrica
      var g = alm.leer('tarifari', null);
      return ESM.preusNets(g && typeof g === 'object' && !Array.isArray(g) ? g : A.tarifari.base());
    },
    guardar: function (d) {
      return alm.guardar('tarifari', d);
    },
    restaurar: function () {
      alm.borrar('tarifari');
    },
  };

  /* ---------- Correos (R-03): huella -> true (Residència) / false (Col·legi) ---------- */
  function mapaValido(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    var out = {};
    Object.keys(m).forEach(function (h) {
      if (/^[0-9a-f]{64}$/.test(h) && typeof m[h] === 'boolean') out[h] = m[h];
    });
    return out;
  }
  A.correus = {
    leer: function () {
      return mapaValido(alm.leer('correus', null)) || mapaValido(window.CORREUS_BASE) || {};
    },
    guardar: function (m) {
      return alm.guardar('correus', m);
    },
    restaurar: function () {
      alm.borrar('correus');
    },
  };

  /* ---------- Tipo de los platos (R-82): nombre normalizado -> primer | segon | altre ---------- */
  function mapaPlatos(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    var out = {};
    Object.keys(m).forEach(function (k) {
      if (k.length <= LIM.MAX_NOMBRE_PLATO && COC.TIPUS.indexOf(m[k]) > -1) out[k] = m[k];
    });
    return out;
  }
  A.platos = {
    base: function () {
      return mapaPlatos(window.PLATOS_BASE) || {};
    },
    propios: function () {
      return mapaPlatos(alm.leer('tipus_plats', null)) || {};
    }, // lo que el usuario ha clasificado
    leer: function () {
      return Object.assign({}, A.platos.base(), A.platos.propios());
    }, // lo suyo manda sobre lo de fábrica
    // M.4 · tope de lo que se recuerda: no más de LIM.MAX_PLATOS_GUARDADOS tipos ni claves que luego no se podrían leer. false = no se ha guardado (la pantalla lo avisa).
    guardar: function (m) {
      var ks = Object.keys(m || {});
      return (
        ks.length <= LIM.MAX_PLATOS_GUARDADOS &&
        ks.every(function (k) {
          return k.length <= LIM.MAX_NOMBRE_PLATO;
        }) &&
        alm.guardar('tipus_plats', m)
      );
    },
  };

  /* ---------- Historial ---------- */
  var H = {},
    nombreBD = 'motor-rr',
    almacenCopias = 'copies';
  function ficha(x) {
    // validar una ficha leída del navegador
    return (
      x &&
      typeof x === 'object' &&
      typeof x.id === 'string' &&
      typeof x.modul === 'string' &&
      typeof x.creat_el === 'string' &&
      /^\d{4}-\d{2}-\d{2}T/.test(x.creat_el)
    );
  }
  H.fichas = function () {
    var l = alm.leer('historial', []);
    return (Array.isArray(l) ? l : []).filter(ficha).map(function (x) {
      x.detall = x.detall && typeof x.detall === 'object' ? x.detall : {};
      return x;
    });
  };
  function ahoraIso() {
    return C.isoDiaHora(new Date());
  }
  function nuevoId() {
    var n = Number(alm.leer('historial_seq', 0)) || 0;
    n++;
    alm.guardar('historial_seq', n);
    return ('00000000' + n).slice(-8);
  } // creciente: desempata los informes del mismo segundo

  // Las copias de informes viven en IndexedDB. Si el navegador no la deja abrir (modo privado, política de la empresa)
  // se devuelve null y el historial guarda solo las cifras; PAG.archiva avisa al usuario de que no hay copia.
  function abreBD() {
    return new Promise(function (ok) {
      try {
        var req = indexedDB.open(nombreBD, 1);
        req.onupgradeneeded = function () {
          req.result.createObjectStore(almacenCopias);
        };
        req.onsuccess = function () {
          ok(req.result);
        };
        req.onerror = function () {
          ok(null);
        };
      } catch (e) {
        ok(null);
      }
    });
  }
  function enBD(modo, fn) {
    return abreBD().then(function (db) {
      if (!db) return null;
      return new Promise(function (ok) {
        try {
          var tx = db.transaction(almacenCopias, modo),
            st = tx.objectStore(almacenCopias),
            r = fn(st);
          tx.oncomplete = function () {
            db.close();
            ok(r && r.result !== undefined ? r.result : true);
          };
          tx.onerror = tx.onabort = function () {
            db.close();
            ok(null);
          };
        } catch (e) {
          db.close();
          ok(null);
        }
      });
    });
  }

  // Archiva un informe. copia = Uint8Array o null. Devuelve la ficha. Si la copia no cabe, la ficha se guarda sin copia y se avisa.
  H.registra = function (o) {
    var f = {
      id: nuevoId(),
      modul: o.modul,
      nom: o.nom,
      creat_el: ahoraIso(),
      mida: o.copia ? o.copia.length : 0,
      periode: o.periode || '',
      resum: o.resum || '',
      detall: o.detall || {},
      copia: false,
    };
    // M.4 · topes: las fichas no pasan de LIM.MAX_HISTORIAL_CHARS letras (el navegador reparte ~5 MB entre TODAS las apps de la carpeta) y una copia no pasa de LIM.MAX_COPIA
    // (más grande: se guarda la ficha sin copia, y PAG.archiva lo avisa). Se comprueba ANTES de escribir la copia, para no dejarla huérfana.
    var previa = H.fichas();
    previa.push(f);
    if (JSON.stringify(previa).length > LIM.MAX_HISTORIAL_CHARS)
      return Promise.reject(
        new Error(
          "L'historial ja ocupa massa espai al navegador. Esborra informes antics des de l'Historial i torna-ho a provar.",
        ),
      );
    var guardaCopia = !!o.copia && o.copia.length <= LIM.MAX_COPIA;
    var p = guardaCopia
      ? enBD('readwrite', function (st) {
          return st.put(o.copia, f.id);
        })
      : Promise.resolve(null);
    return p.then(function (r) {
      f.copia = !!(guardaCopia && r);
      var l = H.fichas();
      l.push(f);
      if (!alm.guardar('historial', l)) throw new Error("El navegador no deixa desar l'historial (¿ple?).");
      return f;
    });
  };
  H.copia = function (id) {
    return enBD('readonly', function (st) {
      return st.get(id);
    }).then(function (r) {
      return r && r !== true ? r : null;
    });
  };
  H.elimina = function (id) {
    alm.guardar(
      'historial',
      H.fichas().filter(function (x) {
        return x.id !== id;
      }),
    );
    return enBD('readwrite', function (st) {
      return st.delete(id);
    });
  };
  // R-50 · Quita lo que tiene más de 12 meses; devuelve cuántas fichas
  H.purga = function () {
    var cad = HIS.caducados(H.fichas(), ahoraIso()),
      ids = {};
    cad.forEach(function (x) {
      ids[x.id] = true;
    });
    if (!cad.length) return Promise.resolve(0);
    alm.guardar(
      'historial',
      H.fichas().filter(function (x) {
        return !ids[x.id];
      }),
    );
    return Promise.all(
      cad.map(function (x) {
        return enBD('readwrite', function (st) {
          return st.delete(x.id);
        });
      }),
    ).then(function () {
      return cad.length;
    });
  };

  A.hist = H;
  window.ALMACEN = A;
})();
