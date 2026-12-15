/**
 * Kit.formularios — campos y botones sueltos (sin <label> visible) con nombre accesible para los lectores de pantalla.
 * Necesita Kit.pantalla (para crear los elementos).
 */
(function (raiz) {
  'use strict';

  /**
   * Campo de texto con tope de letras. `alEscribir` recibe el texto cada vez que cambia.
   * @param {{valor?: string, etiqueta: string, maxLetras: number, clase?: string, alEscribir?: (texto: string) => void}} datos
   */
  function campoTexto({ valor = '', etiqueta, maxLetras, clase = '', alEscribir }) {
    const campo = raiz.Kit.pantalla.crear('input', clase);
    campo.type = 'text';
    campo.value = valor;
    campo.maxLength = maxLetras;
    campo.setAttribute('aria-label', etiqueta);
    if (alEscribir) campo.addEventListener('input', () => alEscribir(campo.value));
    return campo;
  }

  /**
   * Botón que no envía formularios. `etiqueta` es el nombre completo para lectores de pantalla («Quitar el
   * primero 2»); debe empezar por el texto visible.
   * @param {{texto: string, etiqueta: string, alPulsar: () => void, clase?: string}} datos
   */
  function boton({ texto, etiqueta, alPulsar, clase = 'btn discreto' }) {
    const elemento = raiz.Kit.pantalla.crear('button', clase, texto);
    elemento.type = 'button';
    elemento.setAttribute('aria-label', etiqueta);
    elemento.addEventListener('click', alPulsar);
    return elemento;
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.formularios = { campoTexto, boton };
})(typeof window !== 'undefined' ? window : globalThis);
