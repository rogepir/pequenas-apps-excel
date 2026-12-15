/* =====================================================================
   REGLAS · Activación de producto (R-27 … R-45) · F-2c
   Lógica pura: sin DOM, sin archivos, sin red. La pantalla (activacio.js) y el Excel (activacio-excel.js) se apoyan en esto.
   Lo prueban pruebas/pruebas-activacio.js y pruebas-activacio-salida.js (resultados esperados escritos a mano, nunca leídos de este archivo).
   Todo se devuelve como objeto NUEVO y congelado: lo que entra nunca se modifica.
   Una "ronda" es una lista de líneas, una por producto (R-33), con un máximo de 20 (R-27).
   Una línea = los datos del producto tal como los da la tarifa (TARIFA.crearBD → buscarArticulos → ofertas):
     { cod_proveedor, proveedor, cod_articulo, articulo, precio, um, fecha_desde }
   más lo que se rellena a mano: { fecha_inicio 'aaaa-mm-dd', fecha_fin 'aaaa-mm-dd' o '', accion 'INCLUIR'|'EXCLUIR' }.
   Los motivos de rechazo son { codigo, texto } (el código es estable, el texto va en catalán, como la pantalla).
   ===================================================================== */
(function () {
  'use strict';

  var ACT = {};

  // R-27 · tope de productos por ronda
  ACT.MAX_PRODUCTOS = 20;
  // R-30 · rango de años creíble para una fecha de activación (Supuesta)
  ACT.ANIO_MIN = 2000;
  ACT.ANIO_MAX = 2099;
  // R-42 · letras máximas de un texto que se escribe en el Excel (la tarifa ya limita a 200; Supuesta)
  ACT.MAX_TEXTO = 200;
  var MAX_UM = 20;

  // R-40 · las dos hojas del Excel de solicitud (nombres y títulos de ejemplo, fáciles de adaptar a otra plantilla).
  ACT.HOJA_SOLICITUD = 'Solicitud';
  ACT.HOJA_CARGA = 'Importación';
  ACT.CABECERA_SOLICITUD = [
    'Código centro',
    'Centro',
    'Código proveedor',
    'Proveedor',
    'Código artículo',
    'Artículo',
    'Fecha inicio',
    'Fecha fin',
    'Acción',
  ];
  ACT.CABECERA_CARGA = ['Código artículo', 'Zona', 'Código proveedor', 'Fecha inicio', 'Fecha fin', 'Acción'];

  // R-35 · centros de demostración (inventados; el código de centro tiene la forma DEMO-nn). Solo nombre, código y sociedad: ningún dato de persona.
  // La sociedad se guarda por si acaso; no se escribe en el Excel.
  ACT.CENTROS = Object.freeze(
    [
      ['Residencia Los Almendros (demo)', 'DEMO-01', 'Sociedad Demo A'],
      ['Colegio Río Claro (demo)', 'DEMO-02', 'Sociedad Demo A'],
      ['Centro de Día Villa Ficticia (demo)', 'DEMO-03', 'Sociedad Demo A'],
      ['Residencia Campo de Estrellas (demo)', 'DEMO-04', 'Sociedad Demo A'],
      ['Colegio Monte Imaginario (demo)', 'DEMO-05', 'Sociedad Demo B'],
      ['Comedor Valle de Mentira (demo)', 'DEMO-06', 'Sociedad Demo B'],
      ['Residencia Playa Inventada (demo)', 'DEMO-07', 'Sociedad Demo B'],
      ['Colegio Cumbres de Cartón (demo)', 'DEMO-08', 'Sociedad Demo A'],
      ['Centro Isla de Papel (demo)', 'DEMO-09', 'Sociedad Demo A'],
    ].map(function (c) {
      return Object.freeze({ nombre: c[0], codigo: c[1], sociedad: c[2] });
    }),
  );

  /* ---------- utilidades ---------- */
  function mot(codigo, texto, extra) {
    return Object.freeze(Object.assign({ codigo: codigo, texto: texto }, extra || {}));
  }
  function p2(n) {
    return (n < 10 ? '0' : '') + n;
  }
  // R-42 · texto limpio: sin caracteres de control ni invisibles, espacios colapsados. Los números (códigos de Excel) pasan a texto.
  function limpiar(v) {
    if (typeof v === 'number') v = isFinite(v) ? String(v) : '';
    if (typeof v !== 'string') return '';
    return v
      .replace(/[​-‏‪-‮⁠-⁤﻿]/g, '')
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function clave(l) {
    return l.cod_proveedor.toUpperCase() + '|' + l.cod_articulo.toUpperCase();
  }

  /* ---------- R-30 · fechas ---------- */
  var RE_ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
  var RE_ES = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/;
  // Solo 'aaaa-mm-dd' (lo que da el selector de fecha) y 'dd/mm/aaaa' (también con . o -). Año de 2 cifras: NO (¿04/12/26 es 2026 o 1926?).
  ACT.leerFecha = function (v) {
    var s = limpiar(v),
      m,
      a,
      mes,
      d;
    if (v === null || v === undefined || (typeof v === 'string' && s === ''))
      return { ok: false, error: 'FALTA' };
    if (typeof v !== 'string' && typeof v !== 'number') return { ok: false, error: 'FORMATO' }; // objeto, lista, sí/no, fecha ya hecha…
    if ((m = RE_ISO.exec(s))) {
      a = +m[1];
      mes = +m[2];
      d = +m[3];
    } else if ((m = RE_ES.exec(s))) {
      d = +m[1];
      mes = +m[2];
      a = +m[3];
    } else return { ok: false, error: 'FORMATO' };
    if (a < ACT.ANIO_MIN || a > ACT.ANIO_MAX) return { ok: false, error: 'ANIO' };
    var t = new Date(Date.UTC(a, mes - 1, d));
    if (t.getUTCFullYear() !== a || t.getUTCMonth() !== mes - 1 || t.getUTCDate() !== d)
      return { ok: false, error: 'CALENDARIO' };
    return { ok: true, iso: a + '-' + p2(mes) + '-' + p2(d), texto: p2(d) + '/' + p2(mes) + '/' + a };
  };
  var TEXTO_FECHA = {
    FALTA: 'no hi és.',
    FORMATO: "no s'entén; escriu-la com dd/mm/aaaa.",
    CALENDARIO: 'no existeix al calendari.',
    ANIO: "l'any ha de ser entre " + ACT.ANIO_MIN + ' i ' + ACT.ANIO_MAX + '.',
  };
  // 'aaaa-mm-dd' → 'dd/mm/aaaa'
  ACT.textoFecha = function (iso) {
    var m = RE_ISO.exec(iso || '');
    return m ? p2(+m[3]) + '/' + p2(+m[2]) + '/' + m[1] : '';
  };
  // R-31 · sin fecha fin se escribe un guion, nunca una celda vacía
  ACT.textoFin = function (iso) {
    return iso === '' ? '-' : ACT.textoFecha(iso);
  };

  ACT.fechaInicio = function (v) {
    var r = ACT.leerFecha(v);
    return r.ok
      ? r
      : { ok: false, motivo: mot('INICIO_' + r.error, "Data d'inici: " + TEXTO_FECHA[r.error]) };
  };
  var SIN_FIN = ['', '-', '–', '—'];
  // inicioIso: la fecha de inicio ya válida, para comprobar el orden; '' si no hay (entonces no se compara)
  ACT.fechaFin = function (v, inicioIso) {
    var s = limpiar(v);
    if (SIN_FIN.indexOf(s) > -1) return { ok: true, iso: '', texto: '-', sinFin: true };
    var r = ACT.leerFecha(s);
    if (!r.ok) return { ok: false, motivo: mot('FIN_' + r.error, 'Data de fi: ' + TEXTO_FECHA[r.error]) };
    if (inicioIso && r.iso < inicioIso)
      return { ok: false, motivo: mot('FIN_ANTERIOR', "La data de fi és anterior a la d'inici.") };
    return { ok: true, iso: r.iso, texto: r.texto, sinFin: false };
  };

  /* ---------- R-32 · incluir / excluir ---------- */
  ACT.ACCIONES = Object.freeze(['INCLUIR', 'EXCLUIR']);
  // Solo dos valores, sin texto libre y sin valor por defecto: hay que elegir.
  ACT.accion = function (v) {
    var s = limpiar(v).toUpperCase();
    return ACT.ACCIONES.indexOf(s) > -1
      ? { ok: true, valor: s }
      : { ok: false, motivo: mot('ACCION', 'Tria Incloure o Excloure.') };
  };

  /* ---------- R-41 · ficha del producto ---------- */
  ACT.ficha = function (p) {
    var motivos = [],
      avisos = [];
    if (!p || typeof p !== 'object')
      return { ok: false, motivos: [mot('PRODUCTO', 'Falta el producte.')], avisos: [] };
    var f = {
      cod_proveedor: limpiar(p.cod_proveedor),
      proveedor: limpiar(p.proveedor),
      cod_articulo: limpiar(p.cod_articulo),
      articulo: limpiar(p.articulo),
    };
    if (!f.cod_proveedor || !f.proveedor || !f.cod_articulo || !f.articulo)
      motivos.push(mot('PRODUCTO', "Falten dades del producte (codi o nom de l'article o del proveïdor)."));
    ['cod_proveedor', 'proveedor', 'cod_articulo', 'articulo'].forEach(function (k) {
      if (f[k].length > ACT.MAX_TEXTO)
        motivos.push(
          mot('TEXTO_LARGO', 'Un text del producte passa de ' + ACT.MAX_TEXTO + ' lletres.', { campo: k }),
        );
    });
    var precio = typeof p.precio === 'number' && isFinite(p.precio) && p.precio > 0 ? p.precio : 0;
    if (precio === 0) avisos.push(mot('PRECIO_CERO', 'Sense preu a la tarifa: potser falta el preu.'));
    f.precio = precio;
    f.um = limpiar(p.um).slice(0, MAX_UM);
    f.fecha_desde =
      typeof p.fecha_desde === 'string' && ACT.leerFecha(p.fecha_desde).ok
        ? ACT.leerFecha(p.fecha_desde).iso
        : '';
    return motivos.length
      ? { ok: false, motivos: motivos, avisos: avisos }
      : { ok: true, ficha: Object.freeze(f), avisos: avisos, motivos: [] };
  };

  /* ---------- una línea completa (sirve para añadir y para volver a comprobar al generar) ---------- */
  function validarEntrada(e) {
    if (!e || typeof e !== 'object')
      return { ok: false, motivos: [mot('PRODUCTO', 'Falta el producte.')], avisos: [] };
    var motivos = [],
      f = ACT.ficha(e.producto),
      ini = ACT.fechaInicio(e.fecha_inicio),
      acc = ACT.accion(e.accion);
    var fin = ACT.fechaFin(e.fecha_fin, ini.ok ? ini.iso : '');
    if (!f.ok) motivos = motivos.concat(f.motivos);
    if (!ini.ok) motivos.push(ini.motivo);
    if (!fin.ok) motivos.push(fin.motivo);
    if (!acc.ok) motivos.push(acc.motivo);
    if (motivos.length) return { ok: false, motivos: motivos, avisos: f.avisos };
    return {
      ok: true,
      motivos: [],
      avisos: f.avisos,
      linea: Object.freeze(
        Object.assign({}, f.ficha, { fecha_inicio: ini.iso, fecha_fin: fin.iso, accion: acc.valor }),
      ),
    };
  }
  function entradaDeLinea(l) {
    return l && typeof l === 'object'
      ? { producto: l, fecha_inicio: l.fecha_inicio, fecha_fin: l.fecha_fin, accion: l.accion }
      : null;
  }

  /* ---------- la ronda ---------- */
  ACT.rondaVacia = function () {
    return Object.freeze([]);
  };
  // R-44 · hay algo sin generar: al cerrar la pestaña se avisa antes de perderlo
  ACT.hayPendiente = function (ronda) {
    return Array.isArray(ronda) && ronda.length > 0;
  };

  // R-27 (tope), R-33 (una línea por producto), R-37 (repetido). Si no entra, la ronda que vuelve es la MISMA que entró.
  ACT.anadir = function (ronda, entrada) {
    if (!Array.isArray(ronda)) ronda = ACT.rondaVacia();
    if (ronda.length >= ACT.MAX_PRODUCTOS) {
      return {
        ok: false,
        ronda: ronda,
        avisos: [],
        motivos: [
          mot(
            'TOPE',
            'La ronda ja té ' +
              ACT.MAX_PRODUCTOS +
              " productes, que és el màxim. Genera l'Excel i comença una ronda nova.",
          ),
        ],
      };
    }
    var v = validarEntrada(entrada);
    if (
      v.ok &&
      ronda.some(function (l) {
        return l && l.cod_proveedor && l.cod_articulo && clave(l) === clave(v.linea);
      })
    ) {
      return {
        ok: false,
        ronda: ronda,
        avisos: v.avisos,
        motivos: [
          mot(
            'REPETIDO',
            "Aquest article d'aquest proveïdor ja és a la ronda. Treu la línia anterior si el vols canviar.",
          ),
        ],
      };
    }
    if (!v.ok) return { ok: false, ronda: ronda, avisos: v.avisos, motivos: v.motivos };
    return {
      ok: true,
      ronda: Object.freeze(ronda.concat([v.linea])),
      linea: v.linea,
      avisos: v.avisos,
      motivos: [],
    };
  };

  ACT.quitar = function (ronda, indice) {
    if (!Array.isArray(ronda)) ronda = ACT.rondaVacia();
    if (typeof indice !== 'number' || indice % 1 !== 0 || indice < 0 || indice >= ronda.length)
      return { ok: false, ronda: ronda };
    return {
      ok: true,
      ronda: Object.freeze(
        ronda.filter(function (_, i) {
          return i !== indice;
        }),
      ),
    };
  };

  /* ---------- R-35 / R-36 · centro ---------- */
  ACT.descripcionCentro = function (c) {
    return c.nombre + ' ' + c.codigo;
  }; // nombre + espacio + código de centro, como en la solicitud
  // Se busca por código de centro exacto (sin distinguir mayúsculas). Lo que no está en la lista, o no es texto, no existe.
  ACT.buscarCentro = function (codigo) {
    var s = limpiar(codigo).toUpperCase();
    for (var i = 0; i < ACT.CENTROS.length; i++)
      if (s !== '' && ACT.CENTROS[i].codigo === s) return ACT.CENTROS[i];
    return null;
  };
  // Lo que se guarda como «último centro» y lo que se lee al volver: siempre pasa por la lista. Un valor guardado raro o viejo = ningún centro.
  ACT.centroRecordado = function (guardado) {
    return ACT.buscarCentro(guardado);
  };
  ACT.valorARecordar = function (codigo) {
    var c = ACT.buscarCentro(codigo);
    return c ? c.codigo : null;
  };

  /* ---------- R-38 / R-39 · nombre del archivo ---------- */
  // hoy: un Date (la fecha de generar) o 'aaaa-mm-dd'. «2026-12-06 activacio productes.xlsx»: sin el nombre de ningún artículo.
  ACT.nombreArchivo = function (hoy) {
    var iso =
      hoy instanceof Date
        ? isNaN(hoy.getTime())
          ? ''
          : hoy.getFullYear() + '-' + p2(hoy.getMonth() + 1) + '-' + p2(hoy.getDate())
        : hoy;
    var f = ACT.leerFecha(iso);
    return f.ok
      ? { ok: true, nombre: f.iso + ' activacio productes.xlsx' }
      : { ok: false, motivo: mot('HOY', "No es pot posar la data d'avui al nom de l'arxiu.") };
  };

  /* ---------- R-28 / R-29 / R-33 / R-34 / R-40 · generar ---------- */
  // Devuelve las dos hojas como filas de texto + el nombre del archivo + la ronda que toca DESPUÉS (vacía).
  // Quien llama toma `rondaSiguiente` solo cuando el archivo ya se ha construido y descargado. Si algo falla, rondaSiguiente es la ronda que entró: no se pierde nada.
  ACT.generar = function (ronda, codigo, hoy) {
    var motivos = [];
    if (!Array.isArray(ronda)) ronda = ACT.rondaVacia();
    function fallo(ms) {
      return { ok: false, motivos: ms, ronda: ronda, rondaSiguiente: ronda };
    }
    if (ronda.length === 0) return fallo([mot('VACIA', 'No hi ha cap producte a la ronda.')]);
    if (ronda.length > ACT.MAX_PRODUCTOS)
      return fallo([mot('TOPE', 'La ronda té més de ' + ACT.MAX_PRODUCTOS + ' productes.')]);
    var centro = ACT.buscarCentro(codigo),
      arch = ACT.nombreArchivo(hoy),
      vistos = {},
      filas = [];
    if (!centro) motivos.push(mot('CENTRO', 'Tria un centre de la llista.'));
    if (!arch.ok) motivos.push(arch.motivo);
    ronda.forEach(function (l, i) {
      var v = validarEntrada(entradaDeLinea(l));
      if (!v.ok) {
        v.motivos.forEach(function (m) {
          motivos.push(mot(m.codigo, m.texto, { linea: i + 1 }));
        });
        return;
      }
      var k = clave(v.linea);
      if (vistos[k]) motivos.push(mot('REPETIDO', 'Article repetit a la ronda.', { linea: i + 1 }));
      vistos[k] = true;
      // R-34: el código de centro y su descripción van en TODAS las filas, no solo en la primera. R-33: una fila por producto.
      filas.push([
        centro ? centro.codigo : '',
        centro ? ACT.descripcionCentro(centro) : '',
        v.linea.cod_proveedor,
        v.linea.proveedor,
        v.linea.cod_articulo,
        v.linea.articulo,
        ACT.textoFecha(v.linea.fecha_inicio),
        ACT.textoFin(v.linea.fecha_fin),
        v.linea.accion,
      ]);
    });
    if (motivos.length) return fallo(motivos);
    return {
      ok: true,
      motivos: [],
      n: filas.length,
      archivo: arch.nombre,
      // R-40: la hoja `Importación` va solo con los títulos; la app no la rellena (la «Zona» la pone quien recibe la solicitud)
      hojas: Object.freeze([
        Object.freeze({
          nombre: ACT.HOJA_SOLICITUD,
          filas: Object.freeze([ACT.CABECERA_SOLICITUD].concat(filas)),
        }),
        Object.freeze({ nombre: ACT.HOJA_CARGA, filas: Object.freeze([ACT.CABECERA_CARGA]) }),
      ]),
      ronda: ronda,
      rondaSiguiente: ACT.rondaVacia(), // R-28
    };
  };

  window.ACT = ACT;
})();
