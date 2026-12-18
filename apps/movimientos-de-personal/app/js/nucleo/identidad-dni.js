/**
 * App.identidadDni — el último paso del DNI/NIE de la persona: decidir si un número que empieza por 2 (o 0, 1, X, Y,
 * Z contra su nacionalidad) es un DNI o un NIE (App.dniONie). Solo se fía de una nacionalidad en firme (sin nota);
 * las demás lecturas de los papeles sirven para ver si otro papel trae la «Z». Lo que no se puede decidir va a
 * revisar y no se cambia. Funciones puras sobre el resultado de App.identidad.
 */
(function (raiz) {
  'use strict';

  const { dniONie, nacionalidades } = raiz.App;
  const { DUDA, NOTA } = dniONie;

  const ESPANOLA = nacionalidades.deCodigo('ESP');

  /** Si la persona es española: true o false si consta en firme (sin nota que lo ponga en duda), null si no se sabe. */
  function esEspanola(nacionalidad) {
    if (!nacionalidad?.valor || nacionalidad.nota) return null;
    return nacionalidad.valor === ESPANOLA;
  }

  /** Los números de documento que traen los papeles, con cualquier inicial. */
  const lecturasDe = (paginas) =>
    paginas.flatMap((pagina) => [...(pagina.cotejo?.documentos ?? []), pagina.visual?.dni].filter(Boolean));

  /** Corrige el DNI/NIE elegido (`datos.dni`) según la nacionalidad: cambia el número solo si es un NIE en firme. */
  function aplicar(datos, paginas) {
    const dni = datos.dni;
    if (!dni?.valor) return;
    const decision = dniONie.decidir(
      dni.valor,
      { espanola: esEspanola(datos.nacionalidad) },
      lecturasDe(paginas),
    );
    if (decision.duda === DUDA.NINGUNA && decision.verde) return;
    dni.valor = decision.numero;
    if (decision.verde) {
      dni.nota = '';
      return;
    }
    dni.nota = NOTA[decision.duda];
    dni.fija = true;
  }

  raiz.App.identidadDni = { aplicar };
})(typeof window !== 'undefined' ? window : globalThis);
