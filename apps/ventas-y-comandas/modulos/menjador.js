/* Menús menjador · INTERFAZ. La lógica está en cocina-reglas.js y las hojas A4 en fulls-vista.js.
   Flujo: elegir el Excel de PEDIDOS → clasificar los platos nuevos (1r / 2n) → ver y ajustar la comanda por franjas → vista previa de las hojas
   (cocina, comedor por hora y, los viernes, bistec) con la letra ajustada a un A4 → imprimir con el diálogo del navegador.
   Imprimir NO archiva; «Imprimeix i desa al historial» sí (solo el resumen). */
(function () {
  'use strict';

  var $ = BR.$,
    C = window.COMUN,
    G = {
      comanda: null,
      archivo: null,
      data: null,
      dataDelFitxer: false,
      dataAMa: false,
      bistec: false,
      hojas: [],
    };

  function isoHoy() {
    return C.isoDia(PAG.hoy());
  }
  function isoAEs(iso) {
    return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  }
  function esAIso(t) {
    // dd/mm/aaaa -> AAAA-MM-DD si es una fecha real
    var m = /^\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})\s*$/.exec(t);
    if (!m) return null;
    var d = Number(m[1]),
      mo = Number(m[2]),
      a = Number(m[3]),
      f = new Date(Date.UTC(a, mo - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === mo - 1 && f.getUTCDate() === d
      ? a + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d
      : null;
  }

  function procesa(a) {
    G.archivo = a;
    G.comanda = COC.analizar(window.XLSX, a.buf, a.nombre);
    G.dataDelFitxer = !!G.comanda.data;
    G.dataAMa = false;
    G.data = G.comanda.data || isoHoy();
    G.bistec = COC.esViernes(G.data);
    $('#pantalla-carga').classList.add('oculto');
    $('#pantalla-resultados').classList.remove('oculto');
    render();
    pideTipos(false);
  }

  // R-82 · Los platos que aún no tienen tipo se preguntan al cargar (con una sugerencia); lo elegido se recuerda
  function pideTipos(todos) {
    var mapa = ALMACEN.platos.leer(),
      items = COC.platosSinTipo(G.comanda, todos ? {} : mapa);
    if (!items.length) {
      if (todos) DLG.aviso('Tipus dels plats', 'Aquesta comanda no té cap plat.');
      return;
    }
    items.forEach(function (it) {
      it.actual = COC.tipusDe(it.nom, mapa);
    });
    DLG.tipusPlats(
      items,
      function () {
        render();
        BR.toast('Tipus dels plats desats.');
      },
      todos ? "Tipus dels plats d'aquesta comanda" : "Plats nous: classifica'ls",
    );
  }

  function lista(items) {
    return items
      .map(function (x) {
        return '·  ' + x;
      })
      .join('\n');
  }

  function render() {
    var c = G.comanda,
      av = [],
      sin = COC.platosSinTipo(c, ALMACEN.platos.leer());
    if (c.desglossats.length) {
      // se dice qué se ha desglosado: es una interpretación del texto del fichero y debe poder contrastarse
      av.push({
        gravedad: 'info',
        texto:
          (c.desglossats.length === 1
            ? "1 línia portava multiplicador i s'ha comptat com a diverses racions del mateix plat:"
            : c.desglossats.length +
              " línies portaven multiplicador i s'han comptat com a diverses racions del mateix plat:") +
          '\n\n' +
          lista(
            c.desglossats.map(function (d) {
              return d.hora + ' · ' + d.original + ' → ' + d.unitats + ' × ' + d.plat;
            }),
          ),
      });
    }
    if (c.multiplicadors_dubtosos.length) {
      av.push({
        gravedad: 'supuesto',
        texto:
          "Aquests plats semblen portar un multiplicador que el Motor RR no reconeix, i s'han comptat com una sola ració. Revisa'ls i ajusta la quantitat a mà si cal.\n\n" +
          lista(c.multiplicadors_dubtosos),
      });
    }
    if (c.sense_hora.length) {
      av.push({
        gravedad: 'supuesto',
        texto:
          c.sense_hora.length +
          (c.sense_hora.length > 1 ? ' comandes' : ' comanda') +
          " sense hora reconeguda.\nS'han agrupat a «" +
          COC.HORA_DESCONEGUDA +
          "». Comprova el camp «Hora entr.» a l'Excel original.\n\n" +
          lista(
            c.sense_hora.map(function (r) {
              return '«' + r.hora_original + '»  —  ' + r.menu + '  (' + r.comensal + ')';
            }),
          ),
      });
    }
    if (sin.length)
      av.push({
        gravedad: 'supuesto',
        texto:
          sin.length +
          (sin.length > 1 ? ' plats' : ' plat') +
          ' sense tipus (1r / 2n): surten a «Sense classificar» a la comanda i sense columna a la llista del menjador.\n\n' +
          lista(
            sin.map(function (p) {
              return p.nom;
            }),
          ),
      });
    if (c.dates.length > 1)
      av.push({
        gravedad: 'supuesto',
        texto:
          'El fitxer té pedidos de ' +
          c.dates.length +
          ' dies diferents (' +
          c.dates.map(isoAEs).join(', ') +
          '). Les fulls es fan amb tots junts; comprova que és el que vols.',
      });
    LIM.avisosLectura(c.lectura).forEach(function (t) {
      av.push({ gravedad: 'alerta', texto: t });
    }); // M.4 · lo que se ha tenido que tocar al leer el Excel
    PAG.pintaAvisos($('#avisos'), av);
    $('#in-data').value = isoAEs(G.data);
    $('#chk-bistec').checked = G.bistec;
    pintaDia();
    var cont = BR.vaciar($('#franjas'));
    c.blocs.forEach(function (b) {
      cont.appendChild(franja(b));
    });
    refrescaTotal();
    anuncia($('#total').textContent); // MR-03 · el total ya no es región viva (hablaba en CADA «+»): se dice una vez al pintar la comanda
    pintaPasos();
  }

  // Diseño v2: barra de pasos (cargar → clasificar platos → revisar → imprimir)
  function pintaPasos(imprimiendo) {
    var c = G.comanda,
      sin = COC.platosSinTipo(c, ALMACEN.platos.leer());
    PASOS.archivo(G.archivo ? G.archivo.nombre : null);
    PASOS.titulo(HOJAS.fechaLarga(G.data) || 'Menús menjador');
    PASOS.pon(
      imprimiendo ? 4 : sin.length ? 2 : 3,
      [
        G.archivo ? G.archivo.nombre : '',
        sin.length
          ? sin.length + (sin.length > 1 ? ' plats sense tipus' : ' plat sense tipus')
          : 'Plats classificats',
        c.comensals.length + ' comensals',
        'Fulls A4',
      ],
      [4],
    );
  }

  function pintaDia() {
    // F3-09 · tres casos: la fecha viene del fichero, el fichero no la traía (se puso hoy) o la ha escrito la persona (antes decía «s'ha posat avui» aunque no fuera cierto)
    $('#dia-setmana').textContent =
      COC.DIES[COC.diaSemana(G.data)] +
      (G.dataAMa
        ? ' · data indicada a mà'
        : G.dataDelFitxer
          ? ' · data llegida del fitxer'
          : " · el fitxer no porta data: s'ha posat avui");
  }

  function refrescaTotal() {
    var c = G.comanda,
      platos = 0;
    c.blocs.forEach(function (b) {
      b.dishes.forEach(function (d) {
        if (d.count > 0) platos++;
      });
    });
    $('#total').textContent =
      COC.totalPlats(c) +
      ' racions a cuinar  ·  ' +
      platos +
      ' plats diferents  ·  ' +
      c.blocs.length +
      ' franges horàries  ·  ' +
      c.comensals.length +
      ' comensals';
  }

  var TIPS = [
    ['primer', '1r · primers'],
    ['segon', '2n · segons'],
    ['altre', 'Altres'],
    ['sense', 'Sense classificar'],
  ];
  function franja(bloc) {
    var mapa = ALMACEN.platos.leer(),
      g = COC.agrupaPerTipus(bloc, mapa),
      cero = bloc.dishes.filter(function (d) {
        return d.count === 0;
      });
    var etq = BR.el('span', { text: COC.totalBloc(bloc) + ' plats' });
    var f = BR.el(
      'section',
      { class: 'franja' + (bloc.hour === COC.HORA_DESCONEGUDA ? ' franja--desconocida' : '') },
      BR.el('div', { class: 'franja__cab' }, BR.el('span', { text: 'Servei: ' + bloc.hour }), etq),
    );
    TIPS.forEach(function (t) {
      var plats = g[t[0]].concat(t[0] === 'sense' ? [] : []);
      if (t[0] === 'sense')
        plats = plats.concat(
          cero.filter(function (d) {
            return !COC.tipusDe(d.name, mapa);
          }),
        );
      else
        plats = plats.concat(
          cero.filter(function (d) {
            return COC.tipusDe(d.name, mapa) === t[0];
          }),
        );
      if (!plats.length) return;
      f.appendChild(BR.el('div', { class: 'franja__tipus', text: t[1] }));
      plats.forEach(function (plat) {
        f.appendChild(fila(bloc, plat, etq));
      });
    });
    return f;
  }

  // MR-03 · Un solo sitio que habla para toda la comanda: con un aria-live por plato (decenas) los anuncios se encolaban y se perdía el que importa.
  function anuncia(txt) {
    var r = $('#anuncio');
    if (r) r.textContent = txt;
  }

  function fila(bloc, plat, etq) {
    var num = BR.el('span', { class: 'num', text: String(plat.count) }),
      fila = BR.el('div', { class: 'plato' + (plat.count === 0 ? ' plato--cero' : '') });
    function canvia(delta) {
      if (plat.count + delta < 0) return;
      plat.count += delta;
      num.textContent = String(plat.count);
      fila.classList.toggle('plato--cero', plat.count === 0);
      etq.textContent = COC.totalBloc(bloc) + ' plats';
      refrescaTotal();
      anuncia(plat.name + ', ' + plat.count);
    }
    var menos = PAG.boto('−', '', function () {
        canvia(-1);
      }),
      mas = PAG.boto('+', '', function () {
        canvia(1);
      });
    menos.setAttribute('aria-label', 'Una ració menys de ' + plat.name);
    mas.setAttribute('aria-label', 'Una ració més de ' + plat.name);
    var lapis = PAG.boto('✎ Canvia el nom', '', function () {
      DLG.nombrePlato(plat.name, function (nou) {
        var gemelo = COC.buscaGemelo(bloc, plat, nou),
          viejo = plat.name;
        function fer() {
          COC.renombra(bloc, plat, nou);
          COC.renombraEnComensals(G.comanda, bloc.hour, viejo, nou);
          render();
        }
        if (!gemelo) {
          fer();
          return;
        }
        DLG.confirmar(
          'Ajuntar els plats',
          'A les ' +
            bloc.hour +
            ' ja hi ha «' +
            gemelo.name +
            '» amb ' +
            gemelo.count +
            ' unitats.\n\nEs fusionaran amb les ' +
            plat.count +
            ' de «' +
            plat.name +
            '» i quedarà una sola línia de ' +
            (gemelo.count + plat.count) +
            '.',
          "Ajunta'ls",
          fer,
        );
      });
    });
    var sel = BR.el('select', { class: 'br-select tipus-sel', 'aria-label': 'Tipus de ' + plat.name });
    [['', 'Sense tipus']]
      .concat(
        COC.TIPUS.map(function (t) {
          return [t, COC.ETIQUETA_TIPUS[t]];
        }),
      )
      .forEach(function (o) {
        sel.appendChild(BR.el('option', { value: o[0], text: o[1] }));
      });
    sel.value = COC.tipusDe(plat.name, ALMACEN.platos.leer()) || '';
    sel.addEventListener('change', function () {
      var m = Object.assign({}, ALMACEN.platos.propios()),
        k = COC.normaPlat(plat.name);
      if (sel.value) m[k] = sel.value;
      else delete m[k];
      if (!ALMACEN.platos.guardar(m)) {
        BR.toast('El navegador no ha pogut desar el tipus del plat.', 'alerta');
        return;
      }
      render();
    });
    var notas = BR.el('div', { class: 'plato__notas' });
    plat.obs.slice().forEach(function (nota) {
      var x = PAG.boto('✕', '', function () {
        var i = plat.obs.indexOf(nota);
        if (i > -1) plat.obs.splice(i, 1);
        chip.remove();
      });
      x.setAttribute('aria-label', 'Treu la nota ' + nota);
      var chip = BR.el('span', { class: 'br-chip br-chip--alergeno' }, '⚠ ' + nota + ' ', x);
      notas.appendChild(chip);
    });
    fila.appendChild(
      BR.el(
        'div',
        null,
        BR.el('div', { class: 'plato__nombre', text: plat.name }),
        BR.el('div', { class: 'br-fila' }, lapis, sel),
        notas,
      ),
    );
    fila.appendChild(BR.el('div', { class: 'plato__contador' }, menos, num, mas));
    return fila;
  }

  /* ---------- Vista previa de impresión (R-86) ---------- */
  function abreVista() {
    var iso = esAIso($('#in-data').value);
    if (!iso) {
      BR.toast('Escriu la data del servei amb el format dd/mm/aaaa.', 'alerta');
      $('#in-data').focus();
      return;
    }
    G.data = iso;
    G.bistec = $('#chk-bistec').checked;
    G.hojas = HOJAS.construye({
      comanda: G.comanda,
      mapa: ALMACEN.platos.leer(),
      data: G.data,
      bistec: G.bistec,
    });
    if (!G.hojas.length) {
      BR.toast('No hi ha cap plat amb unitats per imprimir.', 'alerta');
      return;
    }
    var cont = BR.vaciar($('#hojas'));
    G.hojas.forEach(function (h) {
      var chk = BR.el('input', { type: 'checkbox', 'aria-label': 'Imprimeix ' + h.titulo }),
        info = BR.el('span', { class: 'mut' }),
        env = BR.el('div', { class: 'hoja-envoltura' }),
        pags = BR.el('div', { class: 'hoja-paginas' });
      chk.checked = true;
      h.chk = chk;
      h.info = info;
      h.env = env;
      chk.addEventListener('change', function () {
        env.classList.toggle('hoja-envoltura--fuera', !chk.checked);
      });
      h.paginas.forEach(function (p) {
        pags.appendChild(p.el);
      });
      env.appendChild(BR.el('div', { class: 'hoja-barra' }, BR.el('label', null, chk, h.titulo), info));
      env.appendChild(pags);
      h.pags = pags;
      cont.appendChild(env);
    });
    $('#vista-previa').classList.remove('oculto');
    fondoInerte(true);
    $('#vp-torna').focus();
    pintaPasos(true);
    G.hojas.forEach(function (h) {
      // a tamaño real (sin zoom), una a una
      var r = HOJAS.ajusta(h);
      h.paginas.forEach(function (p) {
        if (p.el.parentNode !== h.pags) h.pags.appendChild(p.el);
      });
      var notes = ptNotes(h),
        tNotes = notes ? ' · notes i al·lèrgens ' + notes + ' pt' : ''; // X-01 · la barra dice también el tamaño REAL de la línea de notas, no solo el del cuerpo
      h.info.textContent = r.ok
        ? 'Lletra ' +
          String(r.pt).replace('.', ',') +
          ' pt' +
          tNotes +
          (r.cols > 1 ? ' · ' + r.cols + ' columnes' : '') +
          ' · cap en 1 full A4'
        : '⚠ No cap en un sol full ni amb la lletra petita: surt en ' + r.paginas + ' fulls A4' + tNotes;
      h.info.classList.toggle('texto-aviso', !r.ok);
    });
    var mal = G.hojas.filter(function (h) {
      return !h.ajuste.ok;
    });
    PAG.pintaAvisos(
      $('#vp-avisos'),
      mal.length
        ? [
            {
              gravedad: 'supuesto',
              texto:
                'Hi ha ' +
                (mal.length > 1 ? mal.length + ' fulls' : 'un full') +
                ' (' +
                mal
                  .map(function (h) {
                    return h.titulo;
                  })
                  .join(', ') +
                ") amb tants comensals o plats que no caben en un sol A4 ni amb la lletra mínima llegible. S'han repartit en diversos fulls A4.",
            },
          ]
        : [],
    );
    // Vista a escala con transform (no zoom): el diseño interior es idéntico al del papel, así lo que se ve es lo que se imprime
    G.hojas.forEach(function (h) {
      Array.prototype.slice.call(h.pags.children).forEach(function (el) {
        var w = BR.el('div', { class: 'hoja-escala' });
        h.pags.insertBefore(w, el);
        w.appendChild(el);
      });
    });
    ponEscala();
  }
  // X-01 · Tamaño real (pt, con coma) de las notas y alérgenos de la hoja de cocina; null si la hoja no lleva ninguna. El CSS les pone un suelo de 7 pt.
  function ptNotes(h) {
    var o = h.paginas[0].el.querySelector('.cuina-plat__obs');
    return o
      ? String(Math.round(parseFloat(getComputedStyle(o).fontSize) * 7.5) / 10).replace('.', ',')
      : null;
  }
  function ponEscala() {
    $('#hojas').style.setProperty('--z', $('#vp-zoom').value);
  }
  // Z-0: la vista previa tapa la pagina entera, pero el Tab seguia entrando detras (80 paradas con el foco invisible).
  function fondoInerte(si) {
    Array.prototype.forEach.call(document.body.children, function (el) {
      if (el.id !== 'vista-previa') {
        if (si) el.setAttribute('inert', '');
        else el.removeAttribute('inert');
      }
    });
  }
  function tancaVista() {
    $('#vista-previa').classList.add('oculto');
    fondoInerte(false);
    pintaPasos(false);
    $('#btn-previa').focus();
  } // F3-11 · el foco vuelve al botón que la abrió (antes se perdía en el body)
  function imprimeix(titulo) {
    if (
      !G.hojas.some(function (h) {
        return h.chk.checked;
      })
    ) {
      BR.toast('No hi ha cap full marcat per imprimir.', 'alerta');
      return false;
    }
    var t = document.title;
    document.title = titulo;
    window.addEventListener(
      'afterprint',
      function () {
        document.title = t;
      },
      { once: true },
    );
    window.print();
    return true;
  }

  // F3-05 · Ctrl+P (o el menú del navegador) con la comanda en pantalla imprimía una HOJA EN BLANCO: en papel solo sale la vista previa de las hojas A4.
  // Si no está abierta, se abre antes de imprimir (si no se puede abrir, p. ej. una fecha mal escrita, ya avisa abreVista y no hay nada que imprimir).
  window.addEventListener('beforeprint', function () {
    if (G.comanda && $('#vista-previa').classList.contains('oculto')) abreVista();
  });
  $('#btn-previa').addEventListener('click', abreVista);
  $('#btn-tipus').addEventListener('click', function () {
    pideTipos(true);
  });
  $('#vp-torna').addEventListener('click', tancaVista);
  $('#vp-zoom').addEventListener('change', ponEscala);
  document.addEventListener('keydown', function (ev) {
    if (
      ev.key === 'Escape' &&
      !$('#vista-previa').classList.contains('oculto') &&
      !document.querySelector('dialog[open]')
    )
      tancaVista();
  });
  $('#in-data').addEventListener('change', function () {
    // al cambiar la fecha, el viernes marca solo la hoja de bistec
    var iso = esAIso($('#in-data').value);
    if (!iso) {
      BR.toast('Data no vàlida: fes servir dd/mm/aaaa.', 'alerta');
      $('#in-data').value = isoAEs(G.data);
      return;
    }
    G.data = iso;
    G.dataDelFitxer = false;
    G.dataAMa = true;
    G.bistec = COC.esViernes(iso);
    $('#chk-bistec').checked = G.bistec;
    pintaDia();
  });
  $('#vp-imprimeix').addEventListener('click', function () {
    imprimeix('Comanda_menjador_' + G.data);
  }); // imprimir no archiva en el historial
  $('#vp-desa').addEventListener('click', function () {
    var c = G.comanda,
      hores = c.blocs.map(function (b) {
        return b.hour;
      });
    if (!imprimeix('Comanda_menjador_' + G.data)) return;
    PAG.archiva({
      modul: 'menjador',
      nom: 'Comanda_menjador_' + G.data + ' (impresa)',
      copia: null,
      periode: isoAEs(G.data), // F3-10 · el período es el día del SERVEI (antes, el de hoy) y el nombre ya no promete un .pdf que no existe
      resum:
        COC.totalPlats(c) +
        ' plats · ' +
        c.comensals.length +
        ' comensals · ' +
        hores.length +
        ' franges (' +
        hores.slice(0, 3).join(', ') +
        (hores.length > 3 ? '…' : '') +
        ')',
      detall: {
        plats_totals: COC.totalPlats(c),
        comensals: c.comensals.length,
        data_servei: G.data,
        franges: hores,
        sense_hora: c.sense_hora.length,
      },
    }); // M.4 · sin la lista de platos ni el nombre del archivo: el historial no los lee
  });
  $('#btn-nou').addEventListener('click', function () {
    PAG.nuevoFichero(function () {
      G.comanda = null;
      PASOS.pon(1, []);
      PASOS.archivo(null);
      PASOS.titulo('Menús menjador');
      $('#pantalla-resultados').classList.add('oculto');
      $('#pantalla-carga').classList.remove('oculto');
    });
  });
  PAG.zona($('#drop'), $('#error'), ['.xlsx', '.xlsm'], function (a) {
    procesa(a);
  });
  PASOS.alClicar(function (n) {
    if (n === 1) $('#btn-nou').click();
    else if (n === 2) $('#btn-tipus').click();
    else if (n === 3) $('#franjas').scrollIntoView({ block: 'start' });
    else $('#btn-previa').click();
  });
  $('#fecha').textContent = BR.hoy();
})();
