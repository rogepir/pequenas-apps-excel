/* =====================================================================
   INICIO · Portada: saludo, fecha larga y tres cifras de estado (presupuestos guardados, mano de obra, beneficio)
   Las cifras salen de lo que esta app ya guarda en este navegador (historial y ajustes); nada personal.
   ===================================================================== */
(function () {
  'use strict';
  var $ = BR.$;
  var DIES = ['Diumenge', 'Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte'];
  var MESOS = [
    'de gener',
    'de febrer',
    'de març',
    "d'abril",
    'de maig',
    'de juny',
    'de juliol',
    "d'agost",
    'de setembre',
    "d'octubre",
    'de novembre',
    'de desembre',
  ];
  var d = new Date(),
    h = d.getHours();
  $('#salutacio').textContent = h < 14 ? 'Bon dia' : h < 21 ? 'Bona tarda' : 'Bon vespre';
  $('#fecha-llarga').textContent =
    DIES[d.getDay()] + ' ' + d.getDate() + ' ' + MESOS[d.getMonth()] + ' de ' + d.getFullYear();

  // Cifras de estado: solo cuentas y fechas que ya guarda esta app en este navegador (nada personal)
  function cifra(clase, ico, etiqueta, valor, nota) {
    return BR.el(
      'div',
      { class: 'cifra' + (clase ? ' ' + clase : '') },
      BR.el(
        'div',
        { class: 'cifra__cab' },
        BR.el('span', { class: 'cifra__ico' }, BR.icono(ico)),
        BR.el('span', { class: 'cifra__etiqueta', text: etiqueta }),
      ),
      BR.el('div', { class: 'cifra__valor', text: valor }),
      BR.el('div', { class: 'cifra__nota', text: nota }),
    );
  }
  // Copia de CALC.fechaEs a propósito: la portada solo carga brigada.js e iconos.js, no calculo-reglas.js (una página, un archivo menos que descargar)
  function fechaEs(iso) {
    return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
  }
  var cont = $('#cifres'),
    cifres = [];
  try {
    cifres = cifresEscandalls();
  } catch (e) {
    cifres = [];
  } // datos del navegador ilegibles: la portada sale sin cifras, no se rompe
  cifres.forEach(function (c) {
    cont.appendChild(cifra.apply(null, c));
  });
  cont.classList.toggle('oculto', !cifres.length);

  function cifresEscandalls() {
    var alm = BR.almacen('escandalls'),
      llista = alm.leer('historial', []),
      aj = alm.leer('ajustes', null);
    llista = Array.isArray(llista) ? llista : [];
    // el historial guarda {id, guardat, datos}: antes se leían `creat_el` y `desat_el`, que no existen,
    // así que la portada contaba los pressupostos pero siempre decía «Encara no n'hi ha cap»
    var ultim = llista
      .map(function (x) {
        return x && typeof x.guardat === 'string' ? x.guardat : '';
      })
      .sort()
      .pop();
    var base = aj && aj.base > 0 ? aj.base : 20,
      factor = aj && aj.factor > 0 ? aj.factor : 1.25,
      ben = aj && aj.beneficio >= 0 ? aj.beneficio : 0.2;
    return [
      [
        '',
        'documento',
        'Pressupostos desats',
        String(llista.length),
        ultim ? "L'últim, el " + fechaEs(ultim) : "Encara no n'hi ha cap",
      ],
      [
        'cifra--resultado',
        'euro',
        "Mà d'obra",
        (base * factor).toFixed(2).replace('.', ',') + ' €/h',
        'Preu base × factor (a Configuració)',
      ],
      [
        '',
        'porcentaje',
        'Benefici',
        String(Math.round(ben * 100)) + ' %',
        "Sobre el cost total, mà d'obra inclosa",
      ],
    ];
  }
})();
