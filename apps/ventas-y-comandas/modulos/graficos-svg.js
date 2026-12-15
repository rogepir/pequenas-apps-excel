/* =====================================================================
   GRÁFICOS en pantalla (SVG, sin librerías ni red).
   GRAF.barras(cont, titulo, etiquetas, series, formato) · GRAF.lineas(cont, titulo, etiquetas, series, formato)
   series = [{nombre, color: 'var(--resultado)', valores: [..]}]. Todo el texto va con textContent.
   ===================================================================== */
(function () {
  'use strict';

  var GRAF = {};
  var NS = ['http:', '', 'www.w3.org', '2000', 'svg'].join('/'); // espacio de nombres SVG (no es una dirección que se visite)
  function s(tag, attrs, texto) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      n.setAttribute(k, String(attrs[k]));
    });
    if (texto !== undefined) n.textContent = texto;
    return n;
  }
  var uid = 0;
  /* El color NO es lo único que distingue una serie (WCAG 1.4.1): la 1.ª va lisa, la 2.ª con rayas y la 3.ª con puntos.
     Devuelve el valor de «fill» (el color, o url(#trama) con la trama creada dentro de svg). */
  function relleno(svg, color, idx) {
    if (!idx) return color;
    var id = 'graf-trama-' + ++uid,
      p = s('pattern', { id: id, width: 6, height: 6, patternUnits: 'userSpaceOnUse' });
    p.appendChild(s('rect', { width: 6, height: 6, fill: color }));
    if (idx === 1) {
      p.setAttribute('patternTransform', 'rotate(45)');
      p.appendChild(s('rect', { width: 2.5, height: 6, fill: 'var(--blanco)' }));
    } else p.appendChild(s('circle', { cx: 3, cy: 3, r: 1.2, fill: 'var(--blanco)' }));
    var defs = s('defs');
    defs.appendChild(p);
    svg.appendChild(defs);
    return 'url(#' + id + ')';
  }
  function bonito(max) {
    // tope "redondo" del eje
    if (max <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(max))),
      f = max / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }

  /* MR-06 · Etiqueta al final de cada serie (en lugar de una leyenda aparte): el nombre va junto al final de la serie, con su misma muestra (color + trama o trazo),
     así en papel monocromo se sabe qué es cada una sin buscar en una leyenda. Solo con 2 o más series. El tamaño del SVG (viewBox) no cambia: solo el margen derecho. */
  var ANCHO_LETRA = 6.2,
    SEPARACION = 14; // px de un carácter a 11 px de letra, y alto mínimo entre dos etiquetas
  function margenDerecho(series) {
    if (series.length < 2) return 16;
    return Math.min(
      150,
      24 +
        16 +
        Math.ceil(
          ANCHO_LETRA *
            Math.max.apply(
              null,
              series.map(function (x) {
                return x.nombre.length;
              }),
            ),
        ),
    );
  }
  function etiquetasFinales(svg, g, series, tipo) {
    var puestas = series
        .map(function (x, si) {
          return { si: si, y: g.finales[si] === undefined ? g.ms + g.alto : g.finales[si] };
        })
        .sort(function (a, b) {
          return a.y - b.y;
        }),
      previa = -Infinity;
    puestas.forEach(function (e) {
      e.y = Math.max(e.y, previa + SEPARACION);
      previa = e.y;
    }); // si dos series acaban casi a la misma altura, la segunda baja lo justo para no pisarse
    var tope = g.ms + g.alto,
      sobra = previa - tope;
    if (sobra > 0)
      puestas.forEach(function (e) {
        e.y -= sobra;
      });
    puestas.forEach(function (e) {
      var x = series[e.si],
        x0 = g.mi + g.ancho + 10;
      if (tipo === 'lineas')
        svg.appendChild(
          s('line', {
            x1: x0,
            x2: x0 + 14,
            y1: e.y,
            y2: e.y,
            stroke: x.color,
            'stroke-width': 2.5,
            'stroke-dasharray': e.si ? '6 3' : 'none',
          }),
        );
      else
        svg.appendChild(
          s('rect', {
            x: x0 + 2,
            y: e.y - 6,
            width: 12,
            height: 12,
            rx: 2,
            fill: relleno(svg, x.color, e.si),
            stroke: x.color,
            'stroke-width': 1,
          }),
        );
      svg.appendChild(
        s(
          'text',
          { x: x0 + 20, y: e.y + 4, 'font-size': 11, 'font-weight': 700, fill: 'var(--tinta-900)' },
          x.nombre,
        ),
      );
    });
  }

  function base(cont, titulo, etiquetas, series, formato, dibuja, tipo) {
    BR.vaciar(cont);
    var W = 760,
      H = 300,
      mi = 64,
      md = margenDerecho(series),
      ms = 16,
      mb = 44,
      ancho = W - mi - md,
      alto = H - ms - mb;
    var todos = [].concat.apply(
        [],
        series.map(function (x) {
          return x.valores;
        }),
      ),
      max = bonito(Math.max.apply(null, todos.concat([0])));
    var svg = s('svg', {
      viewBox: '0 0 ' + W + ' ' + H,
      role: 'img',
      'aria-label': titulo + '. Les xifres exactes són a la taula de sota.',
      class: 'grafico-svg',
    });
    for (var i = 0; i <= 4; i++) {
      // rejilla y eje Y
      var y = ms + alto - (alto * i) / 4;
      svg.appendChild(
        s('line', { x1: mi, x2: W - md, y1: y, y2: y, stroke: 'var(--linea)', 'stroke-width': 1 }),
      );
      svg.appendChild(
        s(
          'text',
          { x: mi - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--tinta-500)' },
          formato((max * i) / 4),
        ),
      );
    }
    var paso = ancho / Math.max(1, etiquetas.length);
    etiquetas.forEach(function (e, k) {
      svg.appendChild(
        s(
          'text',
          {
            x: mi + paso * (k + 0.5),
            y: H - mb + 16,
            'text-anchor': 'middle',
            'font-size': 11,
            fill: 'var(--tinta-900)',
          },
          e,
        ),
      );
    });
    var g = { mi: mi, ms: ms, ancho: ancho, alto: alto, paso: paso, max: max, H: H, mb: mb, finales: [] }; // g.finales[si] = altura (y) donde acaba la serie: la rellena `dibuja`
    dibuja(svg, g);
    if (series.length > 1) etiquetasFinales(svg, g, series, tipo);
    cont.appendChild(BR.el('div', { class: 'grafico' }, BR.el('h3', { text: titulo }), svg));
  }

  GRAF.barras = function (cont, titulo, etiquetas, series, formato) {
    formato = formato || String;
    base(
      cont,
      titulo,
      etiquetas,
      series,
      formato,
      function (svg, g) {
        var n = series.length,
          bw = Math.min(46, (g.paso * 0.7) / n);
        series.forEach(function (x, si) {
          var fill = relleno(svg, x.color, si);
          x.valores.forEach(function (v, k) {
            var h = (g.alto * v) / g.max,
              xx = g.mi + g.paso * (k + 0.5) - (bw * n) / 2 + bw * si,
              yy = g.ms + g.alto - h;
            svg.appendChild(
              s('rect', {
                x: xx,
                y: yy,
                width: bw - 2,
                height: Math.max(h, 0),
                fill: fill,
                stroke: x.color,
                'stroke-width': 1,
                rx: 2,
              }),
            );
            svg.appendChild(
              s(
                'text',
                {
                  x: xx + bw / 2 - 1,
                  y: yy - 4,
                  'text-anchor': 'middle',
                  'font-size': 10,
                  fill: 'var(--tinta-900)',
                },
                formato(v),
              ),
            );
            if (k === x.valores.length - 1) g.finales[si] = yy; // MR-06
          });
        });
      },
      'barras',
    );
  };
  GRAF.lineas = function (cont, titulo, etiquetas, series, formato) {
    formato = formato || String;
    base(
      cont,
      titulo,
      etiquetas,
      series,
      formato,
      function (svg, g) {
        series.forEach(function (x, si) {
          var pts = x.valores.map(function (v, k) {
            return [g.mi + g.paso * (k + 0.5), g.ms + g.alto - (g.alto * v) / g.max];
          });
          svg.appendChild(
            s('polyline', {
              points: pts
                .map(function (p) {
                  return p.join(',');
                })
                .join(' '),
              fill: 'none',
              stroke: x.color,
              'stroke-width': 2.5,
              'stroke-dasharray': si ? '6 3' : 'none',
            }),
          );
          g.finales[si] = pts.length ? pts[pts.length - 1][1] : g.ms + g.alto; // MR-06
          pts.forEach(function (p, k) {
            svg.appendChild(
              si
                ? s('rect', { x: p[0] - 4, y: p[1] - 4, width: 8, height: 8, fill: x.color })
                : s('circle', { cx: p[0], cy: p[1], r: 4, fill: x.color }),
            );
            svg.appendChild(
              s(
                'text',
                { x: p[0], y: p[1] - 9, 'text-anchor': 'middle', 'font-size': 10, fill: 'var(--tinta-900)' },
                formato(x.valores[k]),
              ),
            );
          });
        });
      },
      'lineas',
    );
  };

  window.GRAF = GRAF;
})();
