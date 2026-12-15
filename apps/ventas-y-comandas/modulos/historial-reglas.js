/* =====================================================================
   REGLAS · Historial de informes y comparativas mes a mes (R-50 … R-54)
   Lógica pura. Cada informe archivado guarda sus cifras clave en
   `detall`; aquí se agrupan por mes. Si de un mismo mes hay varios informes (porque se ha regenerado), vale el más reciente.
   registro = {id, modul, nom, creat_el (ISO), mida, periode, resum, detall, copia}
   ===================================================================== */
(function () {
  'use strict';

  var HIS = {},
    C = window.COMUN;
  HIS.MODULS = { vendes: 'Números final de mes', menjador: 'Menús menjador', esmorzar: 'Números esmorzar' };
  HIS.MESOS_MAX = 12; // R-50 · el historial guarda como máximo 12 meses; se puede borrar a mano antes

  // R-51 · Búsqueda por nombre, período, resumen o módulo; más recientes primero (el id desempata)
  HIS.cerca = function (registros, texto, modul, limit) {
    var q = String(texto || '')
      .trim()
      .toLowerCase();
    var out = registros.filter(function (r) {
      if (modul && r.modul !== modul) return false;
      return (
        !q ||
        [r.nom, r.periode, r.resum, r.modul].some(function (c) {
          return (
            String(c || '')
              .toLowerCase()
              .indexOf(q) > -1
          );
        })
      );
    });
    out.sort(function (a, b) {
      return a.creat_el < b.creat_el
        ? 1
        : a.creat_el > b.creat_el
          ? -1
          : a.id < b.id
            ? 1
            : a.id > b.id
              ? -1
              : 0;
    });
    return out.slice(0, limit === undefined ? 500 : limit);
  };

  // R-50 · Informes con más de 12 meses de antigüedad (ahoraIso 'AAAA-MM-DDTHH:MM:SS')
  HIS.caducados = function (registros, ahoraIso) {
    // Todo en hora «de pared» (sin zona horaria), igual que las fechas guardadas: si no, el límite se desplaza una o dos horas
    var p = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(ahoraIso);
    if (!p) return [];
    var limite = new Date(Date.UTC(+p[1], +p[2] - 1 - HIS.MESOS_MAX, +p[3], +p[4], +p[5], +p[6]))
      .toISOString()
      .slice(0, 19);
    return registros.filter(function (r) {
      return r.creat_el < limite;
    });
  };

  HIS.formatMida = function (bytes) {
    if (!bytes) return '—';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return C.fijo(bytes / 1024, 0) + ' KB';
    return C.fijo(bytes / 1048576, 1) + ' MB';
  };

  /* ---------- Comparativa ---------- */
  var CMP = {};
  var DIGITOS = /\d/g;

  // R-52 · (año, mes) de un informe: del detall o, si no, del texto del período ("2026-05-04 a …" o "Maig 2026")
  CMP.mesDelRegistro = function (r) {
    var d = r.detall || {};
    if (d.any && d.mes) {
      var a = parseInt(d.any, 10),
        m = parseInt(d.mes, 10);
      if (!isNaN(a) && !isNaN(m)) return [a, m];
    }
    var p = r.periode || '';
    if (p.length >= 7 && /^\d{4}$/.test(p.slice(0, 4)) && p.charAt(4) === '-') {
      var mm = parseInt(p.slice(5, 7), 10);
      return /^\d+$/.test(p.slice(5, 7)) ? [parseInt(p.slice(0, 4), 10), mm] : null;
    }
    for (var i = 0; i < C.NOMS_MESOS.length; i++) {
      if (p.toLowerCase().indexOf(C.NOMS_MESOS[i].toLowerCase()) > -1) {
        var anyTxt = (p.match(DIGITOS) || []).join('').slice(0, 4);
        if (anyTxt.length === 4) return [parseInt(anyTxt, 10), i + 1];
      }
    }
    return null;
  };

  function n(v) {
    var x = Number(v);
    return isFinite(x) ? Math.trunc(x) : 0;
  }
  function f(v) {
    var x = Number(v);
    return isFinite(x) ? x : 0;
  }

  // R-53 · Agrupa el historial por mes y módulo (el más reciente de cada mes manda). Las entradas de "càlcul de menús" no cuentan.
  CMP.construye = function (registros) {
    var vendes = {},
      esmorzars = {};
    HIS.cerca(registros, '', null, 2000).forEach(function (r) {
      var clave = CMP.mesDelRegistro(r);
      if (!clave) return;
      var k = clave[0] + '-' + clave[1],
        d = r.detall || {};
      if (r.modul === 'vendes' && !vendes[k]) {
        vendes[k] = {
          any: clave[0],
          mes: clave[1],
          ingressos: f(d.ingressos),
          pax_residencia: n(d.pax_residencia),
          pax_colegi: n(d.pax_colegi),
          menus_sencers: n(d.menus_sencers),
          mitjos_menus: n(d.mitjos_menus),
          entrepans: n(d.entrepans),
          sencers_cole: n(d.sencers_cole),
          mitjos_cole: n(d.mitjos_cole),
          sencers_resi: n(d.sencers_resi),
          mitjos_resi: n(d.mitjos_resi),
        };
      } else if (r.modul === 'esmorzar' && !esmorzars[k]) {
        var pl = {};
        Object.keys(d.plantes || {}).forEach(function (nom) {
          pl[nom] = f(d.plantes[nom]);
        });
        esmorzars[k] = {
          any: clave[0],
          mes: clave[1],
          total_facturat: f(d.total_facturat),
          residents: n(d.residents),
          plantes: pl,
        };
      }
    });
    function ordena(o) {
      return Object.keys(o)
        .map(function (k) {
          return o[k];
        })
        .sort(function (a, b) {
          return a.any - b.any || a.mes - b.mes;
        });
    }
    var c = { vendes: ordena(vendes), esmorzars: ordena(esmorzars) };
    c.vendes.forEach(function (m) {
      m.pax_total = m.pax_residencia + m.pax_colegi;
    });
    [c.vendes, c.esmorzars].forEach(function (l) {
      l.forEach(function (m) {
        m.etiqueta = C.NOMS_MESOS[m.mes - 1].slice(0, 3) + ' ' + String(m.any).slice(2);
        m.nom_llarg = C.NOMS_MESOS[m.mes - 1] + ' ' + m.any;
      });
    });
    c.te_dades = c.vendes.length > 0 || c.esmorzars.length > 0;
    return c;
  };

  // R-54 · variación porcentual respecto del mes anterior (null si el anterior es 0)
  CMP.variacio = function (actual, anterior) {
    return !anterior ? null : ((actual - anterior) / Math.abs(anterior)) * 100;
  };

  window.HIS = HIS;
  window.CMP = CMP;
})();
