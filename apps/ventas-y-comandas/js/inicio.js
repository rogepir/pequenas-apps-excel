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
  $('#fecha') && ($('#fecha').textContent = BR.hoy());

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
  function fechaEs(iso) {
    return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
  }
  var cont = $('#cifres'),
    cifres = [];
  // Un historial ilegible no debe romper la portada: sin cifras, la franja queda oculta.
  try {
    cifres = cifresMotor();
  } catch (e) {
    cifres = [];
  }
  cifres.forEach(function (c) {
    cont.appendChild(cifra.apply(null, c));
  });
  cont.classList.toggle('oculto', !cifres.length);

  function cifresMotor() {
    var alm = BR.almacen('motor-rr'),
      fichas = alm.leer('historial', []),
      mesos = [
        'Gener',
        'Febrer',
        'Març',
        'Abril',
        'Maig',
        'Juny',
        'Juliol',
        'Agost',
        'Setembre',
        'Octubre',
        'Novembre',
        'Desembre',
      ];
    fichas = Array.isArray(fichas) ? fichas : [];
    // F3-18 · Solo cuentan los vigentes: la purga de los de más de 12 meses corre al abrir el historial, y la portada contaba hasta entonces los caducados (R-50, la misma regla que la purga)
    var vigentes =
      fichas.length -
      HIS.caducados(
        fichas.filter(function (f) {
          return f && typeof f.creat_el === 'string';
        }),
        COMUN.isoDiaHora(new Date()),
      ).length;
    var vendes = fichas
      .filter(function (f) {
        return f && f.modul === 'vendes' && f.detall && f.detall.any && f.detall.mes;
      })
      .sort(function (a, b) {
        return a.creat_el < b.creat_el ? 1 : -1;
      })[0];
    var correus = alm.leer('correus', null);
    return [
      [
        '',
        'calendario',
        'Últim tancament',
        vendes ? mesos[vendes.detall.mes - 1] + ' ' + vendes.detall.any : 'Cap',
        vendes ? 'Generat el ' + fechaEs(vendes.creat_el) : 'Encara no hi ha cap informe de vendes',
      ],
      [
        'cifra--resultado',
        'grafico',
        "Informes a l'historial",
        String(vigentes),
        'Es guarden com a màxim 12 mesos',
      ],
      [
        '',
        'personas',
        'Correus classificats',
        correus && typeof correus === 'object' ? String(Object.keys(correus).length) : 'De fàbrica',
        'Només es guarda una empremta, mai el correu',
      ],
    ];
  }
})();
