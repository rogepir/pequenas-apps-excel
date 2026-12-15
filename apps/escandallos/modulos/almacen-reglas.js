/* =====================================================================
   REGLAS · Guardar y recuperar presupuestos (R-16)
   Lógica pura. Mismo formato JSON (claves en catalán) para poder abrir los
   presupuestos guardados por la app antigua. Lo que se lee de un archivo se valida: nada se da por bueno.
   Topes (ver limites-reglas.js), texto limpio y recortado, números dentro de un rango creíble y mensajes en catalán.
   ===================================================================== */
(function () {
  'use strict';

  var ALM = {};
  ALM.VERSION = 1;
  var CLAVES = ['client', 'esdeveniment', 'data', 'pax', 'hores_ma_obra', 'linies']; // las que escribe aDict; con ninguna de ellas no es un presupuesto

  // R-16 · escandall -> el JSON (claves en catalán)
  ALM.aDict = function (esc, guardatIso) {
    return {
      version: ALM.VERSION,
      guardat: guardatIso,
      client: esc.cliente,
      esdeveniment: esc.evento,
      data: esc.fecha,
      pax: esc.pax,
      hores_ma_obra: esc.horas_mano_obra,
      linies: esc.lineas.map(function (l) {
        return {
          descripcio: l.descripcion,
          quantitat: l.cantidad,
          preu_unitari: l.precio_unitario,
          um: l.um,
          es_material: l.es_material,
          cod_proveidor: l.cod_proveedor,
          cod_article: l.cod_articulo,
          nom_tiquet: l.nombre_tiquet,
          visible_tiquet: l.visible_tiquet,
        };
      }),
    };
  };

  function esObjeto(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x);
  }
  // Texto de un campo: lo que no es texto ni número ni vacío (una lista, un objeto) no se puede convertir con sentido -> error claro
  function texto(v, max, campo, avisos) {
    if (v !== null && v !== undefined && typeof v === 'object')
      throw new Error('El camp «' + campo + '» no és text.');
    var r = LIM.texto(v, max);
    if (r.recortado && avisos)
      avisos.push('«' + campo + "» era massa llarg i s'ha retallat a " + max + ' caràcters.');
    return r.texto;
  }
  function numero(v, campo, max) {
    // como float(x or 0), pero un valor ilegible o fuera de rango da error claro
    if (v === null || v === undefined || v === '' || v === false) return 0;
    if (typeof v === 'object' || v === true)
      throw new Error('El camp «' + campo + '» no és un número vàlid.');
    var n = typeof v === 'number' ? v : CALC.aNumero(String(v).slice(0, 40));
    if (n === null || !isFinite(n))
      throw new Error('El camp «' + campo + '» no és un número vàlid (' + String(v).slice(0, 20) + ').');
    if (Math.abs(n) > max)
      throw new Error('El camp «' + campo + '» és massa gran (màxim ' + LIM.miles(max) + ').');
    return n;
  }
  function booleano(v, campo) {
    // true/false, 1/0 y los textos «true»/«false»; «false» escrito como texto NO es true
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (v === 1 || v === 0) return v === 1;
    var t = typeof v === 'string' ? v.trim().toLowerCase() : null;
    if (t === 'true' || t === '1' || t === 'sí' || t === 'si') return true;
    if (t === 'false' || t === '0' || t === 'no' || t === '') return false;
    throw new Error('El camp «' + campo + '» ha de ser sí o no.');
  }

  /* R-16 · JSON -> escandall. Devuelve un escandall o lanza Error con un mensaje que dice qué pasa. Los JSON antiguos (sin nom_tiquet / visible_tiquet) se abren.
     avisos (opcional): array donde se apuntan los textos que se han recortado. */
  ALM.desDeDict = function (datos, avisos) {
    if (!esObjeto(datos)) throw new Error("El fitxer no és un pressupost d'escandalls.");
    if (Array.isArray(datos.historial))
      throw new Error(
        "Aquest fitxer és una còpia de l'historial, no un pressupost. Importa-la des d'Historial › Importa una còpia.",
      );
    // «{}» se abre como presupuesto vacío (igual que la versión anterior); un objeto con otras claves y ninguna de las nuestras no es un presupuesto
    if (
      Object.keys(datos).length &&
      !CLAVES.some(function (k) {
        return k in datos;
      })
    )
      throw new Error("El fitxer no és un pressupost d'escandalls.");
    if (datos.linies !== undefined && !Array.isArray(datos.linies))
      throw new Error('El fitxer no té la llista de línies.');
    var ls = datos.linies || [];
    if (ls.length > LIM.MAX_LINEAS)
      throw new Error('El pressupost té ' + ls.length + ' línies i el màxim són ' + LIM.MAX_LINEAS + '.');
    var esc = {
      cliente: texto(datos.client, LIM.MAX_CLIENTE, 'client', avisos),
      evento: texto(datos.esdeveniment, LIM.MAX_CLIENTE, 'esdeveniment', avisos),
      fecha: texto(datos.data, LIM.MAX_FECHA, 'data', avisos),
      pax: Math.trunc(numero(datos.pax, 'pax', LIM.MAX_PAX)),
      horas_mano_obra: numero(datos.hores_ma_obra, "hores mà d'obra", LIM.MAX_HORAS),
      lineas: [],
    };
    ls.forEach(function (l, i) {
      if (!esObjeto(l)) throw new Error('La línia ' + (i + 1) + ' no és vàlida.');
      var n = ' (línia ' + (i + 1) + ')';
      esc.lineas.push({
        descripcion: texto(l.descripcio, LIM.MAX_DESCRIPCION, 'descripció' + n, avisos),
        cantidad: numero(l.quantitat, 'quantitat' + n, LIM.MAX_CANTIDAD),
        precio_unitario: numero(l.preu_unitari, 'preu' + n, LIM.MAX_PRECIO_LINEA),
        um: texto(l.um, LIM.MAX_UM, 'um' + n, avisos),
        es_material: booleano(l.es_material, 'es_material' + n),
        cod_proveedor: texto(l.cod_proveidor, LIM.MAX_COD, 'cod_proveidor' + n, avisos),
        cod_articulo: texto(l.cod_article, LIM.MAX_COD, 'cod_article' + n, avisos),
        nombre_tiquet: texto(l.nom_tiquet, LIM.MAX_NOM_TIQUET, 'nom_tiquet' + n, avisos),
        visible_tiquet:
          l.visible_tiquet === undefined ? true : booleano(l.visible_tiquet, 'visible_tiquet' + n),
      });
    });
    return esc;
  };

  /* El texto de un .json -> escandall, con mensajes en catalán para todo lo que puede ir mal (vacío, JSON roto, demasiado grande, no es un presupuesto). */
  ALM.desdeTexto = function (t, avisos) {
    if (t.length > LIM.MAX_BYTES_JSON)
      throw new Error(
        'El fitxer és massa gran per ser un pressupost (màxim ' + (LIM.MAX_BYTES_JSON >> 20) + ' MB).',
      );
    t = t.replace(/^\uFEFF/, '');
    if (!t.trim()) throw new Error('El fitxer està buit.');
    var d;
    try {
      d = JSON.parse(t);
    } catch (e) {
      throw new Error('El fitxer no és un pressupost: no és un JSON vàlid o està malmès.');
    }
    return ALM.desDeDict(d, avisos);
  };

  // Nombre de archivo seguro (sin / \ : * ? " < > |, sin caracteres de control),
  ALM.nombreSeguro = function (t) {
    var limpio = LIM.limpia(t)
      .replace(/[<>:"/\\|?*]/g, '-')
      .replace(/^[ .]+|[ .]+$/g, '');
    return LIM.retalla(limpio, 80) || 'Escandall';
  };

  window.ALM = ALM;
})();
