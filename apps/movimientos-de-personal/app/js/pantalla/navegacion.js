/**
 * App.pantalla.navegacion — las cuatro pestañas (Alta, Finiquito, Movimientos, Trabajadores guardados):
 * enseña una sección y esconde las demás.
 */
(function (raiz) {
  'use strict';

  const VISTA_INICIAL = 'alta';

  function mostrar(vista) {
    for (const seccion of document.querySelectorAll('.vista')) {
      seccion.classList.toggle('oculto', seccion.id !== `vista-${vista}`);
    }
    for (const pestana of document.querySelectorAll('.pestana')) {
      if (pestana.dataset.vista === vista) pestana.setAttribute('aria-current', 'page');
      else pestana.removeAttribute('aria-current');
    }
  }

  function iniciar() {
    for (const pestana of document.querySelectorAll('.pestana')) {
      pestana.addEventListener('click', () => mostrar(pestana.dataset.vista));
    }
    mostrar(VISTA_INICIAL);
  }

  raiz.App.pantalla.navegacion = { iniciar, mostrar };
})(typeof window !== 'undefined' ? window : globalThis);
