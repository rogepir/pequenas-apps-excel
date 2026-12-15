/* =====================================================================
   XLSX_DEMANDA · Carga a demanda de SheetJS (lib/xlsx.full.min.js, unos 930 KB)
   Solo se pide cuando el usuario elige un Excel (ventas, PEDIDOS, Guía de Servir o full Calcul): abrir una pantalla no la descarga, y el Historial no la necesita.
   Es un script CLÁSICO (sin type="module", sin import(), sin fetch). Se crea una sola vez y se reutiliza.
   La ruta es fija y está escrita aquí: nunca viene de un archivo del usuario, de la URL ni de ningún dato.
   crea(doc, win) existe para poder probarlo con un document y un window falsos (pruebas/pruebas.js); la ruta no se puede cambiar.
   ===================================================================== */
(function () {
  'use strict';

  var RUTA = '../lib/xlsx.full.min.js'; // relativa a modulos/*.html
  var MSG_ERROR =
    "No s'ha pogut carregar lib/xlsx.full.min.js: la carpeta de l'app està incompleta. Torna-la a copiar sencera.";
  function errorCarrega() {
    var e = new Error(MSG_ERROR);
    e.carrega = true;
    return e;
  } // carrega = falla la librería, no el archivo del usuario

  function crea(doc, win) {
    var cola = null; // peticiones que esperan mientras el script se descarga (null = no hay descarga en curso)
    var script = null;

    function acaba(error) {
      var espera = cola;
      cola = null;
      if (error) script.remove(); // se retira para que una nueva petición pueda reintentar
      script = null;
      espera.forEach(function (p) {
        if (error) p.ko(error);
        else p.ok(win.XLSX);
      });
    }

    // demana(ok, ko): ok(XLSX) cuando la librería está lista; ko(Error) si no se ha podido cargar.
    function demana(ok, ko) {
      if (win.XLSX) {
        ok(win.XLSX);
        return;
      } // ya cargada: sin esperas, sin segundo script
      if (cola) {
        cola.push({ ok: ok, ko: ko });
        return;
      } // ya se está descargando: se espera al mismo script
      cola = [{ ok: ok, ko: ko }];
      script = doc.createElement('script');
      script.onload = function () {
        acaba(win.XLSX ? null : errorCarrega());
      };
      script.onerror = function () {
        acaba(errorCarrega());
      };
      script.src = RUTA;
      doc.head.appendChild(script);
    }

    return { demana: demana };
  }

  var principal = crea(document, window);
  window.XLSX_DEMANDA = {
    RUTA: RUTA,
    crea: crea,
    promesa: function () {
      return new Promise(principal.demana);
    },
  };
})();
