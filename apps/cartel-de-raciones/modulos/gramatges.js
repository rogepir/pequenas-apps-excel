/* =====================================================================
   GRAMATGES (interfaz) · Consulta de las dos tablas fijas de gramajes (datos/gramatges.js)
   Solo se muestran; no se calcula nada.
   ===================================================================== */
(function () {
  'use strict';
  var G = window.GRAMATGES;
  function pinta(cont, capcalera, files) {
    var columnes = capcalera.map(function (t, i) {
      return { clave: 'c' + i, titulo: t };
    });
    var dades = files.map(function (f) {
      var o = {};
      f.forEach(function (v, i) {
        o['c' + i] = v;
      });
      return o;
    });
    BR.tabla(BR.$(cont), columnes, dades);
  }
  pinta('#tab-generics', G.capcaleraGenerics, G.generics);
  pinta('#tab-calculats', G.capcaleraCalculats, G.calculats);
  BR.$('#fecha').textContent = BR.hoy();
})();
