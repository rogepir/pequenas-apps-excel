/* =====================================================================
   DIÁLOGOS (elemento <dialog> del navegador, sin librerías) y editores del Motor RR:
   confirmar, renombrar plato, editor del tarifario de esmorzars y editor de correos de comensales.
   ===================================================================== */
(function () {
  'use strict';

  var DLG = {},
    n = 0,
    C = window.COMUN;

  /* Crea y abre un diálogo. botones = [{texto, clase, clic(dialogo) -> false para dejarlo abierto}]. */
  DLG.crear = function (titulo, cuerpo, botones) {
    var id = 'dlg' + ++n,
      pie = BR.el('div', { class: 'dialogo__pie' });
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
  DLG.confirmar = function (titulo, texto, botonTexto, alConfirmar, peligro) {
    DLG.crear(titulo, BR.el('p', { class: 'tarea-pre', text: texto }), [
      { texto: 'Cancel·la' },
      {
        texto: botonTexto,
        clase: peligro ? 'br-btn--peligro' : 'br-btn--primario',
        clic: function () {
          alConfirmar();
        },
      },
    ]);
  };
  DLG.aviso = function (titulo, texto) {
    DLG.crear(titulo, BR.el('p', { class: 'tarea-pre', text: texto }), [
      { texto: "D'acord", clase: 'br-btn--primario' },
    ]);
  };

  /* ---------- Cambiar el nombre de un plato (solo para esta comanda) ---------- */
  DLG.nombrePlato = function (actual, alAceptar) {
    var inp = BR.el('input', { class: 'br-input', type: 'text', id: 'np-nom', maxlength: 120 }),
      err = BR.el('div', { class: 'campo__error oculto', role: 'alert' });
    inp.value = actual;
    var d = DLG.crear(
      'Canviar el nom del plat',
      BR.el(
        'div',
        null,
        BR.el('p', { class: 'mut', text: "Només per a la comanda d'avui. El fitxer original no es toca." }),
        BR.el('div', { class: 'etiqueta-campo', text: 'Al fitxer hi diu' }),
        BR.el('div', { class: 'dialogo__prod', text: actual.toUpperCase() }),
        DLG.campo('Nom correcte', inp),
        err,
      ),
      [
        { texto: 'Cancel·la' },
        {
          texto: 'Accepta',
          clase: 'br-btn--primario',
          clic: function () {
            if (!inp.value.trim()) {
              err.textContent = 'Escriu el nom del plat.';
              err.classList.remove('oculto');
              return false;
            }
            alAceptar(inp.value.trim());
          },
        },
      ],
    );
    inp.focus();
    inp.select();
    inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        d.querySelector('.br-btn--primario').click();
      }
    });
  };

  /* ---------- Editor del tarifario (R-30) ---------- */
  DLG.tarifari = function (suggerits, alGuardar) {
    var preus = Object.assign({}, ALMACEN.tarifari.leer()),
      lista = BR.el('div', { class: 'editor-lista' });
    var nom = BR.el('input', {
      class: 'br-input',
      type: 'text',
      id: 'tf-nom',
      placeholder: 'Nom del producte (p. ex. KIWI)',
      maxlength: 60,
    });
    var preu = BR.el('input', {
        class: 'br-input',
        type: 'text',
        id: 'tf-preu',
        placeholder: '0,00',
        inputmode: 'decimal',
      }),
      err = BR.el('div', { class: 'campo__error oculto', role: 'alert' });
    function pinta() {
      BR.vaciar(lista);
      Object.keys(preus)
        .sort()
        .forEach(function (k) {
          var ed = BR.el('button', {
              type: 'button',
              class: 'br-btn',
              text: 'Edita',
              'aria-label': 'Edita ' + k,
            }),
            el = BR.el('button', {
              type: 'button',
              class: 'br-btn br-btn--peligro',
              text: '✕',
              'aria-label': 'Elimina ' + k,
            });
          ed.addEventListener('click', function () {
            nom.value = k;
            preu.value = C.num(preus[k], 2);
            preu.focus();
          });
          el.addEventListener('click', function () {
            delete preus[k];
            pinta();
          });
          lista.appendChild(
            BR.el(
              'div',
              { class: 'editor-fila' },
              BR.el('span', { class: 'editor-fila__nom', text: k }),
              BR.el('span', { class: 'num', text: C.eur(preus[k]) }),
              BR.el('span', { class: 'acciones-linea' }, ed, el),
            ),
          );
        });
    }
    pinta();
    function desaProducte() {
      var p = (function (t) {
          var m = /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/.exec(String(t).trim());
          return m ? Number(m[0].replace(',', '.')) : null;
        })(preu.value),
        k = nom.value.trim().toUpperCase();
      var msg = !k
        ? 'Escriu el nom del producte.'
        : !LIM.enRango(p, LIM.MAX_PREU)
          ? 'El preu ha de ser un número entre 0 i ' + LIM.MAX_PREU + '.'
          : '';
      err.textContent = msg;
      err.classList.toggle('oculto', !msg);
      if (msg) return;
      preus[k] = p;
      nom.value = '';
      preu.value = '';
      pinta();
      nom.focus();
    }
    var sug = BR.el('div', { class: 'editor-sug' });
    if (suggerits && suggerits.length) {
      sug.appendChild(
        BR.el('p', {
          class: 'mut',
          text: "Productes que l'últim fitxer no ha sabut tarifar (clic per afegir-los):",
        }),
      );
      suggerits.forEach(function (s) {
        var b = BR.el('button', { type: 'button', class: 'br-btn', text: s });
        b.addEventListener('click', function () {
          nom.value = s;
          preu.focus();
        });
        sug.appendChild(b);
      });
    }
    var bAfegir = BR.el('button', { type: 'button', class: 'br-btn', text: 'Desa el producte' });
    bAfegir.addEventListener('click', desaProducte);
    var editor = DLG.crear(
      'Tarifari de productes',
      BR.el(
        'div',
        null,
        BR.el('p', {
          class: 'mut',
          text: "Preu per unitat dels extres d'esmorzar. Quan un producte no hi és, es cobra el preu genèric. Guanya el nom més llarg que encaixi.",
        }),
        sug,
        BR.el('div', { class: 'rejilla-campos' }, DLG.campo('Producte', nom), DLG.campo('Preu (€)', preu)),
        BR.el('div', { class: 'br-acciones br-mt' }, bAfegir),
        err,
        lista,
      ),
      // F3-14 · «Restaura» devuelve false: el editor sigue abierto mientras se confirma (antes se cerraba y, al cancelar, los cambios sin guardar se perdían). Solo se cierra si se confirma.
      [
        {
          texto: 'Restaura el de fàbrica',
          clic: function () {
            DLG.confirmar(
              'Restaurar el tarifari',
              'Es perdran els canvis i es tornarà al tarifari de fàbrica.',
              'Restaura',
              function () {
                ALMACEN.tarifari.restaurar();
                alGuardar();
                editor.close();
              },
              true,
            );
            return false;
          },
        },
        { texto: 'Cancel·la' },
        {
          texto: 'Desa-ho tot',
          clase: 'br-btn--primario',
          clic: function () {
            if (!ALMACEN.tarifari.guardar(preus)) return false;
            alGuardar();
            BR.toast('Tarifari desat (' + Object.keys(preus).length + ' productes).');
          },
        },
      ],
    );
  };

  /* ---------- Editor de correos de comensales (R-03) ---------- */
  DLG.correus = function (pendents, alGuardar) {
    var mapa = Object.assign({}, ALMACEN.correus.leer()),
      lista = BR.el('div', { class: 'editor-lista' }),
      pend = (pendents || []).slice();
    var mail = BR.el('input', {
      class: 'br-input',
      type: 'text',
      id: 'co-mail',
      placeholder: 'correu@exemple.com',
      maxlength: 120,
      autocomplete: 'off',
    });
    var tipus = BR.el(
      'select',
      { class: 'br-select', id: 'co-tipus' },
      BR.el('option', { value: 'res', text: 'Residència' }),
      BR.el('option', { value: 'col', text: 'Col·legi / personal' }),
    );
    var err = BR.el('div', { class: 'campo__error oculto', role: 'alert' }),
      cajaPend = BR.el('div', { class: 'editor-sug' });
    function valido(m) {
      return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m);
    }
    function pinta() {
      BR.vaciar(lista);
      Object.keys(mapa).forEach(function (h) {
        var el = BR.el('button', {
          type: 'button',
          class: 'br-btn br-btn--peligro',
          text: '✕',
          'aria-label': 'Elimina el correu ' + h.slice(0, 8),
        });
        el.addEventListener('click', function () {
          delete mapa[h];
          pinta();
        });
        lista.appendChild(
          BR.el(
            'div',
            { class: 'editor-fila' },
            BR.el('span', { class: 'editor-fila__nom', text: 'correu protegit · empremta ' + h.slice(0, 8) }),
            BR.el('span', {
              class: 'br-chip ' + (mapa[h] ? 'br-chip--activo' : 'br-chip--neutro'),
              text: mapa[h] ? 'Residència' : 'Col·legi',
            }),
            BR.el('span', { class: 'acciones-linea' }, el),
          ),
        );
      });
      if (!Object.keys(mapa).length)
        lista.appendChild(BR.el('div', { class: 'br-vacio', text: 'No hi ha cap correu a la llista.' }));
      BR.vaciar(cajaPend);
      if (pend.length) {
        cajaPend.appendChild(
          BR.el('p', {
            class: 'mut',
            text: "Correus de l'últim fitxer que no consten a la llista (compten com a Col·legi):",
          }),
        );
        pend.slice().forEach(function (m) {
          var r = BR.el('button', { type: 'button', class: 'br-btn', text: 'Residència' }),
            c = BR.el('button', { type: 'button', class: 'br-btn', text: 'Col·legi' });
          r.addEventListener('click', function () {
            mapa[COR.huella(m)] = true;
            pend.splice(pend.indexOf(m), 1);
            pinta();
          });
          c.addEventListener('click', function () {
            mapa[COR.huella(m)] = false;
            pend.splice(pend.indexOf(m), 1);
            pinta();
          });
          cajaPend.appendChild(
            BR.el(
              'div',
              { class: 'editor-fila' },
              BR.el('span', { class: 'editor-fila__nom', text: m }),
              BR.el('span', { class: 'acciones-linea' }, r, c),
            ),
          );
        });
      }
    }
    pinta();
    var bAdd = BR.el('button', { type: 'button', class: 'br-btn', text: 'Afegeix el correu' });
    bAdd.addEventListener('click', function () {
      var m = mail.value.trim().toLowerCase(),
        msg = valido(m) ? '' : 'Escriu un correu vàlid (nom@domini.example).';
      err.textContent = msg;
      err.classList.toggle('oculto', !msg);
      if (msg) return;
      mapa[COR.huella(m)] = tipus.value === 'res';
      mail.value = '';
      pinta();
      mail.focus();
    });
    var editor = DLG.crear(
      'Correus de comensals',
      BR.el(
        'div',
        null,
        BR.el('p', {
          class: 'mut',
          text: 'Els correus @resi.demo.example i @cole.demo.example es reconeixen sols. Aquí només van els personals (de proveïdors públics). Per privacitat, el navegador no guarda el correu: només una empremta que permet reconèixer-lo.',
        }),
        cajaPend,
        BR.el('div', { class: 'rejilla-campos' }, DLG.campo('Correu', mail), DLG.campo('Tipus', tipus)),
        BR.el('div', { class: 'br-acciones br-mt' }, bAdd),
        err,
        lista,
      ),
      [
        {
          texto: 'Restaura la llista de fàbrica',
          clic: function () {
            DLG.confirmar(
              'Restaurar la llista',
              'Es perdran els canvis i es tornarà a la llista de fàbrica.',
              'Restaura',
              function () {
                ALMACEN.correus.restaurar();
                alGuardar();
                editor.close();
              },
              true,
            );
            return false;
          },
        },
        { texto: 'Cancel·la' },
        {
          texto: 'Desa-ho tot',
          clase: 'br-btn--primario',
          clic: function () {
            if (!ALMACEN.correus.guardar(mapa)) return false;
            alGuardar();
            BR.toast('Llista de correus desada (' + Object.keys(mapa).length + ').');
          },
        },
      ],
    );
  };

  window.DLG = DLG;
})();
