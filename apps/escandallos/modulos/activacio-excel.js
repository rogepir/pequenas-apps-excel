/* =====================================================================
   ACTIVACIÓN · Escritor del Excel de dos hojas (F-2c · R-40, R-45)
   Coge lo que devuelve ACT.generar(...) y produce el .xlsx: `Solicitud` (cabecera + una fila por producto)
   y `Importación` (solo los títulos). NO escribe ningún texto de cabecera ni de hoja: todo viene de `resultado.hojas`
   (que a su vez sale de ACT.CABECERA_* y ACT.HOJA_*), así que cuando llegue la plantilla definitiva
   se cambian esas constantes y este archivo no se toca.
   - Todo se escribe como TEXTO (t:'s', formato '@'): un nombre que empiece por = + - @ o lleve <script> queda como texto, nunca como fórmula.
   - SheetJS (lib/xlsx.full.min.js, unos 930 KB) se carga SOLO cuando hace falta escribir; abrir la página no la descarga.
     Lo carga xlsx-demanda.js (XLSX_DEMANDA), el único cargador de SheetJS de la app: este archivo no crea ningún <script>.
   - SheetJS CE no escribe estilos (negrita, relleno, panel inmovilizado): solo anchos de columna. Ver R-45 en docs/REGLAS_NEGOCIO.md.
   - Sin DOM salvo el <script> de la carga y la descarga (BR.descargar). Los motivos son { codigo, texto } como en ACT.
   - Lo prueban pruebas/pruebas-excel-activacio.js (síncronas, con la librería ya cargada).
   ===================================================================== */
(function () {
  'use strict';

  var MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  var ANCHO_MIN = 8,
    ANCHO_MAX = 45; // sistema Brigada: máx. caracteres × 1,2 + 2, entre 8 y 45
  var ACX = { MIME: MIME };

  function mot(codigo, texto) {
    return Object.freeze({ codigo: codigo, texto: texto });
  }
  function fallo(codigo, texto) {
    return { ok: false, motivos: [mot(codigo, texto)] };
  }

  /* ---------- carga a demanda de SheetJS ---------- */
  // Un solo cargador para toda la app: xlsx-demanda.js (XLSX_DEMANDA, que activacio.html y pruebas.html cargan antes que este archivo).
  // Aquí solo se reexpone con los nombres que ya usaban esta pantalla y sus pruebas.
  ACX.crea = XLSX_DEMANDA.crea;
  ACX.RUTA = XLSX_DEMANDA.RUTA;
  ACX.cargarLibreria = function () {
    return XLSX_DEMANDA.promesa();
  };

  /* ---------- el libro ---------- */
  function texto(v) {
    return v === null || v === undefined ? '' : String(v);
  }
  // R-40: celda de TEXTO. Nunca .f (fórmula) ni número ni fecha; el formato '@' evita que Excel la reinterprete si el usuario la edita.
  function celda(v) {
    return { t: 's', v: texto(v), z: '@' };
  }
  function anchos(filas) {
    var n = filas.reduce(function (m, f) {
        return Math.max(m, f.length);
      }, 0),
      res = [];
    for (var c = 0; c < n; c++) {
      var mx = filas.reduce(function (m, f) {
        return Math.max(m, texto(f[c]).length);
      }, 0);
      res.push({ width: Math.min(ANCHO_MAX, Math.max(ANCHO_MIN, Math.ceil(mx * 1.2 + 2))) });
    }
    return res;
  }
  function hoja(XLSX, h) {
    var ws = {},
      ancho = h.filas[0].length;
    h.filas.forEach(function (fila, r) {
      fila.forEach(function (v, c) {
        ws[XLSX.utils.encode_cell({ r: r, c: c })] = celda(v);
      });
    });
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: h.filas.length - 1, c: ancho - 1 } });
    ws['!cols'] = anchos(h.filas);
    return ws;
  }
  // Comprueba la forma de lo que dejó ACT.generar: dos hojas, con nombre, cabecera y filas del mismo ancho que la cabecera.
  function formaMala(res) {
    if (!res || res.ok !== true || !Array.isArray(res.hojas) || res.hojas.length === 0)
      return 'El resultat de generar no és vàlid: no hi ha res per escriure.';
    if (typeof res.archivo !== 'string' || res.archivo === '') return "Falta el nom de l'arxiu.";
    for (var i = 0; i < res.hojas.length; i++) {
      var h = res.hojas[i];
      if (
        !h ||
        typeof h.nombre !== 'string' ||
        h.nombre === '' ||
        !Array.isArray(h.filas) ||
        h.filas.length === 0 ||
        !Array.isArray(h.filas[0])
      )
        return 'Una fulla no té nom o capçalera.';
      for (var j = 0; j < h.filas.length; j++) {
        if (!Array.isArray(h.filas[j]) || h.filas[j].length !== h.filas[0].length)
          return (
            'La fila ' +
            (j + 1) +
            ' de la fulla «' +
            h.nombre +
            '» no té el mateix nombre de columnes que la capçalera.'
          );
      }
    }
    return '';
  }

  // construir(XLSX, res): síncrono. { ok:true, bytes:Uint8Array, archivo, mime } o { ok:false, motivos }.
  ACX.construir = function (XLSX, res) {
    var mala = formaMala(res);
    if (mala) return fallo('FORMA', mala);
    try {
      var wb = XLSX.utils.book_new();
      res.hojas.forEach(function (h) {
        XLSX.utils.book_append_sheet(wb, hoja(XLSX, h), h.nombre);
      });
      var bytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
      return { ok: true, motivos: [], bytes: bytes, archivo: res.archivo, mime: MIME };
    } catch (e) {
      return fallo('ESCRIBIR', "No s'ha pogut construir l'Excel: " + (e && e.message ? e.message : e));
    }
  };

  // entregar(XLSX, res, entrega): construye y entrega (síncrono). entrega(blob, nombre, mime) por defecto es BR.descargar;
  // solo se cambia en las pruebas. Devuelve { ok:true, archivo } SOLO cuando el archivo ya se ha construido y entregado.
  ACX.entregar = function (XLSX, res, entrega) {
    var r = ACX.construir(XLSX, res);
    if (!r.ok) return r;
    try {
      (entrega || BR.descargar)(new Blob([r.bytes], { type: MIME }), r.archivo, MIME);
    } catch (e) {
      return fallo('DESCARGA', "No s'ha pogut entregar l'arxiu: " + (e && e.message ? e.message : e));
    }
    return { ok: true, motivos: [], archivo: r.archivo };
  };

  // descargar(res, entrega): carga SheetJS si hace falta y entrega. La promesa se resuelve { ok:true, archivo } SOLO cuando
  // el archivo ya está entregado (R-28): quien llama toma `res.rondaSiguiente` en ese momento y no antes. Si sale
  // { ok:false, motivos }, la ronda se conserva. Nunca rechaza.
  ACX.descargar = function (res, entrega) {
    var mala = formaMala(res);
    if (mala) return Promise.resolve(fallo('FORMA', mala));
    return ACX.cargarLibreria().then(
      function (XLSX) {
        return ACX.entregar(XLSX, res, entrega);
      },
      function (e) {
        return fallo('LIBRERIA', e.message);
      },
    );
  };

  window.ACX = ACX;
})();
