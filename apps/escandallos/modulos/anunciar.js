/* =====================================================================
   ANUNCIAR (E-05): un aviso para lectores de pantalla que espera a que lo que se teclea se quede quieto.
   ANUNCIAR.crear(elemento, ms) -> function (texto): escribe `texto` en `elemento` (un <span role="status">) cuando pasan `ms` sin nuevas llamadas.
   La primera vez lo escribe al momento (es el contenido de partida, no una novedad) y lo que no cambia no se repite.
   Solo cambia CUÁNDO se anuncia: el número se recalcula y se pinta en cada tecla, como siempre.
   ===================================================================== */
(function () {
  'use strict';

  var ANUNCIAR = {};

  ANUNCIAR.crear = function (elemento, ms) {
    var espera = null,
      dicho = null;
    return function (texto) {
      clearTimeout(espera);
      if (dicho === null) {
        dicho = texto;
        elemento.textContent = texto;
        return;
      }
      if (texto === dicho) return;
      espera = setTimeout(function () {
        dicho = texto;
        elemento.textContent = texto;
      }, ms);
    };
  };

  window.ANUNCIAR = ANUNCIAR;
})();
