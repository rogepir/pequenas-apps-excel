/**
 * App.pantalla.lecturaTanda — el avance de toda la tanda de lectura y la cola en la que se leen las páginas de una
 * en una. Cada vez que se cancela o se quitan las fotos empieza una «generación» nueva: lo que siga en marcha de
 * la anterior ya no cuenta en la barra. No sabe qué se lee: lo piden lectura.js y la barra la pinta lectura-filas.js.
 */
(function (raiz) {
  'use strict';

  const { lecturaFilas } = raiz.App.pantalla;

  const TANDA_VACIA = Object.freeze({ hechas: 0, total: 0, actual: 0, texto: '' });

  let tanda = { ...TANDA_VACIA };
  let generacion = 0;
  let cola = Promise.resolve(); // no se reinicia: así el motor nunca lee dos páginas a la vez

  /** Cambia el avance (`hechas`, `total`, `actual` de la página en curso, `texto` de lo que se lee) y lo pinta. */
  function avanzar(cambios) {
    Object.assign(tanda, cambios);
    lecturaFilas.pintarTanda(tanda);
  }

  /** Una página (o un archivo que falló) ha terminado; si la tanda es de antes de cancelar, no cuenta. */
  function terminar(deGeneracion) {
    if (deGeneracion === generacion) avanzar({ hechas: tanda.hechas + 1, actual: 0 });
  }

  /** Un PDF reparte su fila en `paginas` filas: la tanda cuenta una más por cada una (menos la que ya contaba). */
  function sumarPaginas(paginas, deGeneracion) {
    if (deGeneracion === generacion) avanzar({ total: tanda.total + paginas });
  }

  /** Apunta en la cola un trabajo `(generación) => Promise` y cuenta su página en la tanda. */
  function encolar(trabajo) {
    const deGeneracion = generacion;
    avanzar({ total: tanda.total + 1 });
    cola = cola.then(() => trabajo(deGeneracion));
  }

  /** Empieza una tanda nueva (al cancelar o quitar las fotos). */
  function reiniciar() {
    generacion += 1;
    tanda = { ...TANDA_VACIA };
    lecturaFilas.pintarTanda(tanda);
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaTanda = { avanzar, terminar, sumarPaginas, encolar, reiniciar };
})(typeof window !== 'undefined' ? window : globalThis);
