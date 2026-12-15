/**
 * App.pantalla.lecturaZona — la zona de «Rellenar desde fotos»: soltar o elegir archivos y la lista de casos del
 * botón de demo (los textos de js/datos-demo-casos.js). Solo recoge lo que la persona da; lo que se hace con
 * ello lo decide lectura.js.
 */
(function (raiz) {
  'use strict';

  const { porId } = raiz.Kit.pantalla;
  const { ayudas } = raiz.App.pantalla;

  /** Conecta la zona de arrastre y el selector de archivos: cada tanda de archivos llega a `alAnadir`. */
  function configurarZona(alAnadir) {
    const zona = porId('lectura-zona');
    const seleccion = porId('lectura-archivos');
    seleccion.addEventListener('change', () => {
      alAnadir([...seleccion.files]);
      seleccion.value = '';
    });
    for (const tipo of ['dragenter', 'dragover']) {
      zona.addEventListener(tipo, (evento) => {
        evento.preventDefault();
        zona.classList.add('activa');
      });
    }
    for (const tipo of ['dragleave', 'drop']) {
      zona.addEventListener(tipo, (evento) => {
        evento.preventDefault();
        zona.classList.remove('activa');
      });
    }
    zona.addEventListener('drop', (evento) => alAnadir([...evento.dataTransfer.files]));
  }

  /** Rellena la lista de casos de demo y conecta su botón. */
  function configurarDemo(alProbar) {
    const selector = porId('lectura-caso');
    selector.replaceChildren(
      ...raiz.App.casosDemo.map((caso) => ayudas.crearOpcion(caso.caso, caso.descripcion)),
    );
    porId('lectura-demo').addEventListener('click', alProbar);
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaZona = { configurarZona, configurarDemo };
})(typeof window !== 'undefined' ? window : globalThis);
