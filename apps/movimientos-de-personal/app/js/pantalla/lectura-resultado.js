/**
 * App.pantalla.lecturaResultado — lo que se hace con lo leído: junta las páginas leídas (App.lecturaCombinada),
 * lo escribe en el formulario marcado como «leído del documento», cuenta qué ha pasado, enseña los avisos y
 * pone junto a cada dato el recorte de la foto de donde salió. No lee nada: lo hace lectura.js con las páginas.
 */
(function (raiz) {
  'use strict';

  const { porId, crear, rellenar } = raiz.Kit.pantalla;
  const { lecturaCombinada } = raiz.App;
  const { lecturaOrigen, ayudas } = raiz.App.pantalla;

  const PREFIJO_AVISO = Object.freeze({
    [lecturaCombinada.NIVEL.ROJO]: 'Atención: ',
    [lecturaCombinada.NIVEL.AMBAR]: 'Revisa: ',
    [lecturaCombinada.NIVEL.INFO]: 'Nota: ',
  });
  const NADA = 'No se ha rellenado ningún dato con estas fotos.';

  let turnoDeOrigenes = 0; // cada lectura nueva deja sin valor los recortes que aún se estaban dibujando

  const faltanteComoElemento = ({ texto }) => crear('li', 'aviso-info', `Falta: ${texto}.`);

  const avisoComoElemento = ({ nivel, texto }) =>
    crear('li', `aviso-${nivel}`, `${PREFIJO_AVISO[nivel]}${texto}`);

  /** Las frases que resumen lo que ha pasado al escribir la lectura en el formulario. */
  function resumen(fotos, { rellenados, respetados }) {
    const frases =
      rellenados.length > 0
        ? [
            `Se han leído ${rellenados.length} datos de ${fotos} foto(s), marcados «leído del documento».`,
            'Revísalos antes de descargar el Excel: la lectura puede equivocarse.',
          ]
        : [NADA];
    if (respetados.length > 0)
      frases.push(`Se han respetado ${respetados.length} datos que ya habías escrito.`);
    return frases.join(' ');
  }

  /** Pone junto a cada dato leído el recorte de donde salió; sin recortes, la lectura sigue valiendo. */
  async function mostrarOrigenes(listas, origenes, rellenados, formulario) {
    const turno = ++turnoDeOrigenes;
    try {
      const mostrados = await lecturaOrigen.calcular(listas, origenes, rellenados);
      if (turno === turnoDeOrigenes) formulario.ponerOrigenes(mostrados);
    } catch {
      // los recortes son un apoyo: si no se pueden dibujar, el dato sigue marcado como «leído del documento»
    }
  }

  /** Deja sin efecto los recortes que se estén dibujando (al quitar las fotos). */
  function olvidarOrigenes() {
    turnoDeOrigenes += 1;
  }

  /**
   * Junta lo leído en las páginas listas y lo escribe en el formulario de Alta.
   * @param {object[]} listas  las páginas ya leídas (con `lectura`, `imagen`, `ubicacion` y `nombre`)
   * @param {object} formulario  el de Alta (App.pantalla.formulario)
   */
  function aplicar(listas, formulario) {
    const avisos = porId('lectura-avisos');
    const faltan = porId('lectura-faltan');
    if (listas.length === 0) {
      rellenar(avisos, []);
      rellenar(faltan, []);
      return;
    }
    const lectura = lecturaCombinada.combinar(
      listas.map((pagina) => pagina.lectura),
      ayudas.hoy(),
    );
    // Con papeles de personas distintas se quita lo que una lectura anterior había puesto: sería de una sola de ellas.
    if (lectura.mezcla) formulario.vaciarLeidos();
    const escrito = formulario.leer(lectura.valores, lectura.notas);
    ayudas.decir(porId('lectura-mensaje'), resumen(listas.length, escrito));
    const lista = crear('ul', 'informe-lista');
    lista.append(...lectura.avisos.map(avisoComoElemento));
    rellenar(avisos, lectura.avisos.length > 0 ? [lista] : []);
    const faltantes = crear('ul', 'informe-lista');
    faltantes.append(...lectura.faltantes.map(faltanteComoElemento));
    rellenar(faltan, lectura.faltantes.length > 0 ? [faltantes] : []);
    mostrarOrigenes(listas, lectura.origenes, escrito.rellenados, formulario);
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaResultado = { aplicar, olvidarOrigenes };
})(typeof window !== 'undefined' ? window : globalThis);
