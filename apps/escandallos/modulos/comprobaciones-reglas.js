/* =====================================================================
   REGLAS · Comprobaciones de lo que no se ve (R-17 … R-21) y cuadres
   Lógica pura. La versión anterior no las tenía: solo señalan (amarillo / gris), nunca cambian un importe ni calculan por su cuenta.
   gravedad: 'bloquea' (no se exporta) · 'revisar' (mirar antes de enviar) · 'info'
   ===================================================================== */
(function () {
  'use strict';

  var CHK = {};

  // R-17 · precio 0 · R-18 · producto repetido. Devuelve [{gravedad, texto, lineas: [índices]}]
  CHK.avisosLineas = function (esc) {
    var av = [],
      vistos = {};
    esc.lineas.forEach(function (l, i) {
      if (!(l.precio_unitario > 0))
        av.push({
          gravedad: 'revisar',
          regla: 'R-17',
          lineas: [i],
          texto:
            '«' +
            l.descripcion +
            '» té preu 0 €: ¿falta el preu a la tarifa o és gratis? El total no el compta.',
        });
      if (l.cod_proveedor && l.cod_articulo) {
        var k = l.cod_proveedor + '\u0000' + l.cod_articulo;
        if (vistos[k] !== undefined)
          av.push({
            gravedad: 'revisar',
            regla: 'R-18',
            lineas: [vistos[k], i],
            texto:
              '«' +
              l.descripcion +
              '» està repetit (línies ' +
              (vistos[k] + 1) +
              ' i ' +
              (i + 1) +
              "): ¿s'hauria de sumar la quantitat?",
          });
        else vistos[k] = i;
      }
    });
    return av;
  };

  // R-19 · sin PAX o sin horas · R-20 · tarifa antigua (más de 365 días desde la última FECHA_DESDE del listado)
  CHK.avisosGenerales = function (esc, tarifaMeta, hoyIso) {
    var av = [];
    if (esc.lineas.length && !esc.pax)
      av.push({
        gravedad: 'info',
        regla: 'R-19',
        texto: 'Sense comensals (PAX): no es calcula el preu per comensal ni surt al tiquet.',
      });
    if (esc.lineas.length && !esc.horas_mano_obra)
      av.push({
        gravedad: 'info',
        regla: 'R-19',
        texto: "Sense hores de mà d'obra: el total no porta mà d'obra.",
      });
    if (tarifaMeta && tarifaMeta.ultima_tarifa) {
      var dias = Math.floor(
        (Date.UTC(+hoyIso.slice(0, 4), +hoyIso.slice(5, 7) - 1, +hoyIso.slice(8, 10)) -
          Date.UTC(
            +tarifaMeta.ultima_tarifa.slice(0, 4),
            +tarifaMeta.ultima_tarifa.slice(5, 7) - 1,
            +tarifaMeta.ultima_tarifa.slice(8, 10),
          )) /
          86400000,
      );
      if (dias > 365)
        av.push({
          gravedad: 'revisar',
          regla: 'R-20',
          texto:
            'La tarifa carregada arriba fins al ' +
            CALC.fechaEs(tarifaMeta.ultima_tarifa) +
            " (fa més d'un any): els preus poden estar desfasats. Actualitza-la a Configuració.",
        });
    }
    return av;
  };

  // R-21 · Cuadres: el mismo total por dos caminos. Si alguno falla, no se exporta.
  CHK.cuadres = function (esc, res, tarifaMO, beneficio) {
    var porLineas = 0;
    esc.lineas.forEach(function (l) {
      porLineas += l.cantidad * l.precio_unitario;
    });
    var otroCamino = (porLineas + esc.horas_mano_obra * tarifaMO) * (1 + beneficio);
    var tol = 1e-9 * Math.max(1, Math.abs(res.total));
    return [
      BR.cuadre(
        "Total = (suma de línies + mà d'obra) × (1 + benefici), per un altre camí",
        res.total,
        otroCamino,
        { tolerancia: tol, formato: CALC.fmtEur },
      ),
      BR.cuadre(
        'Línies de menjar + material = línies de la taula (' + esc.lineas.length + ')',
        esc.lineas.filter(function (l) {
          return !l.es_material;
        }).length +
          esc.lineas.filter(function (l) {
            return l.es_material;
          }).length,
        esc.lineas.length,
      ),
    ];
  };

  // R-21 · Arredoniment (aviso informativo): los importes se muestran a céntimos pero se calculan sin redondear. Devuelve texto o ''.
  CHK.textoRedondeo = function (esc, res) {
    var partes = CALC.eur(
      CALC.eur(res.subtotal_comida) +
        CALC.eur(res.subtotal_material) +
        CALC.eur(res.importe_mano_obra) -
        CALC.eur(res.coste),
    );
    var lineas = 0;
    esc.lineas.forEach(function (l) {
      lineas += CALC.eur(CALC.totalLinea(l));
    });
    var dl = CALC.eur(lineas - CALC.eur(res.subtotal_comida + res.subtotal_material));
    var txt = [];
    if (Math.abs(partes) >= 0.005)
      txt.push(
        'els imports del resum, arrodonits, difereixen ' + CALC.fmtEur(Math.abs(partes)) + ' del cost',
      );
    if (Math.abs(dl) >= 0.005)
      txt.push(
        'les línies, arrodonides una a una, difereixen ' + CALC.fmtEur(Math.abs(dl)) + ' dels subtotals',
      );
    return txt.length
      ? 'Arrodoniment: ' +
          txt.join('; ') +
          '. Els càlculs es fan sense arrodonir i només es mostren a cèntims.'
      : '';
  };

  window.CHK = CHK;
})();
