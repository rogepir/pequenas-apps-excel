/* Números esmorzar · INTERFAZ. La lógica está en esmorzar-reglas.js y exportar-informes.js. El período se elige ANTES de cargar
   el fichero (los días del mes multiplican todos los importes). El informe lleva nombres de residentes: la app no guarda copia en el
   navegador, solo las cifras agregadas del historial. */
(function () {
  'use strict';

  var $ = BR.$,
    C = window.COMUN,
    G = { inf: null, archivo: null, vista: null, avisosEntrada: [] };

  // Lo ilegible vale 1 y el año vacío es el de hoy; M.4: fuera de 0..1000 € o de 2000..2100 también cuenta como ilegible, y la pantalla lo dice (no se corrige en silencio).
  // Devuelve {valor, aviso}: aviso = '' si el campo estaba bien.
  var PRECIO_DEFECTO = 1;
  function leePrecio() {
    var t = $('#in-preu').value.trim(),
      s = t.replace(',', '.'),
      ok = /^\+?(\d+\.?\d*|\.\d+)$/.test(s) && LIM.enRango(Number(s), LIM.MAX_PREU);
    return {
      valor: ok ? Number(s) : PRECIO_DEFECTO,
      aviso: ok
        ? ''
        : 'El preu genèric «' +
          LIM.retalla(t, 20) +
          '» no és un número entre 0 i ' +
          LIM.MAX_PREU +
          ": s'ha fet servir " +
          C.eur(PRECIO_DEFECTO) +
          '. Corregeix-lo i torna a carregar el fitxer.',
    };
  }
  function leeAny() {
    var t = $('#in-any').value.trim(),
      ok = /^\d{4}$/.test(t) && LIM.enRango(parseInt(t, 10), LIM.ANY_MAX) && parseInt(t, 10) >= LIM.ANY_MIN,
      hoyAny = PAG.hoy().getFullYear();
    return {
      valor: ok ? parseInt(t, 10) : hoyAny,
      aviso: ok
        ? ''
        : "L'any «" +
          LIM.retalla(t, 10) +
          '» no és vàlid (' +
          LIM.ANY_MIN +
          '-' +
          LIM.ANY_MAX +
          "): s'ha fet servir " +
          hoyAny +
          ". Els dies del mes depenen de l'any: corregeix-lo i torna a carregar el fitxer.",
    };
  }

  function procesa(a) {
    G.archivo = a;
    var preu = leePrecio(),
      any = leeAny();
    G.inf = ESM.analizar(
      window.XLSX,
      a.buf,
      a.nombre,
      parseInt($('#in-mes').value, 10),
      any.valor,
      preu.valor,
      ALMACEN.tarifari.leer(),
    );
    G.avisosEntrada = [preu.aviso, any.aviso].filter(Boolean);
    mostra();
  }
  function reprocesa() {
    if (G.archivo) {
      try {
        procesa(G.archivo);
      } catch (e) {
        BR.toast(e.message, 'alerta');
      }
    }
  }

  function obreTarifari() {
    DLG.tarifari(G.inf ? G.inf.paraules_no_reconegudes : [], reprocesa);
  }

  function mostra() {
    var inf = G.inf,
      C2 = C;
    $('#pantalla-carga').classList.add('oculto');
    $('#pantalla-resultados').classList.remove('oculto');
    var nrec = inf.paraules_no_reconegudes.length;
    PASOS.archivo(G.archivo ? G.archivo.nombre : null);
    PASOS.titulo(inf.nom_periode);
    PASOS.pon(
      nrec ? 2 : 3,
      [
        G.archivo ? G.archivo.nombre : '',
        nrec
          ? nrec + (nrec > 1 ? ' productes sense preu' : ' producte sense preu')
          : 'Tots els productes tenen preu',
        inf.total_residents + ' residents',
        'Factura Excel',
      ],
      [4],
    );
    var resumPlantes = Object.keys(inf.plantes)
        .map(function (n) {
          return n + ': ' + C2.eur(inf.plantes[n].total);
        })
        .join('  ·  '),
      nr = inf.paraules_no_reconegudes;
    var noRec = nr.slice(0, 6).join(', ') || 'cap';
    if (nr.length > 6) noRec += ' (+' + (nr.length - 6) + ' més)';
    BR.kpis($('#kpis'), [
      {
        etiqueta: 'Facturació extres / mes',
        valor: C2.eur(inf.impacte_total),
        nota:
          inf.nom_periode +
          ' · ' +
          inf.dies_del_mes +
          ' dies · ' +
          C2.num(inf.setmanes_del_mes, 2) +
          ' setmanes',
      },
      { etiqueta: 'Residents analitzats', valor: String(inf.total_residents), nota: resumPlantes },
      { etiqueta: 'Productes no reconeguts', valor: String(nr.length), alerta: nr.length > 0, nota: noRec },
      {
        etiqueta: 'Residents amb extres',
        valor: String(
          inf.residents.filter(function (r) {
            return r.cost_mensual_total > 0;
          }).length,
        ),
        nota: 'de ' + inf.total_residents + ' analitzats',
      },
    ]);

    var av = BR.vaciar($('#avisos'));
    if (nr.length) {
      av.appendChild(
        BR.el(
          'div',
          { class: 'br-aviso br-aviso--supuesto tarea-pre' },
          "Aquests productes no són al tarifari i s'han facturat al preu genèric de " +
            C2.eur(inf.preu_extra_defecte) +
            ':  ' +
            nr.join(', '),
          BR.el('div', { class: 'br-mt' }, PAG.boto('Posar-hi preu…', 'br-btn--primario', obreTarifari)),
        ),
      );
    }
    G.avisosEntrada.concat(LIM.avisosLectura(inf.lectura)).forEach(function (t) {
      av.appendChild(BR.el('div', { class: 'br-aviso br-aviso--alerta tarea-pre', role: 'alert', text: t }));
    }); // M.4 · campos del período ilegibles y lo que se ha tenido que tocar al leer el Excel
    var nFilla = inf.residents.reduce(function (s, r) {
      return (
        s +
        r.llista_extres_diaris.filter(function (e) {
          return e.filla;
        }).length
      );
    }, 0);
    if (nFilla) {
      // R-38 (decisión de diseño): lo marcado FILLA no se cobra
      av.appendChild(
        BR.el('div', {
          class: 'br-aviso br-aviso--supuesto tarea-pre',
          text:
            'Càlcul provisional: ' +
            nFilla +
            (nFilla === 1 ? ' producte marcat' : ' productes marcats') +
            " FILLA no es cobra (es veu a la taula i a l'informe). Suposa que «FILLA» és una paraula dins del text de l'esmorzar.",
        }),
      );
    }
    var sel = BR.vaciar($('#filtre-planta'));
    sel.appendChild(BR.el('option', { value: 'TOTES', text: 'TOTES' }));
    Object.keys(inf.plantes)
      .sort()
      .forEach(function (p) {
        sel.appendChild(BR.el('option', { value: p, text: p }));
      });
    $('#cerca').value = '';
    if (!G.vista) {
      G.vista = BR.tabla(
        $('#tabla'),
        [
          { clave: 'nom', titulo: 'Resident' },
          { clave: 'planta', titulo: 'Planta' },
          { clave: 'esm', titulo: 'Esmorzar (text original)' },
          { clave: 'base', titulo: 'Menú base inclòs' },
          { clave: 'extres', titulo: 'Extres facturables' },
          { clave: 'set', titulo: 'Extres set.' },
          {
            clave: 'total',
            titulo: 'Total mes',
            clase: function () {
              return 'num';
            },
          },
        ],
        [],
      );
    }
    omple();
  }

  function omple() {
    var inf = G.inf,
      q = $('#cerca').value.toLowerCase().trim(),
      planta = $('#filtre-planta').value,
      filas = [];
    // F3-13 · El precio del extra se escribe «KIWI (1,00 €)» como el resto de la app (antes «KIWI (1.04€)»): solo cambia el formato, no el número.
    inf.residents.forEach(function (r) {
      if (planta !== 'TOTES' && r.planta !== planta) return;
      if (q && r.nom.toLowerCase().indexOf(q) === -1 && r.text_esmorzar.toLowerCase().indexOf(q) === -1)
        return;
      filas.push({
        nom: r.nom,
        planta: r.planta,
        esm: r.text_esmorzar,
        base: r.nucleo_gratis.join(' · ') || 'No determinat',
        set: r.llista_extres_setmanals.join(' · ') || '—',
        total: C.eur(r.cost_mensual_total),
        extres:
          r.llista_extres_diaris
            .map(function (e) {
              return e.filla
                ? e.nom + ' (no es cobra · FILLA)'
                : e.nom + ' (' + C.eur(e.preu) + ')' + (e.reconegut ? '' : ' ⚠');
            })
            .join(', ') || '—',
      });
    });
    G.vista.refrescar(
      filas.length
        ? filas
        : [
            {
              nom: 'Cap resident coincideix amb els filtres',
              planta: '',
              esm: '',
              base: '',
              extres: '',
              set: '',
              total: '',
            },
          ],
    );
  }

  function exporta() {
    var inf = G.inf,
      hoy = PAG.hoy();
    try {
      var bytes = XLSXW.crear(EXP.esmorzars(inf, ALMACEN.tarifari.leer(), hoy)),
        nom = EXP.nombreEsmorzars(inf, hoy),
        pl = {};
      PAG.descarga(bytes, nom);
      Object.keys(inf.plantes).forEach(function (n) {
        pl[n] = Number(C.fijo(inf.plantes[n].total, 2));
      });
      PAG.archiva({
        modul: 'esmorzar',
        nom: nom,
        copia: null,
        periode: inf.nom_periode, // sin copia: lleva nombres de residentes
        resum:
          C.eur(inf.impacte_total) +
          ' · ' +
          inf.total_residents +
          ' residents · ' +
          Object.keys(inf.plantes).length +
          ' plantes',
        detall: {
          any: inf.any,
          mes: inf.mes + 1,
          total_facturat: Number(C.fijo(inf.impacte_total, 2)),
          residents: inf.total_residents,
          plantes: pl,
          dies_del_mes: inf.dies_del_mes,
          preu_extra_defecte: inf.preu_extra_defecte,
        },
      }); // M.4 · sin las palabras no reconocidas ni el nombre del archivo: el historial no los lee
    } catch (e) {
      BR.toast("No s'ha pogut desar la factura: " + e.message, 'alerta');
    }
  }

  // Período: mes y año de hoy por defecto
  var hoy = PAG.hoy();
  C.NOMS_MESOS.forEach(function (n, i) {
    $('#in-mes').appendChild(BR.el('option', { value: String(i), text: n }));
  });
  $('#in-mes').value = String(hoy.getMonth());
  $('#in-any').value = String(hoy.getFullYear());
  var menu = [{ texto: 'Editar el tarifari de preus…', clic: obreTarifari }];
  $('#menu-carga').appendChild(PAG.menu(menu));
  $('#menu-res').appendChild(PAG.menu(menu));
  PAG.zona($('#drop'), $('#error'), ['.xlsx', '.xlsm'], function (a) {
    procesa(a);
  });
  $('#btn-excel').addEventListener('click', exporta);
  $('#btn-nou').addEventListener('click', function () {
    PAG.nuevoFichero(function () {
      G.inf = null;
      G.archivo = null;
      PASOS.pon(1, []);
      PASOS.archivo(null);
      PASOS.titulo('Números esmorzar');
      $('#pantalla-resultados').classList.add('oculto');
      $('#pantalla-carga').classList.remove('oculto');
    });
  });
  $('#cerca').addEventListener('input', BR.debounce(omple, 150));
  $('#filtre-planta').addEventListener('change', omple);
  PASOS.alClicar(function (n) {
    if (n === 1) $('#btn-nou').click();
    else if (n === 2) obreTarifari();
    else if (n === 3) $('#tabla').scrollIntoView({ block: 'start' });
    else $('#btn-excel').focus();
  });
  $('#fecha').textContent = BR.hoy();
})();
