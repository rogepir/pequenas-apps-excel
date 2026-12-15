/* =====================================================================
   REGLAS · Año de contrato (enero → diciembre) y su full «Calcul» (R-70 … R-75)
   Lógica pura. El año de contrato 2026 va del 01/01/2026 al 31/12/2026: una fila del full por mes
   («Gener 2026» … «Desembre 2026»). Las ventas se asignan por FECHA DE ENTREGA.
   ===================================================================== */
(function () {
  'use strict';

  var CON = {},
    C = window.COMUN;
  CON.CLAUS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']; // orden de las 12 filas del full

  // R-70 · Fecha ISO 'AAAA-MM-DD' -> {any: año del contrato, clau: fila del full (el mes)}
  CON.periodoDe = function (iso) {
    return { any: Number(iso.slice(0, 4)), clau: String(Number(iso.slice(5, 7))) };
  };
  // Mes de calendario (año, mes) al que pertenece una fila del full
  CON.mesNatural = function (any, clau) {
    return [any, Number(clau)];
  };
  CON.etiqueta = function (any, clau) {
    // «Novembre 2026»
    return C.NOMS_MESOS[Number(clau) - 1] + ' ' + any;
  };
  CON.nomAny = function (any) {
    return String(any);
  };

  // R-71 · Cifras de un mes: Bonificació al client y menús de profesores con los parámetros del full (mismas fórmulas que el Excel)
  CON.calculos = function (v, params) {
    var m = { sencers_cole: v[0], mitjos_cole: v[1], sencers_resi: v[2], mitjos_resi: v[3] };
    return {
      ts: CAL.totalSencers(m),
      tm: CAL.totalMitjos(m),
      ret: CAL.bonifTotal(m, params.bonif_sencer, params.bonif_mitja),
      prof: CAL.menusProfessors(m, params.equivalencia),
    };
  };

  /* R-72 · Año de contrato con lo que traen las ventas: para cada fila del full, sus cifras (las nuevas sustituyen a las del full) y el acumulado.
     calcul = salida de CAL.leeContracte; nuevos = {clau: [sC, mC, sR, mR]} (solo las filas que se van a aplicar) */
  CON.resumen = function (calcul, nuevos) {
    var filas = [],
      tot = [0, 0, 0, 0],
      ret = 0,
      prof = 0,
      omplerts = 0;
    CON.CLAUS.forEach(function (clau) {
      var f = calcul.files[clau];
      if (!f) return;
      var nuevo = nuevos && nuevos[clau] ? nuevos[clau] : null,
        vals = nuevo || f.valors,
        k = CON.calculos(vals, calcul.params);
      var tiene = vals.some(function (x) {
        return x !== null;
      });
      filas.push({
        clau: clau,
        fila: f.fila,
        etiqueta: f.etiqueta,
        valors: vals,
        antes: f.valors,
        nuevo: !!nuevo,
        cambia:
          !!nuevo &&
          nuevo.some(function (x, i) {
            return (x || 0) !== (f.valors[i] || 0);
          }),
        ts: k.ts,
        tm: k.tm,
        ret: k.ret,
        prof: k.prof,
      });
      if (tiene) {
        omplerts++;
        vals.forEach(function (x, i) {
          tot[i] += x || 0;
        });
        ret += k.ret || 0;
        prof += k.prof || 0;
      }
    });
    return {
      filas: filas,
      total: { valors: tot, ts: tot[0] + tot[2], tm: tot[1] + tot[3], ret: ret, prof: prof },
      mesos_omplerts: omplerts,
    };
  };

  window.CON = CON;
})();
