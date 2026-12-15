/* =====================================================================
   REGLAS · Nombres del tiquet del cliente y material (R-07 … R-10)
   Lógica pura. Nombre corto de cada línea (nombre_simple), sugerencia de material y nombres para el cliente.
   ===================================================================== */
(function () {
  'use strict';

  var TIQ = {};

  // Tres normalizaciones parecidas, una por módulo, a propósito: cada una conserva el comportamiento que ya tenía
  // (esta: minúsculas · TARIFA.normalizar: mayúsculas · UNI.norm: mayúsculas y recortada). Juntarlas cambiaría resultados.
  function norm(texto) {
    // minúsculas y sin acentos
    return String(texto || '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase();
  }
  function tieneDigito(s) {
    return /[\p{Nd}²³¹]/u.test(s);
  }
  function tieneLetra(s) {
    return /\p{L}/u.test(s);
  }
  function nLetras(s) {
    return (s.match(/\p{L}/gu) || []).length;
  }
  function palabras(s) {
    return String(s).split(/\s+/).filter(Boolean);
  } // como str.split() de Python
  function recorta(s, chars) {
    // como str.strip(chars)
    var i = 0,
      j = s.length;
    while (i < j && chars.indexOf(s.charAt(i)) > -1) i++;
    while (j > i && chars.indexOf(s.charAt(j - 1)) > -1) j--;
    return s.slice(i, j);
  }
  // str.isupper() de Python: hay letras y ninguna en minúscula
  function esMayusculas(s) {
    return /\p{Lu}/u.test(s) && !/[\p{Ll}\p{Lt}]/u.test(s);
  }
  function capitaliza(p) {
    // como str.capitalize() de Python: 1.ª letra en "titlecase" (ß -> Ss) y resto en minúsculas
    var c = Array.from(p)[0] || '',
      up = c.toUpperCase();
    if (up.length > 1 && up.length === c.length + 1) up = up.charAt(0) + up.slice(1).toLowerCase();
    return up + p.slice(c.length).toLowerCase();
  }

  // R-07 · Palabras que sugieren MATERIAL (platos, vasos…). Solo pre-marca el interruptor; decide el usuario.
  var MATERIAL_RAICES = [
    'got',
    'vas',
    'plat',
    'cobert',
    'cuchar',
    'tenedor',
    'cuchill',
    'tovallo',
    'servillet',
    'bol',
    'safata',
    'bandej',
    'palill',
    'escuradent',
    'mantel',
    'estovall',
  ];
  TIQ.sugerirMaterial = function (descripcion) {
    var t = norm(descripcion);
    return MATERIAL_RAICES.some(function (r) {
      return t.indexOf(r) > -1;
    });
  };

  // Palabras de formato, envase o conservación: a partir de ellas el nombre ya no aporta al cliente
  var TOKENS_TECNICOS = [
    'CONG',
    'CONGELADO',
    'CONGELADA',
    'REFRIG',
    'REFRIGERADO',
    'IQF',
    'FRESCO',
    'PF',
    'UD',
    'UDS',
    'UN',
    'UNID',
    'UNIDAD',
    'PACK',
    'CAJA',
    'EST',
    'ESTUCHE',
    'BOLSA',
    'BANDEJA',
    'BOTE',
    'BOTELLA',
    'LATA',
    'BRICK',
    'PET',
    'VIDRIO',
    'KG',
    'GR',
    'G',
    'L',
    'ML',
    'CL',
    'MM',
    'CM',
    'MILLAR',
    'DOCENA',
    'CENTENA',
    'S/P',
    'C/P',
    'S/E',
    'C/E',
    'SP',
    'CP',
  ];
  // Palabras que agrupan pero no dicen qué es el producto
  var GENERICOS = [
    'CONJUNTO',
    'PACK',
    'KIT',
    'JUEGO',
    'JOC',
    'SET',
    'LOTE',
    'BOBINA',
    'CAJA',
    'BOLSA',
    'ESTUCHE',
    'PAQUETE',
    'ROLLO',
    'BLISTER',
    'SURTIDO',
  ];

  // Primera mayúscula y resto minúsculas; respeta siglas cortas si el nombre venía con mayúsculas y minúsculas mezcladas
  function capitalizar(texto) {
    var ps = palabras(texto),
      todo = esMayusculas(texto);
    return ps
      .map(function (p, i) {
        var n = nLetras(p),
          sigla = !todo && esMayusculas(p) && n >= 2 && n <= 4 && i > 0;
        return sigla ? p : i === 0 ? capitaliza(p) : p.toLowerCase();
      })
      .join(' ');
  }

  function primerSustantivo(ps) {
    var sueltas = [];
    ps.forEach(function (p) {
      p.split(/[+/]/).forEach(function (x) {
        sueltas.push(x);
      });
    });
    for (var i = 0; i < sueltas.length; i++) {
      var limpia = recorta(sueltas[i], '.,;:()[]+/-\\');
      if (!limpia || tieneDigito(limpia)) continue;
      if (GENERICOS.indexOf(limpia.toUpperCase()) > -1) continue;
      if (nLetras(limpia) < 3) continue;
      return capitalizar(limpia);
    }
    return capitalizar(ps.join(' ')); // nada aprovechable: mejor el nombre entero que uno vacío
  }

  /* R-08 · Nombre corto para el tiquet.
     "SERVILLETAS PF 30X30" -> "Servilletas" · con soloSustantivo (material): "BANDEJA BLANCA 18X18 CARTON" -> "Bandeja" */
  TIQ.nombreSimple = function (descripcion, soloSustantivo) {
    var limpio = String(descripcion || '')
      .replace(/\*/g, ' ')
      .trim();
    if (!limpio) return '';
    var utiles = [],
      todas = palabras(limpio);
    for (var i = 0; i < todas.length; i++) {
      var bruto = recorta(todas[i], '.,;:()[]').toUpperCase();
      if (tieneDigito(bruto) && tieneLetra(bruto)) break; // mezcla cifra y letra: gramaje, medida o código
      if (TOKENS_TECNICOS.indexOf(bruto) > -1) break;
      utiles.push(todas[i]); // un número suelto (4 cubiertos) sí describe
    }
    if (!utiles.length || nLetras(utiles.join('')) < 3) utiles = todas;
    return soloSustantivo ? primerSustantivo(utiles) : capitalizar(utiles.join(' '));
  };

  // R-09 · Nombre de una línea en el tiquet: el escrito a mano manda; si no, el automático
  TIQ.nombreParaTiquet = function (linea) {
    var propio = String(linea.nombre_tiquet || '').trim();
    return propio || TIQ.nombreSimple(linea.descripcion, !!linea.es_material);
  };

  // R-10 · Nombres para el cliente: sin repetidos (aunque difieran en formato), en orden, sin las líneas ocultas
  TIQ.nombresParaCliente = function (lineas) {
    var out = [],
      vistos = {};
    lineas.forEach(function (l) {
      if (l.visible_tiquet === false) return;
      var n = TIQ.nombreParaTiquet(l),
        k = n.toLowerCase();
      if (k && !Object.prototype.hasOwnProperty.call(vistos, k)) {
        vistos[k] = true;
        out.push(n);
      }
    });
    return out;
  };

  window.TIQ = TIQ;
})();
