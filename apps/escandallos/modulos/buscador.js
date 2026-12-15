/* =====================================================================
   BUSCADOR: campo de texto con lista desplegable (↑↓ para moverse, Enter para elegir, Esc para cerrar).
   BUSCADOR.crear(input, lista, alElegir) -> {mostrar(items, cabecera, vacio), corto(texto), cerrar(), abierto()}
   items = [{izq, dcha, valor, aviso}] — todo se pinta con textContent.
   E-03 · el campo no se queda mudo: con 1 letra la lista dice qué falta (corto), y lo que dice la lista (cuántos resultados, «Sense resultats»)
   se repite en un <span role="status"> oculto a la vista y que los lectores de pantalla sí anuncian (el <li> de la cabecera es role=presentation y no se anuncia).
   ===================================================================== */
(function () {
  'use strict';

  var BUSCADOR = {},
    contador = 0;
  BUSCADOR.MINIMO = 2; // letras para buscar

  BUSCADOR.crear = function (input, lista, alElegir) {
    var items = [],
      opciones = [],
      activo = -1,
      id = 'bus' + ++contador;
    lista.setAttribute('role', 'listbox');
    lista.id = lista.id || id + '-lista';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-controls', lista.id);
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-autocomplete', 'list');
    var estado = BR.el('span', { class: 'solo-lector', role: 'status' });
    input.parentNode.insertBefore(estado, lista);

    function abierto() {
      return !lista.classList.contains('oculto');
    }
    function cerrar() {
      lista.classList.add('oculto');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      activo = -1;
      estado.textContent = '';
    }
    /* Se recorre `opciones` (solo las filas elegibles), NO lista.children: la cabecera y el «Sense resultats»
       también son <li>, y al contarlos se resaltaba una fila y Enter añadía la siguiente. */
    function resaltar(i) {
      activo = i;
      opciones.forEach(function (li, k) {
        li.setAttribute('aria-selected', k === i ? 'true' : 'false');
      });
      if (i >= 0 && opciones[i]) {
        input.setAttribute('aria-activedescendant', opciones[i].id);
        opciones[i].scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }
    function elegir(i) {
      if (i >= 0 && items[i]) {
        cerrar();
        alElegir(items[i].valor);
      }
    }

    function mostrar(nuevos, cabecera, vacio) {
      items = nuevos;
      opciones = [];
      BR.vaciar(lista);
      if (cabecera)
        lista.appendChild(BR.el('li', { class: 'desplegable__cab', role: 'presentation', text: cabecera }));
      if (!nuevos.length)
        lista.appendChild(
          BR.el('li', {
            class: 'desplegable__vacio',
            role: 'presentation',
            text: vacio || 'Sense resultats',
          }),
        );
      nuevos.forEach(function (it, i) {
        var li = BR.el(
          'li',
          { class: 'desplegable__item', role: 'option', id: id + '-o' + i, 'aria-selected': 'false' },
          BR.el('span', { class: 'desplegable__izq', text: it.izq }),
          BR.el('span', {
            class: 'desplegable__dcha' + (it.aviso ? ' desplegable__dcha--aviso' : ''),
            text: it.dcha || '',
          }),
        );
        li.addEventListener('mousedown', function (ev) {
          ev.preventDefault();
          elegir(i);
        }); // mousedown: antes de que el campo pierda el foco
        lista.appendChild(li);
        opciones.push(li);
      });
      lista.classList.remove('oculto');
      input.setAttribute('aria-expanded', 'true');
      resaltar(nuevos.length ? 0 : -1);
      estado.textContent = nuevos.length ? cabecera || '' : vacio || 'Sense resultats';
    }
    // Con menos letras de las que hacen falta: vacío -> se cierra; 1 letra -> la lista dice qué falta. Devuelve true si el texto es corto (no hay que buscar).
    function corto(texto) {
      var n = String(texto).trim().length;
      if (n >= BUSCADOR.MINIMO) return false;
      if (!n) {
        cerrar();
        return true;
      }
      var msg = 'Escriu almenys ' + BUSCADOR.MINIMO + ' lletres';
      items = [];
      opciones = [];
      BR.vaciar(lista);
      lista.appendChild(BR.el('li', { class: 'desplegable__cab', role: 'presentation', text: msg }));
      lista.classList.remove('oculto');
      input.setAttribute('aria-expanded', 'true');
      resaltar(-1);
      estado.textContent = msg;
      return true;
    }

    input.addEventListener('keydown', function (ev) {
      if (!abierto()) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        resaltar(Math.min(items.length - 1, activo + 1));
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        resaltar(Math.max(0, activo - 1));
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        elegir(activo);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        cerrar();
      }
    });
    input.addEventListener('blur', function () {
      setTimeout(cerrar, 120);
    });
    return { mostrar: mostrar, corto: corto, cerrar: cerrar, abierto: abierto };
  };

  window.BUSCADOR = BUSCADOR;
})();
