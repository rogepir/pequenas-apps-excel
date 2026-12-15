/* =====================================================================
   FOCO (F2-04): tras cambiar la tabla de líneas, el foco vuelve a donde estaba la persona.
   Al redibujarse la tabla los botones se recrean y el foco caía a <body>: el siguiente Tab empezaba otra vez por arriba de la página.
   FOCO.linea(accion, indice, alternativas)
     accion       'edita' | 'tiquet' | 'elimina' (el data-acc del botón que dibuja escandall.js en cada fila)
     indice       function () -> posición de la línea en el presupuesto (se mira ya redibujada); si es negativa no hay línea y se usa `alternativa`
     alternativas selectores, por orden, de a dónde ir si no queda ninguna línea (el primero que se pueda usar)
   Se espera a que acabe el turno: con un diálogo abierto (es modal) lo de fuera no admite el foco, y el diálogo se cierra justo después de guardar.
   ===================================================================== */
(function () {
  'use strict';

  var FOCO = {};

  FOCO.linea = function (accion, indice, alternativas) {
    setTimeout(function () {
      var i = indice(),
        b =
          i < 0
            ? null
            : document.querySelector('#tabla-lineas [data-acc="' + accion + '"][data-lin="' + i + '"]');
      (alternativas || []).forEach(function (s) {
        if (!b || b.disabled) b = document.querySelector(s);
      });
      if (b && !b.disabled) b.focus();
    }, 0);
  };

  window.FOCO = FOCO;
})();
