/* =====================================================================
   AJUSTES e HISTORIAL (se recuerdan en este navegador, con prefijo br:escandalls:)
   - Ajustes: tarifa de mano de obra (base × factor) y % de beneficio. 
   - Historial: presupuestos guardados (cliente, evento, líneas y precios). Sustituye a la carpeta pressupostos/.
     Se puede exportar/importar como archivo .json. Lo leído del navegador o de un archivo se valida antes de usarlo.
   ===================================================================== */
(function () {
  'use strict';

  var alm = BR.almacen('escandalls');

  var AJ = {};
  /* X-02 · Lo guardado se valida al leerlo, con los mismos topes que al guardar (LIM, dialogos-config.js). Si algo no vale, NO se arregla a medias:
     se usan los valores de fábrica y AJ.revisar() lo dice, para que la pantalla avise. Antes un beneficio de 1e300 % guardado dejaba la app sin calcular en cada arranque. */
  function valido(k, v) {
    var max =
      k === 'beneficio'
        ? LIM.MAX_BENEFICIO_PCT / 100
        : k === 'base'
          ? LIM.MAX_MANO_BASE
          : LIM.MAX_MANO_FACTOR;
    return typeof v === 'number' && isFinite(v) && v <= max && (k === 'beneficio' ? v >= 0 : v > 0);
  }
  function leerGuardado() {
    // -> {ajustes, roto}
    var r = { base: CALC.MANO_OBRA_BASE, factor: CALC.MANO_OBRA_FACTOR, beneficio: CALC.BENEFICIO },
      g = alm.leer('ajustes', null),
      claves = ['base', 'factor', 'beneficio'];
    if (g === null) return { ajustes: r, roto: false };
    if (
      !g ||
      typeof g !== 'object' ||
      Array.isArray(g) ||
      claves.some(function (k) {
        return g[k] !== undefined && !valido(k, g[k]);
      })
    )
      return { ajustes: r, roto: true };
    claves.forEach(function (k) {
      if (g[k] !== undefined) r[k] = g[k];
    });
    return { ajustes: r, roto: false };
  }
  AJ.leer = function () {
    return leerGuardado().ajustes;
  };
  // Al arrancar: si lo guardado no vale, se borra del navegador y devuelve true (la pantalla avisa). Lo bueno no se toca.
  AJ.revisar = function () {
    var roto = leerGuardado().roto;
    if (roto) alm.borrar('ajustes');
    return roto;
  };
  AJ.guardar = function (base, factor, beneficio) {
    return alm.guardar('ajustes', { base: base, factor: factor, beneficio: beneficio });
  };
  AJ.opciones = function () {
    var a = AJ.leer();
    return { tarifa_mano_obra: a.base * a.factor, beneficio: a.beneficio };
  };
  window.AJ = AJ;

  /* El historial escribe en localStorage directamente (mismo prefijo y mismo formato que BR.almacen) y no por BR.almacen.guardar: así se sabe si ha cabido
     y la app dice el motivo en catalán, en vez del aviso del motor en castellano que habla de «exportar una copia». Se unifica en Z-0. */
  var ALMACEN_REAL = {
    leer: function (k, porDefecto) {
      return alm.leer(k, porDefecto);
    },
    escribir: function (k, v) {
      try {
        localStorage.setItem('br:escandalls:' + k, JSON.stringify(v));
        return true;
      } catch (e) {
        return false;
      }
    },
  };
  function ahoraIso() {
    var d = new Date(),
      z = function (n) {
        return (n < 10 ? '0' : '') + n;
      };
    return (
      d.getFullYear() +
      '-' +
      z(d.getMonth() + 1) +
      '-' +
      z(d.getDate()) +
      'T' +
      z(d.getHours()) +
      ':' +
      z(d.getMinutes()) +
      ':' +
      z(d.getSeconds())
    );
  }
  function masReciente(a, b) {
    return a.guardat < b.guardat ? 1 : a.guardat > b.guardat ? -1 : 0;
  }

  /* Historial sobre un almacén {leer(clave, porDefecto), escribir(clave, valor) -> bool}. window.HIST usa el del navegador; las pruebas pasan uno falso
     (así no tocan el historial de verdad de quien abra pruebas.html). */
  function crearHistorial(almacen) {
    var H = { MAX: 500, motivo: '' };
    // Un elemento del historial: {id, guardat, datos}. Se devuelve LIMPIO (datos pasados por ALM) o null: lo que no vale no vuelve como si valiera.
    function normaliza(x) {
      if (
        !x ||
        typeof x !== 'object' ||
        Array.isArray(x) ||
        typeof x.id !== 'string' ||
        !x.id ||
        x.id.length > 40 ||
        typeof x.guardat !== 'string' ||
        x.guardat.length > 40
      )
        return null;
      try {
        var esc = ALM.desDeDict(x.datos);
        return {
          id: x.id,
          guardat: x.guardat,
          datos: ALM.aDict(
            esc,
            typeof x.datos.guardat === 'string' ? x.datos.guardat.slice(0, 40) : x.guardat,
          ),
        };
      } catch (e) {
        return null;
      }
    }
    function leer() {
      // -> {buenos (más reciente primero), malos}
      var l = almacen.leer('historial', []);
      if (!Array.isArray(l)) return { buenos: [], malos: 1 };
      var buenos = [],
        malos = Math.max(0, l.length - 2000);
      l.slice(0, 2000).forEach(function (x) {
        var n = normaliza(x);
        if (n) buenos.push(n);
        else malos++;
      });
      return { buenos: buenos.sort(masReciente), malos: malos };
    }
    H.listar = function () {
      return leer().buenos;
    };
    H.ahoraIso = ahoraIso;
    // Quita del navegador lo que no vale (sin tocar lo bueno). Devuelve cuántos elementos ha descartado.
    H.limpiar = function () {
      var r = leer();
      if (r.malos) almacen.escribir('historial', r.buenos);
      return r.malos;
    };
    function cabe(lista) {
      return JSON.stringify(lista).length <= LIM.MAX_HISTORIAL_CHARS;
    }
    // R-46 · Con `id` de un elemento que está en el historial lo ACTUALIZA (mismo id, fecha nueva); sin id, o si ya no está, crea uno nuevo (una copia).
    // Devuelve el elemento guardado o null; en ese caso H.motivo dice por qué (el historial NO pierde nada: lo que había sigue ahí).
    H.guardar = function (esc, id) {
      var l = H.listar(),
        ahora = ahoraIso(),
        item = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          guardat: ahora,
          datos: ALM.aDict(esc, ahora),
        };
      var pos =
          typeof id === 'string'
            ? l.findIndex(function (x) {
                return x.id === id;
              })
            : -1,
        antes = l.length;
      if (pos > -1) {
        item.id = id;
        l[pos] = item;
      } else l.unshift(item);
      var lista = l.sort(masReciente).slice(0, H.MAX);
      if (!cabe(lista)) {
        H.motivo =
          "L'historial és ple (" + antes + " pressupostos). Exporta'n una còpia i elimina els més vells.";
        return null;
      }
      if (!almacen.escribir('historial', lista)) {
        H.motivo = 'El navegador no té lloc per desar-lo (està ple).';
        return null;
      }
      H.motivo = '';
      return item;
    };
    H.eliminar = function (id) {
      almacen.escribir(
        'historial',
        H.listar().filter(function (x) {
          return x.id !== id;
        }),
      );
    };
    H.exportarTexto = function () {
      return JSON.stringify({ app: 'escandalls', fecha: ahoraIso(), historial: H.listar() }, null, 2);
    };
    // Importa una copia: solo se admiten los elementos válidos; los repetidos (mismo id) se ignoran. Devuelve {nuevos, descartados}; si no cabe, no importa NADA y lo dice.
    H.importarTexto = function (t) {
      if (t.length > LIM.MAX_BYTES_COPIA)
        throw new Error('La còpia és massa gran (màxim ' + (LIM.MAX_BYTES_COPIA >> 20) + ' MB).');
      var j;
      try {
        j = JSON.parse(t.replace(/^\uFEFF/, ''));
      } catch (e) {
        throw new Error(
          "El fitxer no és una còpia de l'historial d'escandalls: no és un JSON vàlid o està malmès.",
        );
      }
      if (!j || j.app !== 'escandalls' || !Array.isArray(j.historial))
        throw new Error("El fitxer no és una còpia de l'historial d'escandalls.");
      if (j.historial.length > 5000)
        throw new Error('La còpia té massa pressupostos (' + j.historial.length + '; màxim 5.000).');
      var actual = H.listar(),
        ids = new Set(
          actual.map(function (x) {
            return x.id;
          }),
        ),
        nuevos = new Set(),
        malos = 0;
      j.historial.forEach(function (x) {
        var n = normaliza(x);
        if (!n) {
          malos++;
          return;
        }
        if (!ids.has(n.id)) {
          ids.add(n.id);
          nuevos.add(n.id);
          actual.push(n);
        }
      });
      var lista = actual.sort(masReciente).slice(0, H.MAX);
      if (!cabe(lista))
        throw new Error(
          "L'historial no té lloc per a aquesta còpia (màxim " +
            LIM.MAX_HISTORIAL_CHARS / 1000000 +
            " milions de lletres). No s'ha importat res: elimina pressupostos vells i torna-ho a provar.",
        );
      if (!almacen.escribir('historial', lista))
        throw new Error("El navegador no té lloc per desar la còpia (està ple). No s'ha importat res.");
      return {
        nuevos: lista.filter(function (x) {
          return nuevos.has(x.id);
        }).length,
        descartados: malos,
      };
    };
    return H;
  }

  var HIST = crearHistorial(ALMACEN_REAL);
  HIST.crear = crearHistorial;
  window.HIST = HIST;
})();
