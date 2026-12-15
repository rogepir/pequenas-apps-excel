/* =====================================================================
   REGLAS · Cálculo del escandall (R-01 … R-06), lectura de números (R-15) y formatos de importe
   Lógica pura (sin DOM). Se calcula en coma flotante y se redondea solo al MOSTRAR (2 decimales).
   Modelo:
     linea    = {descripcion, cantidad, precio_unitario, um, es_material, cod_proveedor, cod_articulo, nombre_tiquet, visible_tiquet}
     escandall = {cliente, evento, fecha, pax, horas_mano_obra, lineas: [linea]}
   ===================================================================== */
(function () {
  'use strict';

  var CALC = {};

  // Valores de fábrica (R-02, R-04). Los ajustes del usuario los sustituyen (ver AJ en ajustes-historial.js).
  CALC.MANO_OBRA_BASE = 20;
  CALC.MANO_OBRA_FACTOR = 1.25;
  CALC.BENEFICIO = 0.2;

  /* ---------- Redondeo y formato idénticos a Python ----------
     Python: round(x, 2) y format(x, '.2f') redondean el valor binario EXACTO del número y,
     solo si cae justo en la mitad, al par. Intl/toFixed redondean "la mitad hacia arriba":
     difieren en casos como 0,125 (Python 0,12). Aquí se imita a Python para dar los mismos céntimos. */
  CALC.fijo = function (x, d) {
    // texto con d decimales, punto decimal: fijo(2.675, 2) -> '2.67' (como Python)
    x = Number(x);
    if (!isFinite(x)) return String(x);
    var neg = x < 0,
      a = Math.abs(x);
    // Guarda X-03: toFixed() pasa a notación exponencial («1e+22») desde 1e21 y el split de abajo se rompía (total falso o fr undefined).
    // Desde 1e21 todo double es un entero exacto: BigInt(a) da sus cifras tal cual (lo que escribe Python con '.2f') y la parte decimal son ceros.
    // Por debajo de 1e21 se usa toFixed como siempre (la rama nueva no se toca): ningún valor normal cambia.
    var s = a >= 1e21 ? BigInt(a).toString() + '.' + new Array(101).join('0') : a.toFixed(100),
      p = s.split('.'),
      ent = p[0],
      fr = p[1];
    var digitos = ent + fr.slice(0, d),
      resto = fr.slice(d),
      primero = resto.charAt(0);
    var sube = primero > '5' || (primero === '5' && /[1-9]/.test(resto.slice(1)));
    if (primero === '5' && !sube) sube = Number(digitos.charAt(digitos.length - 1)) % 2 === 1; // mitad exacta: al par
    var n = BigInt(digitos) + (sube ? 1n : 0n),
      t = n.toString();
    if (t.length <= d) t = new Array(d - t.length + 2).join('0') + t;
    var out = d ? t.slice(0, t.length - d) + '.' + t.slice(t.length - d) : t;
    return (neg && /[1-9]/.test(out) ? '-' : '') + out;
  };
  CALC.eur = function (x) {
    return Number(CALC.fijo(Number(x) + 0, 2));
  }; // R-06: redondea a 2 decimales al mostrar/exportar

  // "1.234,56 €" (redondeo como Python: ver más arriba)
  CALC.fmtEur = function (x) {
    var f = CALC.fijo(CALC.eur(x), 2),
      neg = f.charAt(0) === '-';
    if (neg) f = f.slice(1);
    var p = f.split('.');
    return (neg ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1] + ' €';
  };

  // Python f"{x:g}": hasta 6 cifras significativas sin ceros sobrantes (cantidades y horas)
  CALC.fmtG = function (x) {
    x = Number(x);
    if (x === 0) return '0';
    if (!isFinite(x)) return String(x);
    var e = Number(x.toExponential(5).split('e')[1]);
    if (e < -4 || e >= 6) {
      var m = x.toExponential(5).split('e'),
        mant = m[0].replace(/\.?0+$/, '');
      var ex = Number(m[1]);
      return mant + 'e' + (ex < 0 ? '-' : '+') + (Math.abs(ex) < 10 ? '0' : '') + Math.abs(ex);
    }
    var s = CALC.fijo(x, Math.max(0, 5 - e));
    return s.indexOf('.') > -1 ? s.replace(/\.?0+$/, '') : s;
  };

  // Lo que se ve en pantalla lleva coma decimal. fijo y fmtG siguen con punto (como Python): la coma se pone al final y solo aquí.
  CALC.fmt3Coma = function (x) {
    return CALC.fijo(x, 3).replace('.', ',');
  };
  CALC.fmtGComa = function (x) {
    return CALC.fmtG(x).replace('.', ',');
  };
  // "2026-11-15" -> "15/11/2026". Si no hay fecha devuelve `vacio` ('' si no se dice otra cosa).
  CALC.fechaEs = function (iso, vacio) {
    return iso
      ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4)
      : vacio === undefined
        ? ''
        : vacio;
  };

  // Número escrito por el usuario: acepta coma o punto decimal . null si no es un número.
  CALC.aNumero = function (texto) {
    var s = String(texto === null || texto === undefined ? '' : texto)
      .trim()
      .replace(',', '.');
    if (s === '') return null;
    return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) ? Number(s) : null;
  };
  CALC.num = function (texto) {
    var n = CALC.aNumero(texto);
    return n === null ? 0 : n;
  }; // como _num: lo que no se entiende vale 0
  // R-15 · Toda cantidad y todo precio manual ha de ser un número mayor que 0. Devuelve el número, o null si no vale.
  CALC.positivo = function (texto) {
    var n = CALC.aNumero(texto);
    return n !== null && n > 0 ? n : null;
  };

  /* ---------- R-01 · total de una línea ---------- */
  CALC.totalLinea = function (l) {
    return l.cantidad * l.precio_unitario;
  };

  /* ---------- R-02…R-05 · cálculo del escandall ----------
     comida / material = Σ líneas según es_material · mano de obra = tarifa × horas
     coste = comida + material + mano de obra · TOTAL = coste × (1 + beneficio) (sin IVA) · por PAX = TOTAL ÷ PAX
     opciones: {tarifa_mano_obra, beneficio} (por defecto los de fábrica) */
  CALC.calcular = function (esc, opciones) {
    opciones = opciones || {};
    var tarifa =
      opciones.tarifa_mano_obra === undefined
        ? CALC.MANO_OBRA_BASE * CALC.MANO_OBRA_FACTOR
        : opciones.tarifa_mano_obra;
    var ben = opciones.beneficio === undefined ? CALC.BENEFICIO : opciones.beneficio;
    var comida = 0,
      material = 0;
    esc.lineas.forEach(function (l) {
      if (!l.es_material) comida += CALC.totalLinea(l);
    });
    esc.lineas.forEach(function (l) {
      if (l.es_material) material += CALC.totalLinea(l);
    });
    var productos = comida + material;
    var mano = tarifa * esc.horas_mano_obra;
    var coste = productos + mano;
    var total = coste * (1 + ben);
    var pax = esc.pax || 0;
    return {
      subtotal_comida: comida,
      subtotal_material: material,
      subtotal_productos: productos,
      importe_mano_obra: mano,
      coste: coste,
      beneficio_importe: total - coste,
      total: total,
      total_pax: pax ? total / pax : 0.0,
      coste_pax: pax ? coste / pax : 0.0,
      tarifa_mano_obra: tarifa,
      horas_mano_obra: esc.horas_mano_obra,
      beneficio: ben,
      pax: pax,
    };
  };

  window.CALC = CALC;
})();
