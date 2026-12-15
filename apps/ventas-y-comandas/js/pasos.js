/* =====================================================================
   PASOS · barra «1 · Carregar → 2 · Comprovar → 3 · Revisar → 4 · Exportar» (Brigada Web v2; el uso y el orden de carga están en docs/ARQUITECTURA.md de cada app)
   La barra está en el HTML de cada módulo; la lógica del módulo le dice en qué paso está. No inventa fases: refleja las que ya hay.
     PASOS.pon(actual, notas[, abiertos])  actual = 1…4. Los anteriores quedan «hechos» (con tic y su nota); los posteriores, deshabilitados
                                           salvo los de `abiertos` (p. ej. [4] si ya se puede exportar). notas = ['Ventas_nov.xlsx', '1 incidència', …]
     PASOS.alClicar(fn)                    fn(n) cuando se pulsa un paso que no está deshabilitado (volver atrás, saltar a su sección)
     PASOS.archivo(nombre)                 chip verde con el archivo cargado en la cabecera (null lo oculta)
     PASOS.titulo(texto)                   título de la cabecera = el contexto real («Novembre 2026»)
   Todo con textContent / createElementNS (iconos.js).
   ===================================================================== */
(function () {
  'use strict';

  var PASOS = {},
    G = { fn: null };
  function nav() {
    return document.getElementById('pasos');
  }

  PASOS.pon = function (actual, notas, abiertos) {
    var n = nav();
    if (!n) return;
    Array.prototype.forEach.call(n.querySelectorAll('.paso'), function (b, i) {
      var num = i + 1,
        hecho = num < actual,
        abierto = (abiertos || []).indexOf(num) > -1;
      b.classList.toggle('paso--hecho', hecho);
      if (num === actual) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
      b.disabled = num > actual && !abierto;
      var cab = b.querySelector('.paso__n');
      while (cab.firstChild) cab.removeChild(cab.firstChild);
      if (hecho && window.BR && BR.icono) cab.appendChild(BR.icono('ok', 'ico ico--sm'));
      else cab.appendChild(document.createTextNode(String(num)));
      b.querySelector('.paso__tx span').textContent = (notas && notas[i]) || '';
    });
  };

  PASOS.alClicar = function (fn) {
    G.fn = fn;
  };
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#pasos .paso');
    if (b && !b.disabled && G.fn) G.fn(Number(b.getAttribute('data-pas')));
  });

  PASOS.archivo = function (nombre) {
    var c = document.getElementById('cab-arxiu'),
      t = document.getElementById('cab-arxiu-nom');
    if (!c || !t) return;
    t.textContent = nombre || '';
    c.classList.toggle('oculto', !nombre);
  };
  PASOS.titulo = function (texto) {
    var h = document.getElementById('cab-titol');
    if (h && texto) h.textContent = texto;
  };

  window.PASOS = PASOS;
})();
