/* =====================================================================
   DIÁLOGO · Tipo de los platos (1r / 2n / altres) para la hoja de cocina y la de comedor (R-82).
   DLG.tipusPlats(items, alGuardar): items = [{nom, norm, unitats, actual, sugerit}] -> lo elegido se guarda en el navegador (ALMACEN.platos)
   ===================================================================== */
(function () {
  'use strict';

  var OPCIONES = [
    ['', 'Sense classificar'],
    ['primer', '1r (primer plat)'],
    ['segon', '2n (segon plat)'],
    ['altre', 'Altres (postres, guarnició…)'],
  ];

  DLG.tipusPlats = function (items, alGuardar, titulo) {
    var filas = BR.el('div', { class: 'editor-lista' }),
      selects = [];
    items.forEach(function (it, i) {
      var sel = BR.el('select', { class: 'br-select', id: 'tp-' + i, 'aria-label': 'Tipus de ' + it.nom });
      OPCIONES.forEach(function (o) {
        sel.appendChild(BR.el('option', { value: o[0], text: o[1] }));
      });
      sel.value = it.actual || it.sugerit || '';
      selects.push(sel);
      filas.appendChild(
        BR.el(
          'div',
          { class: 'editor-fila' },
          BR.el('span', {
            class: 'editor-fila__nom',
            text: it.nom + (it.unitats ? '  ·  ' + it.unitats + ' racions' : ''),
          }),
          BR.el('span', { class: 'mut', text: !it.actual && it.sugerit ? 'suggerit' : '' }),
          sel,
        ),
      );
    });
    DLG.crear(
      titulo || 'Classifica els plats',
      BR.el(
        'div',
        null,
        BR.el('p', {
          class: 'mut',
          text: 'Indica si cada plat és un 1r o un 2n: la comanda de cuina els agrupa per tipus i la llista del menjador els posa a la columna que toca. Es recorda per a les properes vegades; pots canviar-ho quan vulguis.',
        }),
        filas,
      ),
      [
        { texto: 'Ara no' },
        {
          texto: 'Desa',
          clase: 'br-btn--primario',
          clic: function () {
            var m = Object.assign({}, ALMACEN.platos.propios());
            items.forEach(function (it, i) {
              if (selects[i].value) m[it.norm] = selects[i].value;
              else delete m[it.norm];
            });
            if (!ALMACEN.platos.guardar(m)) {
              BR.toast('El navegador no ha pogut desar els tipus dels plats.', 'alerta');
              return false;
            }
            alGuardar();
          },
        },
      ],
    );
  };
})();
