/* =====================================================================
   DIÁLOGOS (elemento <dialog> del navegador, sin librerías): confirmar, editar línea, nombre en el tiquet, historial.
   La configuración y la actualización de la tarifa están en dialogos-config.js.
   ===================================================================== */
(function () {
  'use strict';

  var DLG = {},
    n = 0;

  /* Crea y abre un diálogo. botones = [{texto, clase, clic(dialogo) -> false para dejarlo abierto}]. Devuelve el <dialog>. */
  DLG.crear = function (titulo, cuerpo, botones) {
    var id = 'dlg' + ++n;
    var pie = BR.el('div', { class: 'dialogo__pie' });
    var d = BR.el(
      'dialog',
      { class: 'dialogo', 'aria-labelledby': id },
      BR.el('h2', { id: id, class: 'dialogo__cab', text: titulo }),
      BR.el('div', { class: 'dialogo__cuerpo' }, cuerpo),
      pie,
    );
    (botones || []).forEach(function (b) {
      var bt = BR.el('button', { type: 'button', class: 'br-btn ' + (b.clase || ''), text: b.texto });
      bt.addEventListener('click', function () {
        if (!b.clic || b.clic(d) !== false) d.close();
      });
      pie.appendChild(bt);
    });
    d.addEventListener('close', function () {
      d.remove();
    });
    document.body.appendChild(d);
    d.showModal();
    return d;
  };
  DLG.campo = function (etiqueta, input, ayuda) {
    return BR.el(
      'div',
      { class: 'campo' },
      BR.el('label', { class: 'etiqueta-campo', for: input.id, text: etiqueta }),
      input,
      ayuda || null,
    );
  };

  DLG.confirmar = function (titulo, texto, textoBoton, alConfirmar) {
    DLG.crear(titulo, BR.el('p', { text: texto }), [
      { texto: 'Cancel·la' },
      {
        texto: textoBoton,
        clase: 'br-btn--peligro',
        clic: function () {
          alConfirmar();
        },
      },
    ]);
  };

  /* Editar línea: cantidad (R-15: mayor que 0) y tipo (menjar/material). alGuardar() refresca la pantalla. */
  DLG.editarLinea = function (linea, alGuardar) {
    var cant = BR.el('input', {
      class: 'br-input',
      type: 'text',
      inputmode: 'decimal',
      id: 'ed-cant',
      'aria-label': 'Quantitat',
    });
    cant.value = CALC.fmtGComa(linea.cantidad);
    var chk = BR.el('input', { type: 'checkbox', id: 'ed-mat' });
    chk.checked = !!linea.es_material;
    var total = BR.el('div', { class: 'dialogo__total' }),
      err = BR.el('div', { class: 'campo__error oculto', role: 'alert' });
    function pintaTotal() {
      var c = CALC.aNumero(cant.value);
      total.textContent =
        'Total línia: ' + (c === null || c > LIM.MAX_CANTIDAD ? '–' : CALC.fmtEur(c * linea.precio_unitario));
    }
    cant.addEventListener('input', pintaTotal);
    pintaTotal();
    var cuerpo = BR.el(
      'div',
      null,
      BR.el('div', { class: 'dialogo__prod', text: linea.descripcion }),
      BR.el('div', {
        class: 'mut',
        text: CALC.fmt3Coma(linea.precio_unitario) + ' €' + (linea.um ? ' / ' + linea.um.toLowerCase() : ''),
      }),
      DLG.campo('Quantitat', cant),
      BR.el('label', { class: 'check' }, chk, ' És material'),
      total,
      err,
    );
    var d = DLG.crear('Editar línia', cuerpo, [
      { texto: 'Cancel·la' },
      {
        texto: 'Desa els canvis',
        clase: 'br-btn--primario',
        clic: function () {
          var c = CALC.positivo(cant.value);
          // X-01 · mismos topes y mismo mensaje que al afegir una línia (escandall.js, anadir)
          var msg =
            c === null
              ? 'La quantitat ha de ser un número més gran que 0.'
              : c > LIM.MAX_CANTIDAD
                ? 'Massa gran (màxim ' + LIM.miles(LIM.MAX_CANTIDAD) + ').'
                : '';
          if (msg) {
            err.textContent = msg;
            err.classList.remove('oculto');
            cant.setAttribute('aria-invalid', 'true');
            return false;
          }
          linea.cantidad = c;
          linea.es_material = chk.checked;
          alGuardar();
        },
      },
    ]);
    cant.focus();
    cant.select();
    cant.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        d.querySelector('.br-btn--primario').click();
      }
    });
  };

  /* Nombre en el tiquet del cliente: si sale y con qué nombre. No cambia ningún importe. */
  DLG.tiquetLinea = function (linea, alGuardar) {
    var sale = BR.el('input', { type: 'checkbox', id: 'tq-sale' });
    sale.checked = linea.visible_tiquet !== false;
    var nom = BR.el('input', {
      class: 'br-input',
      type: 'text',
      maxlength: 120,
      id: 'tq-nom',
      'aria-label': 'Nom al tiquet',
    });
    nom.value = linea.nombre_tiquet || '';
    var auto = TIQ.nombreSimple(linea.descripcion, !!linea.es_material),
      ayuda = BR.el('div', { class: 'mut' });
    function pinta() {
      nom.disabled = !sale.checked;
      ayuda.textContent = !sale.checked
        ? "No apareixerà al tiquet, però segueix comptant al total i a l'Excel intern."
        : nom.value.trim()
          ? 'Automàtic: «' + auto + '» · buida el camp per tornar-hi.'
          : 'Es farà servir el nom automàtic: «' + auto + '».';
    }
    sale.addEventListener('change', pinta);
    nom.addEventListener('input', pinta);
    pinta();
    DLG.crear(
      'Nom al tiquet del client',
      BR.el(
        'div',
        null,
        BR.el('div', { class: 'etiqueta-campo', text: 'Producte' }),
        BR.el('div', { class: 'dialogo__prod', text: linea.descripcion }),
        BR.el('label', { class: 'check' }, sale, ' Surt al tiquet del client'),
        DLG.campo('Nom al tiquet', nom, ayuda),
      ),
      [
        { texto: 'Cancel·la' },
        {
          texto: 'Desa',
          clase: 'br-btn--primario',
          clic: function () {
            linea.visible_tiquet = sale.checked;
            linea.nombre_tiquet = sale.checked ? nom.value.trim() : linea.nombre_tiquet;
            alGuardar();
          },
        },
      ],
    );
  };

  /* Historial de presupuestos guardados en este navegador */
  DLG.historial = function (alAbrir, alCambiar) {
    var lista = BR.el('div', { class: 'historial' }),
      info = BR.el('div', { class: 'mut' });
    function pinta() {
      var items = HIST.listar();
      BR.vaciar(lista);
      info.textContent =
        items.length +
        (items.length === 1 ? ' pressupost desat' : ' pressupostos desats') +
        ' en aquest navegador';
      if (!items.length)
        lista.appendChild(
          BR.el('div', {
            class: 'br-vacio',
            text: 'Encara no hi ha cap pressupost desat. Només es desa quan prems «Desa».',
          }),
        );
      items.forEach(function (it) {
        var d = it.datos,
          titulo = [d.client, d.esdeveniment].filter(Boolean).join(' · ') || '(sense nom)';
        var det = [
          d.data,
          d.pax ? d.pax + ' comensals' : '',
          (d.linies || []).length + ' línies',
          it.guardat.replace('T', ' '),
        ]
          .filter(Boolean)
          .join(' · ');
        var obrir = BR.el('button', { type: 'button', class: 'br-btn br-btn--primario', text: 'Obre' }),
          borra = BR.el('button', {
            type: 'button',
            class: 'br-btn',
            text: 'Elimina',
            'aria-label': 'Elimina ' + titulo,
          });
        obrir.addEventListener('click', function () {
          alAbrir(ALM.desDeDict(d), null, it.id);
          dlg.close();
        }); // con el id, «Desa» actualiza este y no crea otro (R-46)
        borra.addEventListener('click', function () {
          HIST.eliminar(it.id);
          pinta();
          alCambiar();
        });
        lista.appendChild(
          BR.el(
            'div',
            { class: 'historial__fila' },
            BR.el(
              'div',
              null,
              BR.el('div', { class: 'historial__titulo', text: titulo }),
              BR.el('div', { class: 'mut', text: det }),
            ),
            BR.el('div', { class: 'br-acciones' }, obrir, borra),
          ),
        );
      });
    }
    var exp = BR.el('button', { type: 'button', class: 'br-btn', text: 'Exporta una còpia (.json)' }),
      imp = BR.el('button', { type: 'button', class: 'br-btn', text: 'Importa una còpia…' });
    exp.addEventListener('click', function () {
      BR.descargar(
        HIST.exportarTexto(),
        'Historial escandalls ' + HIST.ahoraIso().slice(0, 10) + '.json',
        'application/json',
      );
    });
    imp.addEventListener('click', function () {
      BR.elegirArchivos(['.json'], false)
        .then(function (fs) {
          if (fs[0].size > LIM.MAX_BYTES_COPIA)
            throw new Error('La còpia és massa gran (màxim ' + (LIM.MAX_BYTES_COPIA >> 20) + ' MB).');
          return fs[0].text();
        })
        .then(function (t) {
          var r = HIST.importarTexto(t);
          BR.toast(
            'Còpia importada: ' +
              r.nuevos +
              ' nous' +
              (r.descartados ? ' · ' + r.descartados + ' descartats per no ser vàlids' : '') +
              '.',
          );
          pinta();
          alCambiar();
        })
        .catch(function (e) {
          BR.toast("No s'ha pogut importar la còpia: " + LIM.traduce(e), 'alerta');
        });
    });
    var dlg = DLG.crear(
      'Historial',
      BR.el('div', null, info, BR.el('div', { class: 'br-acciones br-mt' }, exp, imp), lista),
      [{ texto: 'Tanca' }],
    );
    pinta();
  };

  window.DLG = DLG;
})();
