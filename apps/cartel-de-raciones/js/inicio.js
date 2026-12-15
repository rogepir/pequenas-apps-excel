/* =====================================================================
   INICIO · Portada: saludo, fecha larga y dos cifras de estado (R-10)
   Las cifras salen de lo que esta app ya guarda en este navegador (la rotación leída); nada personal.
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
  var cont = $('#cifres'),
    cifres = [];
  try {
    cifres = cifresRacions();
  } catch {
    cifres = [];
  } // datos del navegador ilegibles: la portada sale sin cifras, no se rompe
  cifres.forEach(function (c) {
    cont.appendChild(cifra.apply(null, c));
  });
  cont.classList.toggle('oculto', !cifres.length);

  function cifresRacions() {
    var alm = BR.almacen('racions-menjador'),
      crua = alm.leer('rotacio', null),
      rot = ROTACIO.valida(crua); // la misma validación que el cartel: lo que no sirve allí no se cuenta aquí
    var setm = rot ? Object.keys(rot.rotacio).length : 0,
      nom = rot && typeof crua.nom === 'string' ? ROTACIO.retalla(crua.nom, 60) : '';
    return [
      [
        '',
        'calendario',
        'Rotació de menús',
        setm ? setm + (setm > 1 ? ' setmanes' : ' setmana') : 'Cap',
        setm && nom ? 'Carregada: ' + nom : 'Carrega-la al cartell per omplir els plats sola',
      ],
      [
        'cifra--resultado',
        'documento',
        'Format del cartell',
        'A4 apaïsat',
        'Sense marges: Imprimir / Desar PDF',
      ],
    ];
  }
})();
