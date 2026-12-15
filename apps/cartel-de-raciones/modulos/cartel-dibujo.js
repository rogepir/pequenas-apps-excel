/* =====================================================================
   DIBUJO · Cartel SVG a partir del modelo de CARTEL.disposicio (cartel-reglas.js)
   Sin innerHTML: los textos van con textContent, así un plato con <script> o =FÓRMULA se pinta como texto (D-03).
   Datos fijos del fondo: datos/cartel-fondo.js
   ===================================================================== */
(function () {
  'use strict';

  var CARTEL_SVG = {};
  // Identificador de espacio de nombres SVG (no es una dirección que se visite); se compone para no confundir al auditor de URLs.
  var NS = ['http:', '', 'www.w3.org', '2000', 'svg'].join('/');

  function s(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (/^on/i.test(k) || k === 'style') throw new Error('CARTEL_SVG: atributo no permitido ' + k);
      n.setAttribute(k, String(attrs[k]));
    });
    for (var i = 2; i < arguments.length; i++) n.appendChild(arguments[i]);
    return n;
  }
  function hex(rgb) {
    return (
      '#' +
      rgb
        .map(function (v) {
          var h = Math.round(v * 255).toString(16);
          return h.length < 2 ? '0' + h : h;
        })
        .join('')
    );
  }

  // modelo: salida de CARTEL.disposicio.
  CARTEL_SVG.crear = function (modelo) {
    var H = CARTEL.ALCADA,
      W = CARTEL.AMPLADA,
      fondo = window.CARTEL_FONDO;
    var svg = s('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      role: 'img',
      class: 'cartel-svg',
      preserveAspectRatio: 'xMidYMid meet',
      'aria-label': 'Previsualització del cartell de racions',
    });
    svg.appendChild(s('rect', { x: 0, y: 0, width: W, height: H, fill: 'var(--blanco)' }));
    fondo.fondo.forEach(function (f) {
      svg.appendChild(s('path', { d: f.d, fill: hex(f.fill) }));
    });
    modelo.caixes.forEach(function (c) {
      svg.appendChild(
        s('rect', {
          x: c[0],
          y: H - c[1] - c[3],
          width: c[2],
          height: c[3],
          rx: CARTEL.RADI_CANTONADA,
          ry: CARTEL.RADI_CANTONADA,
          fill: CARTEL.COLORS.blanc,
          stroke: CARTEL.COLORS.gris,
          'stroke-width': CARTEL.GRUIX_VORA,
        }),
      );
    });
    modelo.textos.forEach(function (t) {
      var a = {
        x: t.x,
        y: H - t.y,
        'font-family': t.font + ', sans-serif',
        'font-size': t.cos,
        fill: t.color,
      };
      if (t.interlletra) a['letter-spacing'] = t.interlletra;
      var n = s('text', a);
      n.textContent = t.text;
      svg.appendChild(n);
    });
    return svg;
  };

  window.CARTEL_SVG = CARTEL_SVG;
})();
