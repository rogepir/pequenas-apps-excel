/**
 * Arranque de la app: se carga el último, cuando ya están todos los módulos y el HTML.
 * Primero el estado del guardado (las pantallas lo consultan al pintarse) y luego cada pantalla.
 */
(function (raiz) {
  'use strict';

  const { guardados, sesion, navegacion, alta, finiquito, movimientos, trabajadores } = raiz.App.pantalla;

  guardados.iniciar();
  sesion.iniciar();
  alta.iniciar();
  finiquito.iniciar();
  movimientos.iniciar();
  trabajadores.iniciar();
  navegacion.iniciar();
})(window);
