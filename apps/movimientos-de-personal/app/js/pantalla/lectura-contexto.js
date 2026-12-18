/**
 * App.pantalla.lecturaContexto — lo que una lectura puede decir y pedir a la fila de su página (la frase de estado,
 * el avance) y la frase que se queda en la fila de una foto leída (no se reconoce, o qué rescates hizo falta).
 * No lee nada: lo usa lectura.js al leer cada página.
 */
(function (raiz) {
  'use strict';

  const { clasificador } = raiz.App;
  const { lecturaFilas, lecturaPagina, lecturaTanda } = raiz.App.pantalla;

  const NOTA_DE_RESCATE = Object.freeze({
    [lecturaPagina.RESCATE.MRZ]: 'Se ha releído la zona de lectura (MRZ) ampliada.',
    [lecturaPagina.RESCATE.FRANJAS]: 'Se ha releído la página por franjas.',
    [lecturaPagina.RESCATE.HOJA]: 'La hoja traía varios documentos: se ha leído cada uno por separado.',
  });
  const NO_SE_RECONOCE =
    'No se reconoce el documento: prueba con una foto más cercana, recta y con buena luz.';

  const FRASE_OMITIDA = 'Página digital sin datos que interesen: no hace falta leerla.';

  /** La frase que se queda en la fila de una foto leída: no se reconoce, o qué rescates hizo falta aplicar. */
  const fraseDeLectura = (pagina) =>
    pagina.tipo === clasificador.TIPO.OTRO
      ? NO_SE_RECONOCE
      : pagina.rescates.map((r) => NOTA_DE_RESCATE[r]).join(' ');

  /** Lo que la lectura de una página puede decir y pedir a su fila. */
  function contextoDe(pagina) {
    return {
      decir: (mensaje) => {
        if (pagina.cancelada) return;
        pagina.mensaje = mensaje;
        lecturaFilas.pintar(pagina);
        lecturaTanda.avanzar({ texto: pagina.nombre, actual: 0 });
      },
      avanzar: (avance) => {
        pagina.elementos.progreso.value = avance;
        lecturaTanda.avanzar({ actual: avance });
      },
      cancelada: () => pagina.cancelada,
    };
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaContexto = { FRASE_OMITIDA, fraseDeLectura, contextoDe };
})(typeof window !== 'undefined' ? window : globalThis);
