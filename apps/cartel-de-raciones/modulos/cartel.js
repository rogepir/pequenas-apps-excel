/* =====================================================================
   CARTEL (interfaz) · Cartell de racions: formulario, avisos, vista previa e impresión
   La lógica está en racions-reglas.js (R-01), cartel-reglas.js (R-05…R-08) y rotacio-reglas.js (R-02…R-04).
   Flujo: 1 rotación (opcional) → 2 platos y raciones → 3 comprobar (avisos + cuadres) → 4 cartel e impresión.
   ===================================================================== */
(function () {
  'use strict';

  var APP = 'racions-menjador',
    PREFIX = 'br:' + APP + ':';
  var alm = BR.almacen(APP); // localStorage con prefijo: solo rotación (nombres de platos) y ancla de semana (R-10)
  var G = window.GRAMATGES;
  var NOMS_DIA = ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte', 'diumenge'];
  var ABREV_DIA = ['Dl.', 'Dt.', 'Dc.', 'Dj.', 'Dv.']; // abreviaturas catalanas: «Dim.» valía para dimarts y dimecres
  var estat = { rot: null, ignorades: [], noRecordada: false, full: null, delNavegador: false }; // full: qué hoja del Excel se ha leído (solo en la sesión en que se carga; no se guarda)
  var cols = { primers: [], segons: [] };
  var ultimaFirma = { avisos: null, cuadres: null }; // lo último pintado en #avisos y #cuadres (zonas aria-live)
  var selSetmana = BR.$('#sel-setmana'),
    selDia = BR.$('#sel-dia'),
    inData = BR.$('#data');
  var TITOL_BASE = BR.$('#cab-titol').textContent; // «Racions del menjador»

  function z(n) {
    return (n < 10 ? '0' : '') + n;
  }
  function avui() {
    var d = new Date();
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  }
  function cap(s) {
    return s.charAt(0) + s.slice(1).toLowerCase();
  }
  function dataValida(iso) {
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) && +iso.slice(0, 4) >= 2000 && +iso.slice(0, 4) <= 2100;
  }
  function curt(t, n) {
    return t.length > n ? ROTACIO.retalla(t, n) + '…' : t;
  } // para que un texto enorme no llene los avisos

  /* ---------- Formulario: 3 filas por columna (R-03) ---------- */
  function crearFila(titol, n, idLlista, racions) {
    var nom = BR.el('input', {
      class: 'br-input',
      type: 'text',
      maxlength: 120,
      placeholder: 'Plat ' + n,
      'aria-label': titol + ' · plat ' + n,
    });
    var racio = BR.el('input', {
      class: 'br-input',
      type: 'text',
      maxlength: 40,
      list: idLlista,
      placeholder: 'Ració',
      'aria-label': titol + ' · ració del plat ' + n,
    });
    var tria = BR.el(
      'select',
      { class: 'br-select', title: 'Racions habituals', 'aria-label': 'Racions habituals del plat ' + n },
      BR.el('option', { value: '', text: 'Triar' }),
    );
    racions.forEach(function (r) {
      tria.appendChild(BR.el('option', { value: r, text: r }));
    });
    tria.addEventListener('change', function () {
      if (tria.value) {
        racio.value = tria.value;
        tria.value = '';
        refresca();
      }
    });
    nom.addEventListener('input', refresca);
    racio.addEventListener('input', refresca);
    return {
      el: BR.el('div', { class: 'fila-plat' }, nom, racio, tria),
      valor: function () {
        return [nom.value.trim(), racio.value.trim()];
      },
      posa: function (n2, r2) {
        nom.value = n2;
        racio.value = r2;
      },
      buida: function () {
        nom.value = '';
        racio.value = '';
      },
    };
  }
  function crearColumna(clau, titol, racions) {
    var cont = BR.el('div', { class: 'cartel-col' }, BR.el('h3', { text: titol }));
    var id = 'llista-' + clau;
    var llista = BR.el('datalist', { id: id });
    racions.forEach(function (r) {
      llista.appendChild(BR.el('option', { value: r }));
    });
    cont.appendChild(llista);
    cont.appendChild(
      BR.el(
        'div',
        { class: 'cab-plats', 'aria-hidden': 'true' }, // nombres de las tres columnas; cada control ya lleva su aria-label
        BR.el('span', { class: 'etiqueta-campo', text: 'Plat' }),
        BR.el('span', { class: 'etiqueta-campo', text: 'Ració' }),
        BR.el('span', { class: 'etiqueta-campo', text: 'Habituals' }),
      ),
    );
    for (var i = 0; i < ROTACIO.MAX_PLATS; i++) {
      var f = crearFila(titol, i + 1, id, racions);
      cols[clau].push(f);
      cont.appendChild(f.el);
    }
    return cont;
  }
  BR.$('#cols').appendChild(crearColumna('primers', '1r plat', G.racionsPrimers));
  BR.$('#cols').appendChild(crearColumna('segons', '2n plat', G.racionsSegons));
  ROTACIO.DIES.forEach(function (d) {
    selDia.appendChild(BR.el('option', { value: d, text: cap(d) }));
  });

  // R-05 · solo cuentan las filas con nombre
  function plats(clau) {
    return cols[clau]
      .map(function (f) {
        return f.valor();
      })
      .filter(function (p) {
        return p[0];
      });
  }

  /* ---------- Rotación guardada (R-10): topes al guardar y validación al leer (ROTACIO.valida / anclaValida) ---------- */
  function desa(clau, json) {
    // sin BR.almacen.guardar: su aviso sale en castellano y habla de «exportar», que aquí no existe
    try {
      localStorage.setItem(PREFIX + clau, json);
      return true;
    } catch {
      return false;
    }
  }
  function hiHaGuardat(clau) {
    try {
      return localStorage.getItem(PREFIX + clau) !== null;
    } catch {
      return false;
    }
  }
  function recordaRotacio(r, nom) {
    // false = no se ha podido guardar (demasiado grande o navegador lleno): se olvida la antigua para no dar por buena una rotación vieja
    var json = JSON.stringify({
      rotacio: r.rotacio,
      ignorades: r.ignorades.slice(0, ROTACIO.MAX_IGNORADES),
      nom: ROTACIO.retalla(nom, 120),
    });
    if (json.length <= ROTACIO.MAX_GUARDAT && desa('rotacio', json)) return true;
    alm.borrar('rotacio');
    return false;
  }
  function ancla() {
    return ROTACIO.anclaValida(alm.leer('ancla', null));
  }

  /* ---------- Selectores de rotación ---------- */
  function setmanes() {
    return Object.keys(estat.rot)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      });
  }
  function preparaSelectors() {
    // R-04: semana y día que tocan hoy
    var ss = setmanes();
    BR.vaciar(selSetmana);
    ss.forEach(function (s) {
      selSetmana.appendChild(BR.el('option', { value: s, text: s }));
    });
    var pos = ROTACIO.posicio(avui(), ss.length, ancla());
    selSetmana.value = String(ss.indexOf(pos.setmana) > -1 ? pos.setmana : ss[0]);
    selDia.value = pos.dia;
  }
  function ompleDesDeRotacio() {
    // R-03 (máx. 3 por columna) y R-01 (ración sugerida)
    if (!estat.rot) return;
    var s = Number(selSetmana.value),
      dia = selDia.value,
      p = ROTACIO.platsDelDia(estat.rot, s, dia);
    [
      ['primers', p.primers],
      ['segons', p.segons],
    ].forEach(function (par) {
      cols[par[0]].forEach(function (f) {
        f.buida();
      });
      par[1].forEach(function (pl, i) {
        if (cols[par[0]][i]) cols[par[0]][i].posa(pl[0], RACIONS.suggereix(pl[0], pl[1]));
      });
    });
    var est = BR.$('#estat-rotacio');
    est.textContent =
      (p.primers.length || p.segons.length
        ? 'Setmana ' + s + ' · ' + cap(dia)
        : 'La rotació no té plats per a aquest dia.') + textFull();
    refresca();
  }
  /* Qué hoja del Excel se ha leído (P-097). R-02 elige la hoja con más días y devuelve solo la rotación, no su nombre:
     aquí se recupera cuál ha ganado (la primera con el máximo de días, igual que la regla) sin tocar la regla. */
  function fullLlegit(libro, graelles, r) {
    var dies = ROTACIO.quantsDies(r.rotacio),
      idx = -1,
      validos = [],
      ocultes = (libro.Workbook && libro.Workbook.Sheets) || [];
    graelles.forEach(function (g, i) {
      try {
        var d = ROTACIO.quantsDies(ROTACIO.llegeix([g]).rotacio);
        validos.push(i);
        if (idx < 0 && d === dies) idx = i;
      } catch {
        /* esta hoja no tiene la forma de una rotación */
      }
    });
    if (idx < 0) return null;
    return {
      nom: libro.SheetNames[idx],
      oculta: !!(ocultes[idx] && ocultes[idx].Hidden),
      ignorats: libro.SheetNames.length - 1,
      rivals: validos.length - 1,
    };
  }
  function textFull() {
    var f = estat.full;
    if (!f) return '';
    return (
      ' · full «' +
      curt(f.nom, 30) +
      '»' +
      (f.oculta ? ' (ocult)' : '') +
      (f.ignorats ? ' · ' + f.ignorats + (f.ignorats === 1 ? ' full ignorat' : ' fulls ignorats') : '')
    );
  }
  function posaRotacio(r, resum, recordada, full) {
    estat.rot = r.rotacio;
    estat.ignorades = r.ignorades;
    estat.noRecordada = recordada === false;
    estat.full = full || null;
    if (resum) estat.delNavegador = false; // `resum` solo llega al cargar un Excel nuevo: ya no es la copia recordada
    preparaSelectors();
    ompleDesDeRotacio();
    if (resum) BR.toast('Rotació carregada: ' + resum + '.');
  }
  function errorRotacio(msg) {
    var e = BR.$('#error-rotacio');
    e.textContent = msg || '';
    e.classList.toggle('oculto', !msg);
  }

  /* Excel de rotación: la librería (lib/xlsx.full.min.js) no se descarga hasta este momento.
     Mientras se pide y se lee, la zona de carga lo dice y no admite otro archivo. */
  var drop = BR.$('#drop'),
    textDrop = BR.$('#drop strong'),
    TEXT_DROP = textDrop.textContent,
    ocupat = false;
  var estRot = BR.$('#estat-rotacio'),
    textEstat = '';
  function posaOcupat(si, missatge) {
    ocupat = si;
    drop.classList.toggle('br-drop--ocupada', si);
    drop.setAttribute('aria-busy', si ? 'true' : 'false');
    textDrop.textContent = si ? missatge : TEXT_DROP;
    if (si) {
      // esqueleto donde saldrá el resultado (decorativo: el estado ya lo dicen aria-busy y el texto de la zona)
      textEstat = estRot.textContent;
      BR.vaciar(estRot).appendChild(
        BR.el(
          'span',
          { class: 'esq-rotacio', 'aria-hidden': 'true' },
          BR.el('span', { class: 'esqueleto esqueleto--linea' }),
          BR.el('span', { class: 'esqueleto esqueleto--linea' }),
        ),
      );
    } else if (estRot.querySelector('.esq-rotacio')) {
      // falló la lectura: vuelve lo que había
      estRot.textContent = textEstat;
    }
  }
  function missatgeError(e, nom) {
    // todo error llega a la persona en catalán; los de la librería de Excel (en inglés) se traducen
    if (e && (e.usuari || e.carrega)) return e.message;
    return (
      "No s'ha pogut llegir «" +
      curt(nom, 60) +
      "»: no és un Excel (.xlsx) vàlid o està malmès. Torna'l a desar des d'Excel i prova-ho de nou."
    );
  }

  function carregaFitxer(files) {
    var f = files[0];
    if (!f) return;
    if (ocupat) {
      BR.toast("Encara s'està llegint el full anterior.");
      return;
    }
    if (files.length > 1)
      BR.toast(
        'Has triat ' + files.length + ' fitxers: només es llegeix el primer, «' + curt(f.name, 40) + '».',
      );
    posaOcupat(true, 'Llegint «' + curt(f.name, 60) + '»…');
    Promise.all([XLSX_DEMANDA.promesa(), f.arrayBuffer()])
      .then(function (res) {
        var XLSX = res[0];
        ROTACIO.comprovaFitxer(new Uint8Array(res[1])); // no es un Excel / está roto / pesa demasiado descomprimido: avisa antes de abrirlo
        var libro = XLSX.read(res[1], { type: 'array', sheetRows: ROTACIO.MAX_FILES }),
          graelles = ROTACIO.graelles(XLSX, libro);
        var r = ROTACIO.llegeix(graelles),
          full = fullLlegit(libro, graelles, r);
        errorRotacio('');
        posaRotacio(
          r,
          ROTACIO.resum(r.rotacio) + (full ? ' (full «' + curt(full.nom, 30) + '»)' : ''),
          recordaRotacio(r, f.name),
          full,
        ); // R-10
      })
      .catch(function (e) {
        errorRotacio(
          missatgeError(e, f.name) +
            (estat.rot ? "\nEs manté la rotació que ja hi havia carregada: el que veus és d'abans." : ''),
        );
        BR.toast(e && e.carrega ? 'No es pot llegir Excel' : 'Rotació no vàlida', 'alerta');
      })
      .then(function () {
        posaOcupat(false);
      });
  }

  selSetmana.addEventListener('change', function () {
    // R-04: cambiar la semana reancla al calendario
    var d = dataValida(inData.value) ? inData.value : avui();
    if (!desa('ancla', JSON.stringify({ dilluns: ROTACIO.dilluns(d), setmana: Number(selSetmana.value) })))
      BR.toast("No s'ha pogut recordar la setmana triada en aquest navegador.", 'alerta');
    ompleDesDeRotacio();
  });
  selDia.addEventListener('change', ompleDesDeRotacio);
  BR.$('#btn-oblida').addEventListener('click', function () {
    alm.borrar('rotacio');
    estat.rot = null;
    estat.ignorades = [];
    estat.noRecordada = false;
    estat.full = null;
    BR.vaciar(selSetmana);
    BR.$('#estat-rotacio').textContent = "Rotació oblidada. Encara no n'hi ha cap de carregada.";
    errorRotacio('');
    refresca();
  });
  BR.zonaArchivos(drop, ['.xlsx', '.xlsm'], carregaFitxer);

  /* ---------- Comprobar y dibujar ---------- */
  /* R-09 · Avisos A1–A5 (solo avisan, no cambian nada) y bloqueos de R-05: sin plato o sin fecha válida no hay cartel */
  function comprova(P, S, iso) {
    var bloq = [],
      rev = [];
    if (!P.length && !S.length) bloq.push("Cal escriure com a mínim el nom d'un plat.");
    if (!dataValida(iso)) bloq.push('La data no és vàlida. Tria-la amb el selector de data.');
    [
      ['1r plat', P],
      ['2n plat', S],
    ].forEach(function (par) {
      // aviso A4
      par[1].forEach(function (p) {
        if (!p[1])
          rev.push(
            '«' + p[0] + '» (' + par[0] + ') no té ració: el cartell sortirà sense ració en aquesta caixa.',
          );
      });
    });
    if (estat.rot) {
      var rd = ROTACIO.platsDelDia(estat.rot, Number(selSetmana.value), selDia.value);
      if (rd.recortats.length)
        rev.push(
          'El dia triat té més de ' +
            ROTACIO.MAX_PLATS +
            ' plats en una columna; no hi caben: ' +
            rd.recortats
              .slice(0, 5)
              .map(function (t) {
                return curt(t, 40);
              })
              .join(', ') +
            (rd.recortats.length > 5 ? ' (+' + (rd.recortats.length - 5) + ' més)' : '') +
            '.',
        ); // aviso A1
      if (estat.ignorades.length) {
        // avisos A2, A5 (D-02), D-04, D-05 y recortes por tope (R.4)
        var ex = estat.ignorades.slice(0, 3).map(function (x) {
          var detall = x.motiu === 'servei desconegut' ? 'servei «' + curt(x.servei, 20) + '»' : x.motiu;
          return x.plat ? '«' + curt(x.plat, 40) + '» (' + detall + ')' : detall;
        });
        var tope = estat.delNavegador && estat.ignorades.length >= ROTACIO.MAX_IGNORADES; // la còpia recordada només guarda els primers 50 avisos (R-10): el nombre real ja no es coneix
        rev.push(
          (estat.ignorades.length === 1
            ? "1 fila de la rotació s'ha ignorat o retallat: "
            : (tope ? 'Almenys ' : '') +
              estat.ignorades.length +
              " files de la rotació s'han ignorat o retallat" +
              (tope ? ' (la còpia recordada només en guarda 50)' : '') +
              ': ') +
            ex.join(', ') +
            (estat.ignorades.length > 3 ? '…' : '') +
            '.',
        );
      }
      if (estat.full && estat.full.oculta)
        rev.push(
          "S'ha llegit el full OCULT «" +
            curt(estat.full.nom, 30) +
            "» de l'Excel (té més dies que els visibles). Comprova que és la rotació vigent abans d'imprimir.",
        ); // P-097
      else if (estat.full && estat.full.rivals)
        rev.push(
          "L'Excel té rotació en " +
            (estat.full.rivals + 1) +
            " fulls; s'ha llegit «" +
            curt(estat.full.nom, 30) +
            '» perquè és el que té més dies. Comprova que és la bona.',
        ); // P-097
      if (estat.noRecordada)
        rev.push(
          "Aquesta rotació no s'ha pogut recordar en aquest navegador (massa gran o sense espai): funciona en aquesta sessió, però caldrà tornar-la a carregar.",
        );
      if (dataValida(iso)) {
        // aviso A3
        var w = ROTACIO.diaSetmana(iso);
        if (ROTACIO.DIES[w] !== selDia.value)
          rev.push(
            'La data del cartell cau en ' +
              NOMS_DIA[w] +
              ' però la rotació mostra ' +
              cap(selDia.value) +
              '. Comprova la data.',
          );
      }
    }
    return { bloq: bloq, rev: rev };
  }

  function senseTic(n) {
    // PASOS.pon marca «hecho» todo paso anterior al actual; aquí se quita el tic que no sería verdad
    var b = BR.$('#pasos .paso[data-pas="' + n + '"]'),
      num = b.querySelector('.paso__n');
    b.classList.remove('paso--hecho');
    BR.vaciar(num).textContent = String(n);
  }

  function refresca() {
    var P = plats('primers'),
      S = plats('segons'),
      iso = inData.value,
      c = comprova(P, S, iso);
    var model = c.bloq.length ? null : CARTEL.disposicio(P, S, iso);
    if (model)
      CARTEL.nomsQueSurten(P, S).forEach(function (n) {
        // aviso A6: no cabe ni a 8 pt (el cartel se dibuja igual que el original, pero el nom se sale de la caixa)
        c.rev.push(
          '«' +
            curt(n, 40) +
            "» no cap a la caixa del cartell ni amb la lletra més petita (8 pt): sortirà tallat. Escurça'l o separa'l amb espais.",
        );
      });
    var escrits = P.length + S.length,
      total = 2 * ROTACIO.MAX_PLATS;
    var blancs = cols.primers.concat(cols.segons).filter(function (f) {
      return !f.valor()[0];
    }).length;
    var cuadres = [
      BR.cuadre(
        'Plats escrits = caixes dibuixades al cartell',
        escrits,
        model ? model.caixes.length : escrits,
      ),
      BR.cuadre(
        'Files del formulari (' +
          total +
          ') = plats escrits + files en blanc (' +
          escrits +
          ' + ' +
          blancs +
          ')',
        total,
        escrits + blancs,
      ),
    ];
    var cuadra = cuadres.every(function (x) {
      return x.ok;
    });

    BR.kpis(BR.$('#kpis'), [
      {
        etiqueta: 'Plats al cartell',
        valor: String(escrits),
        nota: '1r: ' + P.length + ' · 2n: ' + S.length,
      },
      {
        etiqueta: 'Rotació',
        valor: estat.rot
          ? 'S' +
            selSetmana.value +
            ' · ' +
            (ABREV_DIA[ROTACIO.DIES.indexOf(selDia.value)] || cap(selDia.value))
          : '–',
        nota: estat.rot
          ? estat.full
            ? 'full «' + curt(estat.full.nom, 24) + '»'
            : 'carregada'
          : 'no carregada',
      },
      {
        etiqueta: 'Avisos',
        valor: String(c.bloq.length + c.rev.length),
        alerta: c.bloq.length > 0,
        nota: c.bloq.length + ' bloquegen',
      },
      {
        etiqueta: 'Cartell',
        valor: c.bloq.length || !cuadra ? 'Bloquejat' : 'Llest',
        alerta: c.bloq.length > 0 || !cuadra,
      },
    ]);

    // #avisos y #cuadres son zonas aria-live: se vuelven a pintar solo si su contenido cambia, para que el lector de pantalla no los repita a cada tecla
    var firmaAvisos = JSON.stringify([c.bloq, c.rev]);
    if (firmaAvisos !== ultimaFirma.avisos) {
      ultimaFirma.avisos = firmaAvisos;
      var av = BR.vaciar(BR.$('#avisos'));
      c.bloq.forEach(function (m) {
        av.appendChild(BR.el('div', { class: 'br-aviso br-aviso--alerta', text: m }));
      });
      c.rev.forEach(function (m) {
        av.appendChild(BR.el('div', { class: 'br-aviso br-aviso--supuesto', text: m }));
      });
      if (!c.bloq.length && !c.rev.length)
        av.appendChild(BR.el('div', { class: 'br-aviso br-aviso--ok', text: '✓ Tot a punt per imprimir.' }));
    }
    var firmaCuadres = JSON.stringify(
      cuadres.map(function (x) {
        return [x.nombre, x.ok, x.ok ? x.a : x.dif];
      }),
    );
    if (firmaCuadres !== ultimaFirma.cuadres) {
      ultimaFirma.cuadres = firmaCuadres;
      BR.pintarCuadres(BR.$('#cuadres'), cuadres);
    }

    var vista = BR.vaciar(BR.$('#vista'));
    if (model) vista.appendChild(CARTEL_SVG.crear(model));
    else
      vista.appendChild(
        BR.el(
          'div',
          { class: 'br-vacio' },
          BR.el('strong', { text: 'Encara no hi ha cartell' }),
          'Escriu com a mínim un plat i tria una data vàlida.',
        ),
      );
    BR.$('#btn-imprimir').disabled = !model || !cuadra;
    selSetmana.disabled = selDia.disabled = BR.$('#btn-oblida').disabled = !estat.rot; // sin rotación cargada no hay nada que elegir ni que olvidar
    // Diseño v2: la barra de pasos refleja el estado real (rotación y plats → comprovar → cartel)
    var llest = model && cuadra && !c.bloq.length;
    PASOS.pon(
      !escrits ? 2 : llest ? 4 : 3,
      [
        estat.rot ? 'Rotació carregada' : 'Opcional',
        escrits ? escrits + (escrits > 1 ? ' plats' : ' plat') : 'Escriu els plats',
        c.bloq.length
          ? c.bloq.length + ' bloquegen'
          : c.rev.length
            ? c.rev.length + ' per revisar'
            : 'Tot a punt',
        llest ? 'Llest per imprimir' : 'Bloquejat',
      ],
      [1, 2, 3, 4],
    );
    if (!estat.rot) senseTic(1); // la rotación es opcional: sin ninguna cargada, el paso 1 no está «hecho»
    if (llest && c.rev.length) senseTic(3); // con avisos por revisar, «Comprovar» no está cerrado (la barra no bloquea: se puede imprimir igualmente)
    PASOS.titulo(
      dataValida(iso)
        ? 'Cartell del ' + iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4)
        : TITOL_BASE,
    ); // con fecha vacía o no válida vuelve el título general
  }
  PASOS.alClicar(function (n) {
    var el = BR.$(['#t-rot', '#t-plats', '#t-comp', '#t-cartel'][n - 1]);
    if (!el) return;
    el.setAttribute('tabindex', '-1'); // para poder llevar el foco al título de la tarjeta, no solo la vista
    el.scrollIntoView({ block: 'start' });
    el.focus({ preventScroll: true });
  });

  /* ---------- Botones ---------- */
  BR.$('#btn-buida').addEventListener('click', function () {
    cols.primers.concat(cols.segons).forEach(function (f) {
      f.buida();
    });
    inData.value = avui();
    refresca();
  });
  inData.addEventListener('input', refresca);
  BR.$('#btn-imprimir').addEventListener('click', function () {
    var titol = document.title;
    document.title = 'Racions ' + inData.value; // el navegador propone este nombre al guardar el PDF
    window.addEventListener(
      'afterprint',
      function () {
        document.title = titol;
      },
      { once: true },
    );
    window.print();
  });

  /* ---------- Arranque ---------- */
  BR.$('#fecha').textContent = BR.hoy();
  inData.value = avui();
  var guardada = ROTACIO.valida(alm.leer('rotacio', null));
  if (guardada) {
    estat.delNavegador = true;
    posaRotacio(guardada);
  } else {
    var descartada = hiHaGuardat('rotacio'); // hay algo guardado pero no sirve (JSON roto, forma cambiada o demasiado grande): se tira para que no moleste cada vez
    if (descartada) alm.borrar('rotacio');
    BR.$('#estat-rotacio').textContent = descartada
      ? "S'ha descartat la rotació guardada perquè no era vàlida. Torna a carregar l'Excel."
      : 'Encara no hi ha cap rotació carregada.';
    selDia.value = ROTACIO.DIES[ROTACIO.diaSetmana(ROTACIO.diaDeMenu(avui()))];
    refresca();
  }
})();
