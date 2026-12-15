/* Activació de producte · INTERFAZ (F-2c). Las reglas (R-27 … R-45) están en activacio-reglas.js (global ACT) y el .xlsx en activacio-excel.js (ACX);
   elegir el producto, en activacio-buscar.js (ACT_SEL), sobre la tarifa y el buscador del generador de escandalls.
   Flujo: 1 tria el producte → 2 omple les dades → 3 revisa la ronda → 4 genera l'Excel.
   Reglas que viven aquí (la lógica es de ACT; la pantalla solo la enseña y la llama):
   R-27 anadir() y el aviso de ronda plena · R-28 generar() toma la ronda siguiente SOLO cuando el archivo ya está descargado ·
   R-32.1 sin valor por defecto: tras añadir, Incloure/Excloure se vuelve a dejar sin elegir · R-36 el último centro se recuerda por su código de centro ·
   R-41 la ficha avisa en amarillo del precio 0 · R-44 beforeunload con la ronda a medias · R-45 aviso permanente de los títulos provisionales. */
(function () {
  'use strict';

  // G: tarifa en uso (bd), selección en curso (sel), la ronda (inmutable: ACT devuelve una nueva cada vez), `generando` = se está construyendo el archivo,
  // `mensajes` = lo que se dice bajo «Genera l'Excel» (resultado o motivos de rechazo)
  var $ = BR.$,
    alm = BR.almacen('escandalls'),
    CLAVE_CENTRO = 'activacio_centre';
  var G = { bd: null, ronda: ACT.rondaVacia(), generando: false, mensajes: [], sel: null };
  var TITULOS_PASO = ['#t-prod', '#t-dades', '#t-ronda', '#t-excel'];
  var AVISO_PROVISIONAL =
    "Els títols de les columnes de l'Excel són d'exemple: adapta'ls a la plantilla que et demanin abans d'enviar l'arxiu.";
  var AVISO_SUPUESTAS =
    "Hi ha regles d'aquesta pestanya marcades com a Supuestes, pendents que les confirmis (docs/REGLAS_NEGOCIO.md: R-29, R-30.1, R-31.1, R-32.1, R-37, R-39, R-42, R-43, R-45).";

  function nProductos(n) {
    return n + (n === 1 ? ' producte' : ' productes');
  }
  function centroActual() {
    return ACT.buscarCentro($('#sel-centre').value);
  }
  function aviso(gravedad, texto) {
    return BR.el('div', { class: 'br-aviso br-aviso--' + gravedad, text: texto });
  }
  function datos(items) {
    // [[etiqueta, valor]] -> <dl> (la ficha del producto y el resumen del archivo)
    var d = BR.el('dl', { class: 'ficha__lista' });
    items.forEach(function (it) {
      d.appendChild(
        BR.el('div', { class: 'ficha__item' }, BR.el('dt', { text: it[0] }), BR.el('dd', { text: it[1] })),
      );
    });
    return d;
  }

  /* ---------- Centro (R-35, R-36) ---------- */
  function poblarCentros() {
    var sel = BR.vaciar($('#sel-centre')),
      rec = ACT.centroRecordado(alm.leer(CLAVE_CENTRO, null)); // R-36: lo guardado pasa otra vez por la lista
    sel.appendChild(BR.el('option', { value: '', text: 'Tria un centre…' }));
    ACT.CENTROS.forEach(function (c) {
      sel.appendChild(BR.el('option', { value: c.codigo, text: ACT.descripcionCentro(c) }));
    });
    sel.value = rec ? rec.codigo : '';
  }

  /* ---------- Ficha del producto (R-41) ---------- */
  function pintaFicha(oferta) {
    var z = BR.vaciar($('#ficha')),
      f = oferta ? ACT.ficha(oferta) : null;
    z.classList.toggle('oculto', !f);
    $('#ref-prod').textContent = f && f.ok ? f.ficha.cod_articulo + ' · ' + f.ficha.articulo : '';
    if (!f) return;
    if (!f.ok) {
      f.motivos.forEach(function (m) {
        z.appendChild(aviso('alerta', m.texto));
      });
      return;
    }
    var d = f.ficha;
    z.appendChild(
      datos([
        ['Article', d.cod_articulo + ' · ' + d.articulo],
        ['Proveïdor', d.cod_proveedor + ' · ' + d.proveedor],
        [
          'Preu',
          d.precio > 0
            ? CALC.fmt3Coma(d.precio) + ' €' + (d.um ? ' / ' + d.um.toLowerCase() : '')
            : '0 € (sense preu)',
        ],
        ['Unitat de mesura', d.um || '–'],
        ['Data de la tarifa', ACT.textoFecha(d.fecha_desde) || '–'],
      ]),
    );
    f.avisos.forEach(function (a) {
      z.appendChild(aviso('supuesto', a.texto));
    }); // PRECIO_CERO
  }

  /* ---------- Añadir a la ronda (R-27, R-33, R-37) ---------- */
  var CAMPOS_ERROR = {
    INICIO: ['#in-inici', '#err-inici'],
    FIN: ['#in-fi', '#err-fi'],
    ACCION: [null, '#err-accio'],
  };
  function limpiaErrores() {
    ['#err-inici', '#err-fi', '#err-accio', '#err-afegir'].forEach(function (s) {
      $(s).textContent = '';
      $(s).classList.add('oculto');
    });
    ['#in-inici', '#in-fi'].forEach(function (s) {
      $(s).setAttribute('aria-invalid', 'false');
    });
  }
  function mostrarMotivos(motivos) {
    // cada motivo va junto al campo que lo causa; el resto, junto al botón
    var primero = null;
    motivos.forEach(function (m) {
      var c = CAMPOS_ERROR[m.codigo.split('_')[0]],
        z = $(c ? c[1] : '#err-afegir');
      z.textContent = (z.textContent ? z.textContent + ' ' : '') + m.texto;
      z.classList.remove('oculto');
      if (c && c[0]) $(c[0]).setAttribute('aria-invalid', 'true');
      if (c && !primero) primero = c[0] || '#rd-incluir';
    });
    if (primero) $(primero).focus();
    else BR.toast($('#err-afegir').textContent, 'alerta');
  }
  function anadir() {
    var oferta = G.sel.oferta(),
      marcado = document.querySelector('input[name="accio"]:checked');
    if (G.generando || !oferta) return;
    limpiaErrores();
    var r = ACT.anadir(G.ronda, {
      producto: oferta,
      fecha_inicio: $('#in-inici').value,
      fecha_fin: $('#in-fi').value,
      accion: marcado ? marcado.value : '',
    });
    if (!r.ok) {
      mostrarMotivos(r.motivos);
      return;
    }
    G.ronda = r.ronda;
    G.mensajes = [];
    G.sel.reiniciar(); // alLimpiar() repinta
    $('#rd-incluir').checked = false;
    $('#rd-excluir').checked = false; // R-32.1: no se hereda la acción del producto anterior (las fechas sí se quedan: suelen ser las mismas)
    refrescar();
    BR.toast(
      'Afegit a la ronda: ' + r.linea.articulo + (r.avisos.length ? ' (sense preu a la tarifa).' : '.'),
    );
    G.sel.enfocar();
  }
  function quitar(i) {
    var r = G.generando ? { ok: false } : ACT.quitar(G.ronda, i);
    if (!r.ok) return;
    G.ronda = r.ronda;
    G.mensajes = [];
    refrescar();
    var botones = document.querySelectorAll('#tabla-ronda .btn-treu');
    if (botones.length) botones[Math.min(i, botones.length - 1)].focus();
    else G.sel.enfocar(); // el foco no se pierde al quitar una línea
  }

  /* ---------- Generar (R-28) ---------- */
  function motivosAMensajes(motivos, prefijo) {
    return motivos.map(function (m) {
      return {
        gravedad: 'alerta',
        texto: (prefijo || '') + (m.linea ? 'Línia ' + m.linea + ': ' : '') + m.texto,
      };
    });
  }
  function generar() {
    if (G.generando || !ACT.hayPendiente(G.ronda)) return;
    var res = ACT.generar(G.ronda, centroActual() ? centroActual().codigo : '', new Date());
    if (!res.ok) {
      G.mensajes = motivosAMensajes(res.motivos);
      refrescar();
      return;
    } // la ronda se conserva
    G.generando = true;
    G.mensajes = [];
    refrescar();
    ACX.descargar(res).then(function (r) {
      G.generando = false;
      if (!r.ok) {
        G.mensajes = motivosAMensajes(r.motivos, "No s'ha generat l'Excel (la ronda es conserva). ");
        refrescar();
        return;
      }
      G.ronda = res.rondaSiguiente; // R-28: la ronda se vacía SOLO ahora, con el archivo ya entregado
      G.mensajes = [
        {
          gravedad: 'ok',
          texto:
            'Excel generat: «' +
            r.archivo +
            '» (' +
            nProductos(res.n) +
            "). Mira a la carpeta Baixades. La ronda s'ha buidat: la següent comença de zero.",
        },
      ];
      refrescar();
      G.sel.enfocar();
    });
  }
  function buidar() {
    var n = G.ronda.length;
    if (G.generando || !n) return;
    DLG.confirmar(
      'Buida la ronda',
      "S'eliminaran els " + nProductos(n) + ' de la ronda. No es pot desfer.',
      'Buida la ronda',
      function () {
        G.ronda = ACT.rondaVacia();
        G.mensajes = [];
        refrescar();
        G.sel.enfocar();
      },
    );
  }

  /* ---------- Repintado ---------- */
  function celdaDoble(nombre, codigo) {
    return BR.el(
      'td',
      { class: 'celda-doble' },
      BR.el('span', { class: 'celda-doble__nom', text: nombre }),
      BR.el('span', { class: 'celda-doble__cod', text: codigo }),
    );
  }
  function pintaTabla() {
    var r = G.ronda,
      cont = BR.vaciar($('#tabla-ronda'));
    cont.classList.toggle('oculto', !r.length);
    $('#vacio-ronda').classList.toggle('oculto', r.length > 0);
    if (!r.length) return;
    var cab = BR.el('tr');
    ['#', 'Article', 'Proveïdor', 'Inici', 'Fi', 'Acció', 'Avís'].forEach(function (t) {
      cab.appendChild(BR.el('th', { scope: 'col', text: t }));
    });
    cab.appendChild(BR.el('th', { scope: 'col' }, BR.el('span', { class: 'solo-lector', text: 'Accions' })));
    var cuerpo = BR.el('tbody');
    r.forEach(function (l, i) {
      var treu = BR.el('button', {
        type: 'button',
        class: 'br-btn br-btn--peligro btn-treu',
        text: 'Treu',
        'aria-label': 'Treu «' + l.articulo + '» de la ronda',
      });
      treu.disabled = G.generando;
      treu.addEventListener('click', function () {
        quitar(i);
      });
      cuerpo.appendChild(
        BR.el(
          'tr',
          { class: l.precio > 0 ? '' : 'br-fila-incidencia' },
          BR.el('td', { class: 'num', text: String(i + 1) }),
          celdaDoble(l.articulo, l.cod_articulo),
          celdaDoble(l.proveedor, l.cod_proveedor),
          BR.el('td', { text: ACT.textoFecha(l.fecha_inicio) }),
          BR.el('td', { text: ACT.textoFin(l.fecha_fin) }),
          BR.el(
            'td',
            null,
            BR.el('span', {
              class: 'br-chip ' + (l.accion === 'INCLUIR' ? 'br-chip--ok' : 'br-chip--neutro'),
              text: l.accion,
            }),
          ),
          BR.el(
            'td',
            null,
            l.precio > 0
              ? null
              : BR.el('span', {
                  class: 'br-chip br-chip--vigilar',
                  text: 'Preu 0',
                  title: 'Sense preu a la tarifa',
                }),
          ),
          BR.el('td', { class: 'acciones-linea' }, treu),
        ),
      );
    });
    cont.appendChild(
      BR.el(
        'div',
        { class: 'br-tabla-wrap' },
        BR.el(
          'table',
          { class: 'br-tabla', 'aria-label': 'Productes de la ronda' },
          BR.el('thead', null, cab),
          cuerpo,
        ),
      ),
    );
  }
  function avisosRonda(centro) {
    // [{gravedad:'alerta'|'supuesto', texto, bloquea}]
    var r = G.ronda,
      a = [],
      sinPrecio = r.filter(function (l) {
        return !(l.precio > 0);
      }).length;
    if (r.length >= ACT.MAX_PRODUCTOS)
      a.push({ gravedad: 'supuesto', texto: ACT.anadir(r, null).motivos[0].texto }); // R-27: el texto lo da ACT
    if (r.length && !centro)
      a.push({
        gravedad: 'alerta',
        bloquea: true,
        texto: "Tria un centre (a «2 · Omple les dades») abans de generar l'Excel.",
      });
    if (sinPrecio)
      a.push({
        gravedad: 'supuesto',
        texto:
          sinPrecio +
          (sinPrecio === 1 ? ' producte està' : ' productes estan') +
          ' sense preu a la tarifa (marcats «Preu 0»): comprova que no en falti el preu.',
      });
    return a;
  }
  function pintaPasos(centro) {
    var n = G.ronda.length,
      of = G.sel.oferta(),
      nom = of ? of.articulo.trim().slice(0, 30) : '';
    PASOS.pon(
      of ? 2 : !n ? 1 : centro ? 4 : 3,
      [
        nom || (n ? 'Fet' : 'Tria un producte'),
        of ? 'Dates i acció' : '',
        n ? nProductos(n) : 'Cap producte encara',
        n && centro ? 'Llest per generar' : n ? 'Falta triar el centre' : '',
      ],
      [1, 2, 3, 4],
    );
  }
  function refrescar() {
    var r = G.ronda,
      n = r.length,
      centro = centroActual(),
      av = avisosRonda(centro),
      pend = ACT.hayPendiente(r),
      nInc = r.filter(function (l) {
        return l.accion === 'INCLUIR';
      }).length;
    var bloquea = av.some(function (a) {
      return a.bloquea;
    });
    BR.kpis($('#kpis'), [
      {
        etiqueta: 'Productes a la ronda',
        valor: n + ' / ' + ACT.MAX_PRODUCTOS,
        nota: n >= ACT.MAX_PRODUCTOS ? 'ronda plena' : "n'hi caben " + (ACT.MAX_PRODUCTOS - n) + ' més',
      },
      { etiqueta: 'Incloure / Excloure', valor: nInc + ' / ' + (n - nInc), nota: 'INCLUIR / EXCLUIR' },
      { etiqueta: 'Centre', valor: centro ? centro.codigo : '–', nota: centro ? centro.nombre : 'cap triat' },
      {
        etiqueta: 'Avisos',
        valor: String(av.length),
        alerta: bloquea,
        nota: bloquea ? 'falta el centre' : 'cap bloqueja',
      },
    ]);
    var chip = $('#chip-pendent'); // R-44: lo mismo que avisa al cerrar la pestaña
    chip.textContent = pend ? 'Ronda a mitges · ' + nProductos(n) : '';
    chip.classList.toggle('oculto', !pend);
    var zg = BR.vaciar($('#avisos-generales'));
    if (!G.bd)
      zg.appendChild(
        aviso(
          'alerta',
          "No hi ha cap tarifa carregada (falta datos/tarifa.js): no es pot triar cap producte. Carrega-la des del generador d'escandalls (Configuració).",
        ),
      );
    zg.appendChild(aviso('supuesto', AVISO_SUPUESTAS));
    $('#info-centre').textContent = centro
      ? 'Codi ' + centro.codigo + " · descripció a l'Excel: " + ACT.descripcionCentro(centro)
      : "Surt a totes les files de l'Excel.";
    $('#n-ronda').textContent = n ? nProductos(n) + ' de ' + ACT.MAX_PRODUCTOS : '';
    var za = BR.vaciar($('#avisos-ronda'));
    av.forEach(function (a) {
      za.appendChild(aviso(a.gravedad, a.texto));
    });
    pintaTabla();
    var nombre = ACT.nombreArchivo(new Date()),
      zr = BR.vaciar($('#resum-excel'));
    if (n)
      zr.appendChild(
        datos([
          ['Arxiu', nombre.ok ? nombre.nombre : '–'],
          ['Productes', String(n)],
          ['Centre', centro ? ACT.descripcionCentro(centro) : 'cap triat'],
          ['Fulles', ACT.HOJA_SOLICITUD + ' · ' + ACT.HOJA_CARGA],
        ]),
      );
    else zr.appendChild(BR.el('p', { class: 'mut', text: 'Encara no hi ha res per generar.' }));
    var ze = BR.vaciar($('#avisos-excel'));
    ze.appendChild(aviso('supuesto', AVISO_PROVISIONAL));
    G.mensajes.forEach(function (m) {
      ze.appendChild(aviso(m.gravedad, m.texto));
    });
    $('#btn-add').disabled = G.generando || !G.sel.oferta();
    $('#btn-excel').disabled = G.generando || !n || !centro;
    $('#btn-excel').textContent = G.generando ? 'Generant…' : "Genera l'Excel";
    $('#btn-buida').disabled = G.generando || !n;
    pintaPasos(centro);
  }

  /* ---------- Tarifa (R-24: la del navegador, si hay una propia, sustituye a la de la carpeta) ---------- */
  function usarTarifa(d) {
    G.bd = d ? TARIFA.crearBD(d) : null;
    $('#in-prod').disabled = !G.bd;
    G.sel.reiniciar();
    refrescar();
  }

  /* ---------- Arranque ---------- */
  G.sel = ACT_SEL.crear({
    prov: $('#in-prov'),
    listaProv: $('#lista-prov'),
    prod: $('#in-prod'),
    listaProd: $('#lista-prod'),
    info: $('#info-sel'),
    bd: function () {
      return G.bd;
    },
    alElegir: function (of) {
      limpiaErrores();
      pintaFicha(of);
      refrescar();
      $('#in-inici').focus();
    },
    alLimpiar: function () {
      pintaFicha(null);
      refrescar();
    },
  });
  poblarCentros();
  $('#sel-centre').addEventListener('change', function () {
    var v = ACT.valorARecordar(this.value);
    if (v) alm.guardar(CLAVE_CENTRO, v);
    G.mensajes = [];
    refrescar();
  }); // R-36
  $('#btn-add').addEventListener('click', anadir);
  $('#btn-excel').addEventListener('click', generar);
  $('#btn-buida').addEventListener('click', buidar);
  ['#in-inici', '#in-fi'].forEach(function (s) {
    $(s).addEventListener('input', function () {
      this.setAttribute('aria-invalid', 'false');
      var e = $(s === '#in-inici' ? '#err-inici' : '#err-fi');
      e.textContent = '';
      e.classList.add('oculto');
    });
    $(s).addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        anadir();
      }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="accio"]'), function (x) {
    x.addEventListener('change', function () {
      $('#err-accio').textContent = '';
      $('#err-accio').classList.add('oculto');
    });
  });
  PASOS.alClicar(function (n) {
    var t = document.querySelector(TITULOS_PASO[n - 1]);
    if (t) t.scrollIntoView({ block: 'start' });
  });
  window.addEventListener('beforeunload', function (ev) {
    if (ACT.hayPendiente(G.ronda)) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  }); // R-44 · no perder la ronda por cerrar la pestaña
  try {
    if (window.TARIFA_DATOS) {
      if (!TARIFA.validar(window.TARIFA_DATOS)) throw new Error('el format no és el esperat');
      usarTarifa(TARIFA.sanear(window.TARIFA_DATOS));
    }
  } catch (e) {
    BR.toast("La tarifa no s'ha pogut llegir: " + e.message, 'alerta');
  }
  TARIFA_ALM.leer().then(function (d) {
    if (d === false) {
      TARIFA_ALM.borrar();
      BR.toast(
        "La tarifa desada en aquest navegador no és vàlida i s'ha descartat: es fa servir la de la carpeta.",
        'alerta',
      );
      return;
    }
    if (!d) return;
    try {
      usarTarifa(d);
      BR.toast('Tarifa pròpia carregada: ' + d.meta.origen + '.');
    } catch (e) {
      BR.toast("La tarifa desada no s'ha pogut llegir: " + e.message, 'alerta');
    }
  });
  $('#fecha').textContent = BR.hoy();
  $('#in-prod').disabled = !G.bd;
  refrescar();
})();
