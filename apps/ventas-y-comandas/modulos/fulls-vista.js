/* =====================================================================
   HOJAS DE IMPRESIÓN (A4) de «Menús menjador»: cocina, comedor (una por hora) y bistec (viernes) — R-80 … R-86
   Cada hoja se dibuja en tamaño A4 real. Si no cabe, la letra se hace pequeña sola (y, si hace falta, el texto pasa a 2, 3 o 4 columnas);
   solo si ni así cabe se reparte en varias hojas A4 y se avisa. Todo con BR.el / textContent.
   HOJAS.construye(est) -> [hoja]; HOJAS.ajusta(hoja) -> {pt, cols, paginas, ok}; est = {comanda, mapa, data (AAAA-MM-DD|null), bistec: bool}
   ===================================================================== */
(function () {
  'use strict';

  var HOJAS = {};
  // [columnas, letra máxima (pt), letra mínima (pt)] por orden de preferencia: antes más grande y con menos columnas
  HOJAS.PLANES = {
    cuina: [
      [1, 22, 9],
      [2, 16, 7],
      [3, 12, 6],
    ],
    llista: [
      [1, 16, 9],
      [2, 12, 7],
      [3, 10, 6.5],
      [4, 8, 6],
    ],
  };
  var PAGINADA = { cuina: [2, 8], llista: [3, 7.5] }; // si no cabe: [columnas, letra] con la que se reparte en varias hojas

  function div(clase, texto) {
    return BR.el('div', { class: clase, text: texto === undefined ? null : texto });
  }
  HOJAS.fechaLarga = function (iso) {
    return iso
      ? COC.DIES[COC.diaSemana(iso)] + ' ' + iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4)
      : '';
  };
  function pie() {
    var d = PAG.hoy();
    return 'Motor RR · Centre Demo · ' + COMUN.fechaEs(d) + ' ' + COMUN.horaMin(d);
  }

  function nuevaPagina(spec, n, total) {
    var cuerpo = div('hoja__cuerpo');
    var el = BR.el(
      'div',
      { class: 'hoja ' + spec.clase },
      BR.el(
        'div',
        { class: 'hoja__cab' },
        BR.el('span', { text: spec.titulo + (total > 1 ? '  (' + n + '/' + total + ')' : '') }),
        BR.el('span', { text: spec.derecha }),
      ),
      cuerpo,
      div('hoja__pie', pie()),
    );
    return { el: el, cuerpo: cuerpo };
  }

  /* ---------- Hoja de cocina (R-83): por hora, platos agrupados por tipo ---------- */
  function hojaCuina(est) {
    var nodos = [],
      total = 0;
    est.comanda.blocs.forEach(function (b) {
      var n = COC.totalBloc(b);
      if (!n) return;
      total += n;
      var g = COC.agrupaPerTipus(b, est.mapa),
        bloc = div('cuina-franja');
      bloc.appendChild(
        BR.el(
          'div',
          { class: 'cuina-franja__cab' },
          BR.el('span', { text: 'HORA: ' + b.hour }),
          BR.el('span', { text: n + ' plats' }),
        ),
      );
      [
        ['primer', '1r · PRIMERS'],
        ['segon', '2n · SEGONS'],
        ['altre', 'ALTRES'],
        ['sense', 'SENSE CLASSIFICAR'],
      ].forEach(function (t) {
        if (!g[t[0]].length) return;
        bloc.appendChild(div('cuina-tipus', t[1]));
        g[t[0]].forEach(function (p) {
          var izq = BR.el('div', null, div('cuina-plat__nombre', p.name));
          p.obs.forEach(function (o) {
            izq.appendChild(div('cuina-plat__obs', '» ' + o));
          });
          bloc.appendChild(
            BR.el('div', { class: 'cuina-plat' }, izq, div('cuina-plat__numero', String(p.count))),
          );
        });
      });
      nodos.push(bloc);
    });
    return nodos.length
      ? {
          id: 'cuina',
          titulo: 'Cuina',
          plan: 'cuina',
          nodos: nodos,
          spec: {
            clase: 'hoja--cuina',
            titulo: 'COMANDA DE CUINA',
            derecha: [HOJAS.fechaLarga(est.data), total + ' racions'].filter(Boolean).join(' · '),
          },
        }
      : null;
  }

  /* ---------- Hoja de comedor (R-84): una por hora, cada comensal con su 1r y su 2n ---------- */
  function texto(prefijo, lista) {
    return prefijo + ' ' + (lista.length ? lista.join(' / ') : '–');
  }
  function hojaComedor(est, hora) {
    var l = COC.llistaComedor(est.comanda, hora, est.mapa);
    var nodos = l.map(function (c) {
      var fila = BR.el(
        'div',
        { class: 'com-fila' },
        BR.el('span', { class: 'com-nom', text: c.nom }),
        BR.el('span', { class: 'com-plat', text: texto('1r', c.primer) }),
        BR.el('span', { class: 'com-plat', text: texto('2n', c.segon) }),
      );
      var extra = [];
      if (c.altre.length) extra.push('Altres: ' + c.altre.join(' / '));
      if (c.sense.length) extra.push('Sense tipus: ' + c.sense.join(' / '));
      if (c.obs.length) extra.push('⚠ ' + c.obs.join(' · '));
      if (extra.length) fila.appendChild(BR.el('span', { class: 'com-extra', text: extra.join('   ') }));
      return fila;
    });
    return {
      id: 'comedor-' + hora,
      titulo: 'Menjador ' + hora,
      plan: 'llista',
      nodos: nodos,
      spec: {
        clase: 'hoja--comedor',
        titulo: 'MENJADOR · ' + hora,
        derecha: [HOJAS.fechaLarga(est.data), l.length + ' comensals'].filter(Boolean).join(' · '),
      },
    };
  }

  /* ---------- Hoja de bistec (R-85): solo quien ha pedido bistec, por hora ---------- */
  function hojaBistec(est) {
    var ll = COC.llistaBistec(est.comanda, est.mapa),
      nodos = [],
      total = 0;
    ll.forEach(function (h) {
      total += h.racions;
      var bloc = div('cuina-franja');
      bloc.appendChild(
        BR.el(
          'div',
          { class: 'cuina-franja__cab' },
          BR.el('span', { text: 'HORA: ' + h.hora }),
          BR.el('span', { text: h.racions + ' bistec' }),
        ),
      );
      h.comensals.forEach(function (c) {
        bloc.appendChild(
          BR.el(
            'div',
            { class: 'com-fila com-fila--bistec' },
            BR.el('span', { class: 'com-nom', text: c.nom }),
            BR.el('span', {
              class: 'com-plat',
              text: c.primer.concat(c.segon, c.altre, c.sense).join(' / '),
            }),
          ),
        );
      });
      nodos.push(bloc);
    });
    if (!nodos.length) nodos.push(div('hoja__vacio', 'Cap comensal ha demanat bistec.'));
    return {
      id: 'bistec',
      titulo: 'Bistec',
      plan: 'llista',
      nodos: nodos,
      spec: {
        clase: 'hoja--bistec',
        titulo: 'BISTEC',
        derecha: [HOJAS.fechaLarga(est.data), total + ' racions'].filter(Boolean).join(' · '),
      },
    };
  }

  // La hoja de cocina, una de comedor por cada hora con comensales y, si toca, la de bistec
  HOJAS.construye = function (est) {
    var out = [],
      c = hojaCuina(est);
    if (c) out.push(c);
    COC.horesComensals(est.comanda).forEach(function (h) {
      out.push(hojaComedor(est, h));
    });
    if (est.bistec) out.push(hojaBistec(est));
    out.forEach(function (h) {
      h.paginas = [nuevaPagina(h.spec, 1, 1)];
      h.nodos.forEach(function (n) {
        h.paginas[0].cuerpo.appendChild(n);
      });
    });
    return out;
  };

  function cabe(p) {
    var c = p.cuerpo;
    return c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1;
  }

  /* R-86 · Ajuste a una hoja A4: la letra baja de medio en medio punto hasta que todo cabe; si con la letra mínima de una columna no cabe,
     se prueba con más columnas; si ni así, se reparte en varias hojas. La hoja tiene que estar en el documento y a tamaño real (sin zoom). */
  function ponPlan(p, cols, pt) {
    p.cuerpo.style.columnCount = cols === 1 ? 'auto' : String(cols); // una columna = bloque normal (con 'columnas' un bloque que no cabe salta entero a la siguiente)
    p.cuerpo.style.fontSize = pt + 'pt';
    p.cuerpo.classList.toggle('cols-1', cols === 1);
  }
  HOJAS.ajusta = function (h) {
    var p = h.paginas[0],
      planes = HOJAS.PLANES[h.plan],
      i;
    h.paginas.slice(1).forEach(function (x) {
      x.el.remove();
    });
    h.paginas = [p];
    p.cuerpo.textContent = '';
    h.nodos.forEach(function (n) {
      p.cuerpo.appendChild(n);
    });
    for (i = 0; i < planes.length; i++) {
      var cols = planes[i][0],
        mx = planes[i][1],
        mn = planes[i][2];
      ponPlan(p, cols, mn);
      if (!cabe(p)) continue; // ni con la letra mínima de este plan: se prueba con más columnas
      var lo = mn,
        hi = mx; // lo cabe; se busca la letra más grande que cabe (de medio en medio punto)
      ponPlan(p, cols, mx);
      if (cabe(p)) lo = mx;
      else
        while (hi - lo > 0.5) {
          var mid = Math.round(((lo + hi) / 2) * 2) / 2;
          if (mid === lo || mid === hi) break;
          ponPlan(p, cols, mid);
          if (cabe(p)) lo = mid;
          else hi = mid;
        }
      ponPlan(p, cols, lo);
      h.ajuste = { pt: lo, cols: cols, paginas: 1, ok: true };
      return h.ajuste;
    }
    // No cabe en una hoja: se reparte en varias, sin perder ni una línea
    var fijo = PAGINADA[h.plan],
      trozos = [[]],
      actual = p;
    p.cuerpo.textContent = '';
    ponPlan(p, fijo[0], fijo[1]);
    h.nodos.forEach(function (n) {
      actual.cuerpo.appendChild(n);
      if (cabe(actual)) {
        trozos[trozos.length - 1].push(n);
        return;
      }
      if (!trozos[trozos.length - 1].length) {
        trozos[trozos.length - 1].push(n);
        return;
      } // una sola línea más grande que la hoja: se deja
      actual.cuerpo.removeChild(n);
      actual = nuevaPagina(h.spec, 0, 2);
      ponPlan(actual, fijo[0], fijo[1]);
      p.el.parentNode.insertBefore(actual.el, h.paginas[h.paginas.length - 1].el.nextSibling);
      actual.cuerpo.appendChild(n);
      h.paginas.push(actual);
      trozos.push([n]);
    });
    h.paginas.forEach(function (x, k) {
      x.el.querySelector('.hoja__cab').firstChild.textContent =
        h.spec.titulo + '  (' + (k + 1) + '/' + h.paginas.length + ')';
    });
    h.ajuste = { pt: fijo[1], cols: fijo[0], paginas: h.paginas.length, ok: false };
    return h.ajuste;
  };

  window.HOJAS = HOJAS;
})();
