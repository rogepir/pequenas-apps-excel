/**
 * Kit.interfaz — piezas de pantalla que se repiten en las apps: tarjetas de cifra, cuadros de informe,
 * desplegables y el aviso de datos guardados dañados. Todo el texto va como texto, nunca como HTML.
 * Necesita Kit.pantalla y Kit.dinero.
 */
(function (raiz) {
  'use strict';

  /** Una tarjeta de cifra: título pequeño y valor grande (`destacado` la resalta). */
  function kpi(titulo, valor, destacado = false) {
    const { crear } = raiz.Kit.pantalla;
    const tarjeta = crear('div', destacado ? 'kpi destacado' : 'kpi');
    tarjeta.append(crear('span', '', titulo), crear('strong', '', String(valor)));
    return tarjeta;
  }

  /** 12345,5 → «12.345,50 €». */
  function euros(importe) {
    return raiz.Kit.pantalla.formato.euros.format(importe);
  }

  /** 1.234 céntimos → «12,34 €». */
  function eurosDeCentimos(centimos) {
    return euros(raiz.Kit.dinero.aEuros(centimos));
  }

  /** 12345,5 → «12.345,5» (hasta tres decimales, sin símbolo). */
  function numero(valor) {
    return raiz.Kit.pantalla.formato.numero.format(valor);
  }

  /** Cuadro «esto es lo que he leído»: un título y una lista de frases. Lo deja visible. */
  function informe(contenedor, titulo, frases) {
    const { crear, rellenar } = raiz.Kit.pantalla;
    const lista = crear('ul', 'informe-lista');
    lista.append(...frases.map((frase) => crear('li', '', frase)));
    rellenar(contenedor, [crear('p', 'informe-titulo', titulo), lista]);
    contenedor.classList.remove('oculto');
  }

  /** El mismo cuadro, pero para un archivo que no sirve: solo el mensaje de error. */
  function informeDeError(contenedor, mensaje) {
    raiz.Kit.pantalla.rellenar(contenedor, [raiz.Kit.pantalla.crear('p', 'informe-error', mensaje)]);
    contenedor.classList.remove('oculto');
  }

  /**
   * Rellena un desplegable. `opciones`: [{ valor, texto }]; `elegido`: el valor que queda seleccionado.
   * @returns {HTMLSelectElement} el mismo desplegable
   */
  function rellenarDesplegable(selector, opciones, elegido) {
    const { crear, rellenar } = raiz.Kit.pantalla;
    rellenar(
      selector,
      opciones.map(({ valor, texto }) => {
        const opcion = crear('option', '', texto);
        opcion.value = valor;
        opcion.selected = valor === elegido;
        return opcion;
      }),
    );
    return selector;
  }

  /** Un desplegable nuevo con nombre accesible; `alCambiar` recibe el valor elegido. */
  function desplegable({ etiqueta, opciones, valor, alCambiar }) {
    const selector = raiz.Kit.pantalla.crear('select');
    selector.setAttribute('aria-label', etiqueta);
    rellenarDesplegable(selector, opciones, valor);
    selector.addEventListener('change', () => alCambiar(selector.value));
    return selector;
  }

  /**
   * Frase de aviso (o '') si algo guardado en el navegador estaba roto o no valía y se ha ignorado.
   * @param {{clave: string, nombre: string, esValido: (guardado: *) => boolean}[]} guardados
   *   esValido recibe lo guardado (nunca null: si no hay nada, no hay nada que avisar)
   */
  function avisoDeDatosGuardados(guardados) {
    const { almacen, avisoDeDatosInvalidos } = raiz.Kit.pantalla;
    const ignorados = guardados.filter(({ clave, esValido }) => {
      if (almacen.estaRoto(clave)) return true;
      const guardado = almacen.leer(clave);
      return guardado !== null && !esValido(guardado);
    });
    return avisoDeDatosInvalidos(ignorados.map(({ nombre }) => nombre));
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.interfaz = {
    kpi,
    euros,
    eurosDeCentimos,
    numero,
    informe,
    informeDeError,
    rellenarDesplegable,
    desplegable,
    avisoDeDatosGuardados,
  };
})(typeof window !== 'undefined' ? window : globalThis);
