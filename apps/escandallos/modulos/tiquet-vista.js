/* =====================================================================
   TIQUET DEL CLIENTE · vista imprimible (sustituye al PDF de reportlab: se imprime o se guarda como PDF desde el navegador).
   Muestra solo nombres de productos y el TOTAL sin IVA; sin cantidades, sin precios unitarios, sin beneficio ni mano de obra.
   Diseño: marco redondeado con sombra, franja de color con el nombre de la app, bloques MENJAR / MATERIAL, caja del TOTAL.
   TV.crear(escandall, resultado, fechaHoy) -> elemento DOM (todo con textContent). Nombres y orden: R-09 y R-10 (tiquet-reglas.js).
   ===================================================================== */
(function () {
  'use strict';

  var TV = {};

  TV.crear = function (esc, res, fechaHoy) {
    var datos = [];
    if (esc.evento) datos.push(esc.evento);
    if (esc.cliente) datos.push(esc.cliente);
    datos.push(esc.fecha || fechaHoy);

    var menjar = TIQ.nombresParaCliente(
      esc.lineas.filter(function (l) {
        return !l.es_material;
      }),
    );
    var material = TIQ.nombresParaCliente(
      esc.lineas.filter(function (l) {
        return l.es_material;
      }),
    );
    var bloques = [
      ['MENJAR', menjar],
      ['MATERIAL', material],
    ].filter(function (b) {
      return b[1].length;
    });

    var cuerpo = BR.el(
      'div',
      { class: 'tiquet__cuerpo' },
      BR.el('div', { class: 'tiquet__titulo', text: 'Tiquet de servei' }),
      BR.el('div', { class: 'tiquet__sub', text: datos.join(' · ') }),
      BR.el('hr', { class: 'tiquet__sep tiquet__sep--arriba' }),
    );
    bloques.forEach(function (b, i) {
      if (bloques.length > 1) cuerpo.appendChild(BR.el('div', { class: 'tiquet__seccion', text: b[0] }));
      b[1].forEach(function (n) {
        cuerpo.appendChild(BR.el('div', { class: 'tiquet__producto', text: n }));
      });
      if (i < bloques.length - 1)
        cuerpo.appendChild(BR.el('hr', { class: 'tiquet__sep tiquet__sep--medio' }));
    });
    // F2-08 · el cierre (PAX, TOTAL, gracias, firma) va en un bloque que no se parte entre hojas: con muchas líneas el TOTAL quedaba en una y «Gràcies per confiar en nosaltres» en la siguiente
    var cierre = BR.el('div', { class: 'tiquet__cierre' });
    cierre.appendChild(BR.el('hr', { class: 'tiquet__sep tiquet__sep--abajo' }));
    if (res.pax) {
      cierre.appendChild(BR.el('div', { class: 'tiquet__pax', text: res.pax + ' comensals' }));
      cierre.appendChild(
        BR.el('div', { class: 'tiquet__pax-preu', text: 'Preu per comensal: ' + CALC.fmtEur(res.total_pax) }),
      );
    }
    cierre.appendChild(
      BR.el(
        'div',
        { class: 'tiquet__total' },
        BR.el('div', { class: 'tiquet__total-lbl', text: 'TOTAL · SENSE IVA' }),
        BR.el('div', { class: 'tiquet__total-num', text: CALC.fmtEur(res.total) }),
      ),
    );
    cierre.appendChild(BR.el('div', { class: 'tiquet__gracies', text: 'Gràcies per confiar en nosaltres' }));
    cierre.appendChild(BR.el('div', { class: 'tiquet__firma', text: 'MOTOR RR' }));
    cuerpo.appendChild(cierre);

    return BR.el(
      'div',
      { class: 'tiquet-pagina' },
      BR.el(
        'div',
        { class: 'tiquet' },
        BR.el(
          'div',
          { class: 'tiquet__franja' },
          BR.el('div', { class: 'tiquet__marca', text: 'Escandalls' }),
        ),
        cuerpo,
      ),
    );
  };

  window.TV = TV;
})();
