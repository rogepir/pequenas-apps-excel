/* =====================================================================
   REGLAS · Ración sugerida a partir del nombre del plato (R-01)
   Lógica pura. Portada de racions.py (Python original) sin cambiar el comportamiento.
   ===================================================================== */
(function () {
  'use strict';

  var RACIONS = {};

  // Ración por defecto cuando ninguna palabra clave encaja, según el servicio.
  var PER_SERVEI = {
    PRIMERO: '2 cullerades',
    PRIMER: '2 cullerades',
    VERDURA: '2 cullerades',
    SEGUNDO: '1 unitat',
    SEGON: '1 unitat',
    PLANXA: '1 unitat',
    PLANCHA: '1 unitat',
  };
  var SERVEIS_SEGON = ['SEGUNDO', 'SEGON', 'PLANXA', 'PLANCHA'];

  // Reglas de los primeros platos, en orden: gana la primera que encaje.
  var REGLES_PRIMER = [
    [
      ['sopa', 'crema', 'gaspatxo', 'gazpatxo', 'caldo', 'escudella', 'consome', 'brou', 'puree', 'pure'],
      '2 cullerades',
    ],
    [['ensaladilla', 'empedrat'], '2 cullerades'],
    [['amanida', 'graellada'], '1 pinça'],
    [
      ['macarrons', 'pasta', 'espirals', 'fideus', 'canelons', 'arros', 'paella', 'espaguetis'],
      '3-4 cullerades',
    ],
    [['llenties', 'cigrons', 'mongetes', 'mongeta', 'fabes', 'pesols', 'llegum', 'bledes'], '3-4 cullerades'],
    [['estofat', 'estofad', 'guisat', 'saltat', 'saltejat'], '2-3 cullerades'],
  ];

  // Reglas de los segundos platos.
  var REGLES_SEGON = [
    [['truita', 'tortilla', 'remenat'], '1 tall'],
    [['canelons', 'lasanya'], '2 unitats'],
    [
      [
        'lluc',
        'rap',
        'salmo',
        'bacalla',
        'halibut',
        'tonyina',
        'peix',
        'perca',
        'medallo',
        'filet',
        'llom de peix',
      ],
      '1 tall',
    ],
    [['estofat', 'estofad', 'guisat', 'jardinera', 'marinera'], '2-3 cullerades'],
    [['llenties', 'cigrons', 'mongeta', 'mongetes', 'fabes', 'pesols', 'llegum'], '2-3 cullerades'],
    [
      [
        'hamburguesa',
        'mandonguilles',
        'croquetes',
        'crouetes',
        'salsitxes',
        'botifarra',
        'pernilets',
        'contracuixa',
        'cuixa',
        'arrebossat',
      ],
      '2 unitats',
    ],
    [['farcida', 'farcit'], '1 unitat'],
    [
      ['pollastre', 'gall dindi', 'porc', 'vedella', 'llom', 'bistec', 'xuleta', 'costella', 'pit'],
      '1 unitat',
    ],
  ];

  // Minúsculas y sin acentos, para poder comparar.
  function net(text) {
    return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  function perServei(servei) {
    return Object.prototype.hasOwnProperty.call(PER_SERVEI, servei) ? PER_SERVEI[servei] : '';
  }

  // R-01 · Ración propuesta. Cadena vacía si no se puede deducir ninguna.
  RACIONS.suggereix = function (nom, servei) {
    var text = net(nom);
    servei = String(servei || '')
      .trim()
      .toUpperCase();
    var esSegon = SERVEIS_SEGON.indexOf(servei) > -1;
    if (servei === 'PLANXA' || servei === 'PLANCHA') return PER_SERVEI[servei]; // la plancha siempre es una pieza
    var regles = esSegon ? REGLES_SEGON : REGLES_PRIMER;
    for (var i = 0; i < regles.length; i++) {
      var paraules = regles[i][0];
      for (var j = 0; j < paraules.length; j++) {
        if (text.indexOf(paraules[j]) > -1) return regles[i][1];
      }
    }
    return perServei(servei);
  };

  window.RACIONS = RACIONS;
})();
