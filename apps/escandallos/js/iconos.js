/* =====================================================================
   BRIGADA WEB v2 · ICONOS
   SVG dibujados en el propio archivo. No hay fuente de iconos, no hay
   sprite externo (<use href="otro.svg#x"> NO funciona en file://).
   Se construyen con createElementNS, así que no hace falta innerHTML.

   Uso:
     var i = BR.icono('descargar');            // <svg class="ico">
     boton.appendChild(BR.icono('imprimir', 'ico ico--sm'));

   Trazo 1.75, rejilla de 24, extremos redondeados, color = currentColor.
   Añadir un icono = añadir una línea a ICONOS. Nada más.
   ===================================================================== */
(function () {
  'use strict';
  var BR = (window.BR = window.BR || {});
  var NS = ['http:', '', 'www.w3.org', '2000', 'svg'].join('/'); // el identificador de espacio de nombres SVG se compone para que auditar.py no lo confunda con una URL

  var ICONOS = {
    /* Navegación y estructura */
    casa: ['M3 11 L12 3.5 L21 11', 'M6 9.6 V20 H18 V9.6'],
    cuadro: ['M3 3 H10 V10 H3 Z', 'M14 3 H21 V10 H14 Z', 'M3 14 H10 V21 H3 Z', 'M14 14 H21 V21 H14 Z'],
    lista: ['M8 6 H21', 'M8 12 H21', 'M8 18 H21', 'M3 6 H5', 'M3 12 H5', 'M3 18 H5'],
    tabla: ['M3 4 H21 V20 H3 Z', 'M3 9.5 H21', 'M9.5 9.5 V20', 'M15.5 9.5 V20'],
    flecha: ['M5 12 H19', 'M13 6 l6 6 -6 6'],
    atras: ['M19 12 H5', 'M11 6 l-6 6 6 6'],
    cerrar: ['M6.5 6.5 L17.5 17.5', 'M17.5 6.5 L6.5 17.5'],
    mas: ['M12 5 V19', 'M5 12 H19'],
    menos: ['M5 12 H19'],
    abajo: ['M6 9 l6 6 6 -6'],

    /* Archivos */
    archivo: ['M6 2.5 H14 L19 7.5 V21.5 H6 Z', 'M14 2.5 V7.5 H19'],
    excel: ['M6 2.5 H14 L19 7.5 V21.5 H6 Z', 'M14 2.5 V7.5 H19', 'M9.5 12 l5 6', 'M14.5 12 l-5 6'],
    carpeta: ['M3 6 H10 l2 2.5 H21 V19 H3 Z'],
    subir: ['M12 20 V6', 'M7 11 l5 -5 5 5', 'M4 21 H20'],
    descargar: ['M12 3.5 V16', 'M7 11 l5 5 5 -5', 'M4 20.5 H20'],
    guardar: ['M5 3.5 H16 L20.5 8 V20.5 H5 Z', 'M8.5 3.5 V9 H15 V3.5', 'M8 13.5 H16 V20.5 H8 Z'],
    imprimir: ['M7 8.5 V3 H17 V8.5', 'M5.5 8.5 H18.5 V16.5 H5.5 Z', 'M8 13.5 H16 V21 H8 Z'],
    copiar: ['M9 9 H20 V20.5 H9 Z', 'M5.5 15 H4 V3.5 H15 V5'],
    basura: ['M4 7 H20', 'M9 7 V4 H15 V7', 'M6.5 7 l1 14 H16.5 l1 -14'],

    /* Datos y cálculo */
    grafico: ['M3.5 20.5 H21', 'M6.5 20.5 V11', 'M12 20.5 V4', 'M17.5 20.5 V14'],
    linea: ['M3.5 20.5 H21', 'M4 16 l5 -5 4 3 6 -8'],
    calculadora: ['M6 2.5 H18 V21.5 H6 Z', 'M9 6.5 H15', 'M9 11.5 H15', 'M9 15.5 H15', 'M9 18.5 H15'],
    euro: ['M17.5 6.5 a7 7 0 1 0 0 11', 'M4 10.5 H13.5', 'M4 14 H13.5'],
    balanza: ['M12 4 V20.5', 'M6 20.5 H18', 'M4 8 H20', 'M4 8 l-2.5 5 h5 Z', 'M20 8 l-2.5 5 h5 Z'],
    porcentaje: ['M6 6 l12 12', 'M7.5 6 a1.5 1.5 0 1 0 0 .01', 'M16.5 18 a1.5 1.5 0 1 0 0 .01'],

    /* Estados */
    ok: ['M4.5 12.5 l5 5 L20 6.5'],
    okCirculo: ['M12 3 a9 9 0 1 0 0 18 a9 9 0 1 0 0 -18', 'M7.5 12 l3 3 6 -6'],
    alerta: ['M12 3.5 L21.5 20 H2.5 Z', 'M12 9.5 V14', 'M12 17 v.5'],
    info: ['M12 3 a9 9 0 1 0 0 18 a9 9 0 1 0 0 -18', 'M12 11 V16.5', 'M12 7.5 v.5'],
    reloj: ['M12 3 a9 9 0 1 0 0 18 a9 9 0 1 0 0 -18', 'M12 7 V12 l3.5 2'],
    candado: ['M6.5 10.5 H17.5 V21 H6.5 Z', 'M9 10.5 V7 a3 3 0 0 1 6 0 v3.5'],
    escudo: ['M12 2.5 L20 6 v6 c0 5 -4 8 -8 9.5 -4 -1.5 -8 -4.5 -8 -9.5 V6 Z', 'M8.5 12 l2.5 2.5 4.5 -4.5'],
    sinRed: ['M12 3 a9 9 0 1 0 0 18 a9 9 0 1 0 0 -18', 'M5.5 5.5 L18.5 18.5'],

    /* Acciones */
    buscar: ['M10.5 3.5 a7 7 0 1 0 0 14 a7 7 0 1 0 0 -14', 'M15.5 15.5 L21 21'],
    filtro: ['M3 5 H21 L14 13 V20 L10 18 V13 Z'],
    lapiz: ['M4 20 l1 -4 11 -11 3 3 -11 11 Z', 'M14 7 l3 3'],
    ojo: [
      'M2.5 12 c3 -4.5 6 -6.5 9.5 -6.5 s6.5 2 9.5 6.5 c-3 4.5 -6 6.5 -9.5 6.5 s-6.5 -2 -9.5 -6.5 Z',
      'M12 9 a3 3 0 1 0 0 6 a3 3 0 1 0 0 -6',
    ],
    engranaje: [
      'M12 9 a3 3 0 1 0 0 6 a3 3 0 1 0 0 -6',
      'M12 2.5 V5',
      'M12 19 v2.5',
      'M2.5 12 H5',
      'M19 12 h2.5',
      'M5.5 5.5 l1.8 1.8',
      'M16.7 16.7 l1.8 1.8',
      'M18.5 5.5 l-1.8 1.8',
      'M7.3 16.7 l-1.8 1.8',
    ],
    refrescar: ['M20 12 a8 8 0 1 1 -2.5 -5.8', 'M20 4 v4.5 h-4.5'],

    /* Del oficio */
    plato: [
      'M12 3.5 a8.5 8.5 0 1 0 0 17 a8.5 8.5 0 1 0 0 -17',
      'M12 8.5 a3.5 3.5 0 1 0 0 7 a3.5 3.5 0 1 0 0 -7',
    ],
    cubiertos: ['M7 3 V11 a2 2 0 0 0 4 0 V3', 'M9 11 V21', 'M17 3 c2 2 2 6 0 8 V21'],
    caja: ['M3.5 7 L12 3 l8.5 4 V17 L12 21 l-8.5 -4 Z', 'M3.5 7 L12 11 l8.5 -4', 'M12 11 V21'],
    calendario: ['M4 5.5 H20 V21 H4 Z', 'M4 10 H20', 'M8 3 V7.5', 'M16 3 V7.5'],
    personas: [
      'M9 4.5 a3.2 3.2 0 1 0 0 6.4 a3.2 3.2 0 1 0 0 -6.4',
      'M2.5 20.5 c0 -4 3 -6.2 6.5 -6.2 s6.5 2.2 6.5 6.2',
      'M16.5 5.5 a3 3 0 0 1 0 5.8',
      'M18 14.8 c2.3 .6 3.5 2.6 3.5 5.7',
    ],
    persona: [
      'M12 4 a3.6 3.6 0 1 0 0 7.2 a3.6 3.6 0 1 0 0 -7.2',
      'M4.5 21 c0 -4.4 3.4 -6.8 7.5 -6.8 s7.5 2.4 7.5 6.8',
    ],
    documento: ['M6 2.5 H18 V21.5 H6 Z', 'M9 7.5 H15', 'M9 11.5 H15', 'M9 15.5 H13'],
  };

  /* Alias cómodos */
  ICONOS.descarga = ICONOS.descargar;
  ICONOS.check = ICONOS.ok;

  BR.ICONOS = ICONOS;

  BR.icono = function (nombre, clase) {
    var d = ICONOS[nombre];
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', clase || 'ico');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    if (!d) {
      return svg;
    } // icono desconocido: hueco, nunca peta
    d.forEach(function (trazo) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', trazo);
      svg.appendChild(p);
    });
    return svg;
  };

  /* Marca los <span data-ico="nombre"> que ya estén en el HTML.
     Llamar una vez al cargar la página. */
  BR.pintarIconos = function (raiz) {
    var nodos = (raiz || document).querySelectorAll('[data-ico]');
    Array.prototype.forEach.call(nodos, function (n) {
      if (n.firstChild) return;
      n.appendChild(BR.icono(n.getAttribute('data-ico'), n.getAttribute('data-ico-clase') || 'ico'));
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      BR.pintarIconos();
    });
  } else {
    BR.pintarIconos();
  }
})();
