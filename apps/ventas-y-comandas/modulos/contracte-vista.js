/* =====================================================================
   VISTA · Desglose del mes y acumulado del año de contrato (R-70 … R-75). Todo con BR.el / textContent.
   CONV.pinta(cont, estado, alCambiar): estado = {inf, calculs: [full Calcul leídos], sel: {'any|clau': bool}}
   ===================================================================== */
(function () {
  'use strict';

  var C = window.COMUN,
    CONV = {},
    PARAMS_DEFECTE = { bonif_sencer: 1, bonif_mitja: 1, equivalencia: 0.5 };
  CONV.CLAVES = ['sc', 'mc', 'sr', 'mr']; // columnas de entrada del full: sencers Cole, mitjos Cole, sencers Resi, mitjos Resi

  CONV.kc = function (p) {
    return p.any + '|' + p.clau;
  };
  CONV.calcDe = function (calculs, any) {
    return (
      calculs.filter(function (c) {
        return c.any === any;
      })[0] || null
    );
  };
  // R-74 · Por defecto solo se aplican las filas del mes principal del archivo ; lo demás queda sin marcar
  CONV.seleccionDefecto = function (inf) {
    var mp = inf.mes_predominant,
      sel = {};
    inf.contracte.forEach(function (p) {
      var n = CON.mesNatural(p.any, p.clau);
      sel[CONV.kc(p)] = !mp || (n[0] === mp[0] && n[1] === mp[1]);
    });
    return sel;
  };
  // Filas que se escribirían en un full: {clau: [4 cifras]}
  CONV.nuevosDe = function (calc, inf, sel) {
    var o = {};
    inf.contracte.forEach(function (p) {
      if (p.any === calc.any && sel[CONV.kc(p)] && calc.files[p.clau]) o[p.clau] = p.valors.slice();
    });
    return o;
  };

  function td(texto, clase) {
    return BR.el('td', {
      class: clase || '',
      text: texto === null || texto === undefined ? '' : String(texto),
    });
  }
  function th(texto) {
    return BR.el('th', { scope: 'col', text: texto });
  }
  function tabla(cabeceras, filas, etiqueta) {
    var cab = BR.el('tr'),
      cuerpo = BR.el('tbody');
    cabeceras.forEach(function (h) {
      cab.appendChild(th(h));
    });
    filas.forEach(function (f) {
      cuerpo.appendChild(f);
    });
    return BR.el(
      'div',
      { class: 'br-tabla-wrap' },
      BR.el('table', { class: 'br-tabla', 'aria-label': etiqueta }, BR.el('thead', null, cab), cuerpo),
    );
  }
  function eur(v) {
    return v === null || v === undefined ? '' : C.eur(v);
  }
  function prof(v) {
    return v === null || v === undefined ? '' : C.num(v, 2);
  }

  // X-03 · Aviso de los menús sin fecha de entrega. Va aparte porque tiene que salir también cuando NO queda ninguna fila (todo sin fecha): antes el `return` lo tragaba.
  function avisoSinFecha(inf) {
    if (
      !inf.contracte_sin_fecha.some(function (x) {
        return x;
      })
    )
      return null;
    return [
      'supuesto',
      'Hi ha menús sense data de lliurament (' +
        inf.contracte_sin_fecha.join(' / ') +
        " · sencers Cole, mitjos Cole, sencers Resi, mitjos Resi) que no es poden assignar a cap mes: no s'inclouen al desglossament.",
    ];
  }
  function pintaAviso(cont, a) {
    cont.appendChild(BR.el('div', { class: 'br-aviso br-aviso--' + a[0] + ' tarea-pre br-mt', text: a[1] }));
  }

  CONV.pinta = function (cont, est, alCambiar) {
    BR.vaciar(cont);
    var inf = est.inf,
      avisos = [];
    cont.appendChild(BR.el('h2', { text: 'Desglossament del mes (per al full Calcul)' }));
    if (!inf.contracte.length) {
      cont.appendChild(
        BR.el('p', {
          class: 'mut',
          text: 'Aquest fitxer no té cap menú sencer ni mitjà amb data de lliurament.',
        }),
      );
      var sf = avisoSinFecha(inf);
      if (sf) pintaAviso(cont, sf); // X-03 · el motivo de la tabla vacía
      return;
    }

    // ---- Desglose por fila del Calcul ----
    var filas = inf.contracte.map(function (p) {
      var calc = CONV.calcDe(est.calculs, p.any),
        params = calc ? calc.params : PARAMS_DEFECTE,
        k = CON.calculos(p.valors, params),
        kc = CONV.kc(p);
      var cb = BR.el('input', {
        type: 'checkbox',
        'aria-label': 'Aplica ' + CON.etiqueta(p.any, p.clau) + ' al full',
      });
      cb.checked = !!est.sel[kc];
      cb.disabled = !calc || !calc.files[p.clau];
      cb.addEventListener('change', function () {
        est.sel[kc] = cb.checked;
        alCambiar();
      });
      var f = calc && calc.files[p.clau],
        estado = !calc
          ? 'cap full carregat'
          : !f
            ? 'el full no té aquest mes'
            : f.valors.every(function (x) {
                  return x === null;
                })
              ? 'buit al full'
              : f.valors.every(function (x, i) {
                    return (x || 0) === p.valors[i];
                  })
                ? 'igual al full'
                : 'al full: ' +
                  f.valors
                    .map(function (x) {
                      return x || 0;
                    })
                    .join(' / ');
      return BR.el(
        'tr',
        null,
        BR.el('td', null, cb),
        td(CON.etiqueta(p.any, p.clau) + ' · any ' + CON.nomAny(p.any), 'nowrap'),
        td(p.valors[0], 'num'),
        td(p.valors[1], 'num'),
        td(p.valors[2], 'num'),
        td(p.valors[3], 'num'),
        td(k.ts, 'num'),
        td(k.tm, 'num'),
        td(eur(k.ret), 'num'),
        td(prof(k.prof), 'num'),
        td(estado, 'mut'),
      );
    });
    cont.appendChild(
      tabla(
        [
          'Aplica',
          'Període',
          'Sencers Cole',
          'Mitjos Cole',
          'Sencers Resi',
          'Mitjos Resi',
          'Total sencers',
          'Total mitjos',
          'Bonificació al client',
          'Menús professors',
          'Estat al full',
        ],
        filas,
        'Desglossament del mes',
      ),
    );
    var sinFecha = avisoSinFecha(inf);
    if (sinFecha) avisos.push(sinFecha);
    var fora = inf.contracte.filter(function (p) {
      return !est.sel[CONV.kc(p)] && CONV.calcDe(est.calculs, p.any);
    });
    if (fora.length)
      avisos.push([
        'info',
        'Les files sense marcar (' +
          fora
            .map(function (p) {
              return CON.etiqueta(p.any, p.clau);
            })
            .join(', ') +
          ") no formen part del mes principal del fitxer: no s'apliquen al full si no les marques.",
      ]);
    var anysFalten = {};
    inf.contracte.forEach(function (p) {
      if (est.sel[CONV.kc(p)] && !CONV.calcDe(est.calculs, p.any)) anysFalten[p.any] = true;
    });
    Object.keys(anysFalten).forEach(function (a) {
      avisos.push([
        'supuesto',
        "Falta el full Calcul de l'any de contracte " +
          CON.nomAny(Number(a)) +
          " per actualitzar aquestes xifres (carrega'l amb «Carrega el full Calcul…»).",
      ]);
    });
    if (!est.calculs.length)
      avisos.push([
        'info',
        "Carrega el full Calcul de l'any de contracte per veure l'acumulat i poder-lo actualitzar. Mentrestant, la bonificació i els menús de professors usen les tarifes habituals (1 / 1 / 0,5).",
      ]);
    avisos.forEach(function (a) {
      pintaAviso(cont, a);
    });

    // ---- Acumulado de cada año de contrato cargado ----
    est.calculs.forEach(function (calc) {
      var nuevos = CONV.nuevosDe(calc, inf, est.sel),
        r = CON.resumen(calc, nuevos),
        n = Object.keys(nuevos).length;
      cont.appendChild(
        BR.el('h2', {
          class: 'br-mt',
          text: 'Acumulat any de contracte ' + CON.nomAny(calc.any) + ' (gener → desembre)',
        }),
      );
      cont.appendChild(
        BR.el('p', {
          class: 'mut',
          text:
            'Full «' +
            calc.nom_fitxer +
            '» + ' +
            (n
              ? n + (n > 1 ? " mesos d'aquest fitxer" : " mes d'aquest fitxer") + ' (en blau)'
              : "cap mes nou d'aquest fitxer") +
            (Object.keys(calc.params_per_defecte).some(function (k) {
              return calc.params_per_defecte[k];
            })
              ? " · ⚠ no s'han trobat tots els paràmetres al full: s'usen 1 / 1 / 0,5"
              : ''),
        }),
      );
      var kp = BR.el('div', { class: 'br-kpis' });
      cont.appendChild(kp);
      BR.kpis(kp, [
        {
          etiqueta: 'Bonificació al client acumulat',
          valor: C.eur(r.total.ret),
          nota: r.mesos_omplerts + ' mesos amb xifres',
        },
        {
          etiqueta: 'Menús professors acumulats',
          valor: C.num(r.total.prof, 2),
          nota: 'equivalència 1 mitjà = ' + C.num(calc.params.equivalencia, 2) + ' sencers',
        },
        {
          etiqueta: 'Menús sencers',
          valor: String(r.total.ts),
          nota: 'Cole ' + r.total.valors[0] + ' · Resi ' + r.total.valors[2],
        },
        {
          etiqueta: 'Mitjos menús',
          valor: String(r.total.tm),
          nota: 'Cole ' + r.total.valors[1] + ' · Resi ' + r.total.valors[3],
        },
      ]);
      var fl = r.filas.map(function (f) {
        var v = f.valors.map(function (x) {
          return td(x === null ? '' : x, f.nuevo ? 'num celda-entrada' : 'num');
        });
        return BR.el(
          'tr',
          null,
          td(f.etiqueta + (f.nuevo ? (f.cambia ? ' · nou' : ' · igual') : ''), 'nowrap'),
          v[0],
          v[1],
          v[2],
          v[3],
          td(f.ts, 'num'),
          td(f.tm, 'num'),
          td(eur(f.ret), 'num'),
          td(prof(f.prof), 'num'),
        );
      });
      fl.push(
        BR.el(
          'tr',
          { class: 'br-total' },
          td('TOTAL ANY'),
          td(r.total.valors[0], 'num'),
          td(r.total.valors[1], 'num'),
          td(r.total.valors[2], 'num'),
          td(r.total.valors[3], 'num'),
          td(r.total.ts, 'num'),
          td(r.total.tm, 'num'),
          td(eur(r.total.ret), 'num'),
          td(prof(r.total.prof), 'num'),
        ),
      );
      cont.appendChild(
        tabla(
          [
            'Mes',
            'Sencers Cole',
            'Mitjos Cole',
            'Sencers Resi',
            'Mitjos Resi',
            'Total sencers',
            'Total mitjos',
            'Bonificació al client',
            'Menús professors',
          ],
          fl,
          "Acumulat de l'any de contracte",
        ),
      );
    });
  };

  window.CONV = CONV;
})();
