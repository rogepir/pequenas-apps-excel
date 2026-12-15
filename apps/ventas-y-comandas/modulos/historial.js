/* Historial i comparatives · INTERFAZ. La lógica está en historial-reglas.js. Pestaña 1: informes archivados (buscar, descargar la copia,
   eliminar). Pestaña 2: evolución mes a mes con gráficos y exportación a Excel. El historial guarda como máximo 12 meses. */
(function () {
  'use strict';

  var $ = BR.$,
    C = window.COMUN,
    G = { vista: null };

  function fechaCorta(iso) {
    return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) + ' ' + iso.slice(11, 16);
  }

  function llistat() {
    var todas = ALMACEN.hist.fichas(),
      reg = HIS.cerca(todas, $('#cerca').value, $('#filtre-modul').value || null, 500);
    var bytes = todas.reduce(function (s, r) {
      return s + (r.mida || 0);
    }, 0);
    $('#resum').textContent =
      reg.length +
      (reg.length === 1 ? ' informe' : ' informes') +
      ' a la vista  ·  ' +
      todas.length +
      ' desats (' +
      HIS.formatMida(bytes) +
      ')';
    if (!G.vista) {
      G.vista = BR.tabla(
        $('#tabla'),
        [
          { clave: 'modulo', titulo: 'Mòdul' },
          { clave: 'nom', titulo: 'Informe' },
          { clave: 'periode', titulo: 'Període' },
          { clave: 'resum', titulo: 'Resum' },
          { clave: 'quan', titulo: 'Creat' },
          {
            clave: 'mida',
            titulo: 'Mida',
            clase: function () {
              return 'num';
            },
          },
          { clave: 'copia', titulo: 'Còpia' },
          {
            clave: '_acc',
            titulo: '',
            render: function (fila) {
              var r = fila._r,
                b = BR.el('div', { class: 'acciones-linea' });
              if (r.copia)
                b.appendChild(
                  PAG.boto('Descarrega', '', function () {
                    ALMACEN.hist.copia(r.id).then(function (c) {
                      if (c) PAG.descarga(c, r.nom);
                      else BR.toast("La còpia d'aquest informe ja no hi és.", 'alerta');
                    });
                  }),
                );
              b.appendChild(
                PAG.boto('Elimina', 'br-btn--peligro', function () {
                  DLG.confirmar(
                    "Eliminar de l'historial",
                    'Es traurà «' +
                      r.nom +
                      "» de l'historial" +
                      (r.copia ? " i se'n borrarà la còpia." : '.') +
                      '\n\nEl fitxer que ja hagis descarregat no es toca.',
                    'Elimina',
                    function () {
                      ALMACEN.hist.elimina(r.id).then(llistat);
                    },
                    true,
                  );
                }),
              );
              return b;
            },
          },
        ],
        [],
      );
    }
    G.vista.refrescar(
      reg.map(function (r) {
        return {
          modulo: HIS.MODULS[r.modul] || r.modul,
          nom: r.nom,
          periode: r.periode,
          resum: r.resum,
          quan: fechaCorta(r.creat_el),
          mida: HIS.formatMida(r.mida),
          copia: r.copia ? '✓' : r.modul === 'esmorzar' ? 'no (noms de residents)' : '—',
          _r: r,
        };
      }),
    );
  }

  function variacion(v) {
    return v === null ? '—' : (v > 0 ? '+' : '') + C.num(v, 1) + '%';
  }

  function comparativa() {
    var comp = CMP.construye(ALMACEN.hist.fichas()),
      cont = BR.vaciar($('#comparativa'));
    $('#btn-excel').disabled = !comp.te_dades;
    if (!comp.te_dades) {
      cont.appendChild(
        BR.el(
          'div',
          { class: 'br-vacio' },
          BR.el('strong', { text: 'Encara no hi ha dades per comparar' }),
          'Genera els informes de «Números final de mes» i «Números esmorzar» de diversos mesos i tornaran aquí.',
        ),
      );
      return;
    }
    var v = comp.vendes,
      e = comp.esmorzars,
      uv = v[v.length - 1],
      pv = v[v.length - 2],
      ue = e[e.length - 1],
      pe = e[e.length - 2];
    BR.kpis(cont.appendChild(BR.el('div', { class: 'br-kpis' })), [
      {
        etiqueta: 'Ingressos · últim mes',
        valor: uv ? C.eur(uv.ingressos) : '–',
        nota: uv
          ? uv.nom_llarg +
            (pv ? ' · ' + variacion(CMP.variacio(uv.ingressos, pv.ingressos)) + ' vs mes anterior' : '')
          : 'sense dades de vendes',
      },
      {
        etiqueta: 'Comensals · últim mes',
        valor: uv ? String(uv.pax_total) : '–',
        nota: uv ? uv.pax_residencia + ' residència · ' + uv.pax_colegi + ' col·legi' : '',
      },
      {
        etiqueta: 'Mesos de vendes',
        valor: String(v.length),
        nota: v.length ? v[0].etiqueta + ' → ' + uv.etiqueta : '',
      },
      {
        etiqueta: 'Extres esmorzar · últim mes',
        valor: ue ? C.eur(ue.total_facturat) : '–',
        nota: ue
          ? ue.nom_llarg + (pe ? ' · ' + variacion(CMP.variacio(ue.total_facturat, pe.total_facturat)) : '')
          : "sense dades d'esmorzars",
      },
    ]);
    if (v.length) {
      GRAF.lineas(
        cont.appendChild(BR.el('div')),
        'Ingressos nets per mes (€)',
        v.map(function (m) {
          return m.etiqueta;
        }),
        [
          {
            nombre: 'Ingressos',
            color: 'var(--resultado)',
            valores: v.map(function (m) {
              return m.ingressos;
            }),
          },
        ],
        function (x) {
          return C.num(x, 0) + ' €';
        },
      );
      GRAF.barras(
        cont.appendChild(BR.el('div')),
        'Comensals per origen',
        v.map(function (m) {
          return m.etiqueta;
        }),
        [
          {
            nombre: 'Residència',
            color: 'var(--resultado)',
            valores: v.map(function (m) {
              return m.pax_residencia;
            }),
          },
          {
            nombre: 'Col·legi',
            color: 'var(--ambar)',
            valores: v.map(function (m) {
              return m.pax_colegi;
            }),
          },
        ],
        function (x) {
          return String(x);
        },
      );
      var sec = cont.appendChild(
          BR.el('section', { class: 'br-tarjeta' }, BR.el('h2', { text: 'Detall mes a mes · vendes' })),
        ),
        td = sec.appendChild(BR.el('div'));
      BR.tabla(
        td,
        [
          { clave: 'mes', titulo: 'Mes' },
          {
            clave: 'ing',
            titulo: 'Ingressos',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'var',
            titulo: 'Variació',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'pax',
            titulo: 'Pax total',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'res',
            titulo: 'Resid.',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'col',
            titulo: 'Col·legi',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 's',
            titulo: 'Sencers',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'm',
            titulo: 'Mitjos',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'b',
            titulo: 'Entrepans',
            clase: function () {
              return 'num';
            },
          },
        ],
        v.map(function (m, i) {
          return {
            mes: m.nom_llarg,
            ing: C.eur(m.ingressos),
            var: variacion(i ? CMP.variacio(m.ingressos, v[i - 1].ingressos) : null),
            pax: m.pax_total,
            res: m.pax_residencia,
            col: m.pax_colegi,
            s: m.menus_sencers,
            m: m.mitjos_menus,
            b: m.entrepans,
          };
        }),
      );
    }
    if (e.length) {
      GRAF.barras(
        cont.appendChild(BR.el('div')),
        "Facturació d'extres d'esmorzar per mes (€)",
        e.map(function (m) {
          return m.etiqueta;
        }),
        [
          {
            nombre: 'Facturat',
            color: 'var(--resultado)',
            valores: e.map(function (m) {
              return m.total_facturat;
            }),
          },
        ],
        function (x) {
          return C.num(x, 0) + ' €';
        },
      );
      var sec2 = cont.appendChild(
          BR.el('section', { class: 'br-tarjeta' }, BR.el('h2', { text: 'Detall mes a mes · esmorzars' })),
        ),
        td2 = sec2.appendChild(BR.el('div'));
      BR.tabla(
        td2,
        [
          { clave: 'mes', titulo: 'Mes' },
          {
            clave: 'fac',
            titulo: 'Facturat',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'var',
            titulo: 'Variació',
            clase: function () {
              return 'num';
            },
          },
          {
            clave: 'res',
            titulo: 'Residents',
            clase: function () {
              return 'num';
            },
          },
        ],
        e.map(function (m, i) {
          return {
            mes: m.nom_llarg,
            fac: C.eur(m.total_facturat),
            var: variacion(i ? CMP.variacio(m.total_facturat, e[i - 1].total_facturat) : null),
            res: m.residents,
          };
        }),
      );
    }
  }

  function pestana(clau) {
    var llist = clau === 'llistat';
    $('#vista-llistat').classList.toggle('oculto', !llist);
    $('#vista-comparativa').classList.toggle('oculto', llist);
    $('#tab-llistat').setAttribute('aria-selected', String(llist));
    $('#tab-comparativa').setAttribute('aria-selected', String(!llist));
    $('#tab-llistat').tabIndex = llist ? 0 : -1;
    $('#tab-comparativa').tabIndex = llist ? -1 : 0;
    if (llist) llistat();
    else comparativa();
  }

  $('#tab-llistat').addEventListener('click', function () {
    pestana('llistat');
  });
  $('#tab-comparativa').addEventListener('click', function () {
    pestana('comparativa');
  });
  $('#tab-comparativa').tabIndex = -1; // pestañas con role=tab: un solo tope de Tab y flechas entre ellas (patrón WAI-ARIA)
  $('#tab-llistat').parentNode.addEventListener('keydown', function (ev) {
    var clau =
      ev.key === 'ArrowLeft' || ev.key === 'Home'
        ? 'llistat'
        : ev.key === 'ArrowRight' || ev.key === 'End'
          ? 'comparativa'
          : null;
    if (!clau) return;
    ev.preventDefault();
    pestana(clau);
    $('#tab-' + clau).focus();
  });
  $('#cerca').addEventListener('input', BR.debounce(llistat, 150));
  $('#filtre-modul').addEventListener('change', llistat);
  $('#btn-excel').addEventListener('click', function () {
    var comp = CMP.construye(ALMACEN.hist.fichas());
    try {
      PAG.descarga(XLSXW.crear(EXP.comparativa(comp)), EXP.nombreComparativa(PAG.hoy()));
    } catch (e) {
      BR.toast("No s'ha pogut generar l'informe: " + e.message, 'alerta');
    }
  });
  var fm = $('#filtre-modul');
  fm.appendChild(BR.el('option', { value: '', text: 'Tots els mòduls' }));
  Object.keys(HIS.MODULS).forEach(function (k) {
    fm.appendChild(BR.el('option', { value: k, text: HIS.MODULS[k] }));
  });
  $('#fecha').textContent = BR.hoy();
  ALMACEN.hist.purga().then(function (n) {
    // R-50: máximo 12 meses
    if (n)
      PAG.pintaAvisos($('#avisos'), [
        {
          gravedad: 'info',
          texto:
            "S'han esborrat " +
            n +
            (n === 1 ? ' informe' : ' informes') +
            " de més de 12 mesos de l'historial (els fitxers descarregats no es toquen).",
        },
      ]);
    llistat();
  });
})();
