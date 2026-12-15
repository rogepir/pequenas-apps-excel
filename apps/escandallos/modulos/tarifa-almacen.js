/* =====================================================================
   TARIFA GUARDADA EN EL NAVEGADOR (IndexedDB, base «br:escandalls:tarifa»).
   La tarifa que se carga desde Configuració sustituye a la anterior y se conserva al volver a abrir la app.
   Solo lleva precios de compra (sin datos personales). Si IndexedDB no está disponible, la app sigue con la tarifa de la carpeta.
   TARIFA_ALM.leer() / guardar(datos) / borrar() -> Promise (nunca rechazan: leer devuelve null si no hay nada o falla, false si lo guardado no vale)
   ===================================================================== */
(function () {
  'use strict';

  var BD = 'br:escandalls:tarifa',
    ALMACEN = 'tarifa',
    CLAVE = 'actual',
    TARIFA_ALM = {};

  function abrir() {
    return new Promise(function (ok, fallo) {
      try {
        var req = window.indexedDB.open(BD, 1);
        req.onupgradeneeded = function () {
          req.result.createObjectStore(ALMACEN);
        };
        req.onsuccess = function () {
          ok(req.result);
        };
        req.onerror = function () {
          fallo(req.error);
        };
        req.onblocked = function () {
          fallo(new Error('bloquejada'));
        };
      } catch (e) {
        fallo(e);
      }
    });
  }
  function operar(modo, fn) {
    return abrir().then(function (db) {
      return new Promise(function (ok, fallo) {
        var tx = db.transaction(ALMACEN, modo),
          r = fn(tx.objectStore(ALMACEN));
        tx.oncomplete = function () {
          db.close();
          ok(r && r.result !== undefined ? r.result : null);
        };
        tx.onerror = tx.onabort = function () {
          db.close();
          fallo(tx.error || new Error("error d'emmagatzematge"));
        };
      });
    });
  }

  // null = no hay nada guardado (o el navegador no deja leer); false = hay algo pero no vale (se descarta); si no, la tarifa, ya limpia
  TARIFA_ALM.leer = function () {
    return operar('readonly', function (st) {
      return st.get(CLAVE);
    }).then(
      function (d) {
        return d === null ? null : TARIFA.validar(d) ? TARIFA.sanear(d) : false;
      },
      function () {
        return null;
      },
    );
  };
  // Devuelve true si se ha guardado; false si el navegador no ha podido (la tarifa nueva se usa igualmente en esta sesión)
  TARIFA_ALM.guardar = function (datos) {
    return operar('readwrite', function (st) {
      return st.put(datos, CLAVE);
    }).then(
      function () {
        return true;
      },
      function () {
        return false;
      },
    );
  };
  TARIFA_ALM.borrar = function () {
    return operar('readwrite', function (st) {
      return st.delete(CLAVE);
    }).then(
      function () {
        return true;
      },
      function () {
        return false;
      },
    );
  };

  window.TARIFA_ALM = TARIFA_ALM;
})();
