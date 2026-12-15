/* =====================================================================
   BRIGADA WEB · brigada.js v1.1
   Utilidades comunes para apps locales (file://).
   - Script clásico (NO type="module": los módulos ES fallan en file://).
   - Expone un único objeto global: window.BR
   - Sin eval, sin new Function, sin innerHTML con datos, sin red.
   ===================================================================== */
(function () {
  'use strict';

  var BR = {};
  BR.version = '1.1';

  /* ---------- 1. DOM seguro ---------- */
  // BR.el('td', {class: 'num', text: '12'}, hijo1, hijo2)
  // Nunca interpreta HTML. Bloquea atributos on* y URLs javascript:.
  BR.el = function (tag, attrs) {
    var n = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (/^on/i.test(k)) throw new Error('BR.el: usa addEventListener, no atributos on*');
      if (k === 'text') {
        n.textContent = String(v);
        return;
      }
      if (k === 'class') {
        n.className = v;
        return;
      }
      if (k === 'dataset') {
        Object.keys(v).forEach(function (d) {
          n.dataset[d] = v[d];
        });
        return;
      }
      if ((k === 'href' || k === 'src') && /^\s*(javascript|data|vbscript):/i.test(String(v))) {
        throw new Error('BR.el: URL no permitida');
      }
      n.setAttribute(k, v === true ? '' : String(v));
    });
    for (var i = 2; i < arguments.length; i++) {
      var h = arguments[i];
      if (h === null || h === undefined || h === false) continue;
      n.appendChild(typeof h === 'string' || typeof h === 'number' ? document.createTextNode(String(h)) : h);
    }
    return n;
  };
  BR.$ = function (sel, raiz) {
    return (raiz || document).querySelector(sel);
  };
  BR.$$ = function (sel, raiz) {
    return Array.prototype.slice.call((raiz || document).querySelectorAll(sel));
  };
  BR.vaciar = function (n) {
    while (n.firstChild) n.removeChild(n.firstChild);
    return n;
  };

  /* ---------- 2. Formatos (es-ES) ---------- */
  var nf = function (min, max) {
    return new Intl.NumberFormat('es-ES', { minimumFractionDigits: min, maximumFractionDigits: max });
  };
  var F0 = nf(0, 0),
    F2 = nf(2, 2),
    F1 = nf(1, 1),
    F3 = nf(0, 3);
  function conSigno(v, f, suf) {
    if (v === null || v === undefined || v === '' || isNaN(v)) return '';
    if (Number(v) === 0) return '–';
    var s = f.format(Math.abs(v)) + (suf || '');
    return v < 0 ? '(' + s + ')' : s;
  }
  BR.fmt = {
    eur0: function (v) {
      return conSigno(v, F0, ' €');
    },
    eur2: function (v) {
      return conSigno(v, F2, ' €');
    },
    num: function (v) {
      return conSigno(v, F0);
    },
    cant: function (v) {
      return conSigno(v, F3);
    },
    pct: function (v) {
      return conSigno(v * 100, F1, '%');
    },
    horas: function (v) {
      return conSigno(v, F1, ' h');
    },
    fecha: function (d) {
      if (!(d instanceof Date)) d = new Date(d);
      return isNaN(d)
        ? ''
        : d.toLocaleDateString(['ca-ES', 'es-ES'], { day: '2-digit', month: '2-digit', year: 'numeric' });
    },
  };

  // Convierte "1.234,56", "1234.56", "12 €", "(5)" en número. Devuelve NaN si no es número.
  BR.aNumero = function (v) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined) return NaN;
    var s = String(v)
      .trim()
      .replace(/[€%\s]/g, '');
    if (s === '' || s === '–' || s === '-') return 0;
    var neg = /^\(.*\)$/.test(s);
    if (neg) s = s.slice(1, -1);
    if (s.indexOf(',') > -1 && s.indexOf('.') > -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.indexOf(',') > -1) s = s.replace(',', '.');
    var n = Number(s);
    return neg ? -n : n;
  };

  /* ---------- 3. Limpieza de datos (lo típico al venir de Excel) ---------- */
  BR.limpiarTexto = function (v) {
    if (v === null || v === undefined) return '';
    return (
      String(v)
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '') // caracteres de control
        .replace(/\u00a0/g, ' ') // espacio duro de Excel
        .replace(/\s+/g, ' ')
        .trim()
    );
  };
  // Normaliza cabeceras: "  Stock mínimo " -> "stock minimo"
  BR.clave = function (v) {
    return BR.limpiarTexto(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  };
  // Mapea filas con cabeceras variables a un esquema fijo.
  // esquema: { producto: ['producto','articulo'], stock: ['stock','existencias'] }
  BR.mapearColumnas = function (filas, esquema) {
    if (!filas.length) return { filas: [], faltan: Object.keys(esquema) };
    var cab = Object.keys(filas[0]);
    var mapa = {},
      faltan = [];
    Object.keys(esquema).forEach(function (campo) {
      var alias = esquema[campo].map(BR.clave);
      var hit = cab.filter(function (c) {
        return alias.indexOf(BR.clave(c)) > -1;
      })[0];
      if (hit) mapa[campo] = hit;
      else faltan.push(campo);
    });
    var out = filas.map(function (f) {
      var o = {};
      Object.keys(mapa).forEach(function (campo) {
        o[campo] = f[mapa[campo]];
      });
      return o;
    });
    return { filas: out, faltan: faltan };
  };

  /* ---------- 4. Archivos: solo los que elige el usuario ---------- */
  var MAX_MB = 25;
  function validarArchivo(file, extensiones) {
    var nombre = file.name.toLowerCase();
    var ok = extensiones.some(function (e) {
      return nombre.slice(-e.length) === e;
    });
    if (!ok)
      throw new Error(
        'Aquest tipus de fitxer no es pot carregar aquí: «' +
          file.name +
          "». S'accepten: " +
          extensiones.join(', ') +
          '.',
      );
    if (file.size > MAX_MB * 1024 * 1024)
      throw new Error('El fitxer és massa gran (màxim ' + MAX_MB + ' MB).');
    return file;
  }
  // Abre el selector de archivos del sistema. Devuelve Promise<File[]>
  BR.elegirArchivos = function (extensiones, multiple) {
    return new Promise(function (resolve, reject) {
      var inp = BR.el('input', { type: 'file', accept: extensiones.join(','), class: 'oculto' });
      if (multiple) inp.multiple = true;
      inp.addEventListener('change', function () {
        try {
          resolve(
            Array.prototype.map.call(inp.files, function (f) {
              return validarArchivo(f, extensiones);
            }),
          );
        } catch (e) {
          reject(e);
        }
        inp.remove();
      });
      document.body.appendChild(inp);
      inp.click();
    });
  };
  // Convierte un elemento en zona para soltar archivos (y clic para elegir).
  BR.zonaArchivos = function (zona, extensiones, alRecibir) {
    function entregar(files) {
      try {
        alRecibir(
          Array.prototype.map.call(files, function (f) {
            return validarArchivo(f, extensiones);
          }),
        );
      } catch (e) {
        BR.toast(e.message, 'alerta');
      }
    }
    zona.setAttribute('tabindex', '0');
    zona.setAttribute('role', 'button');
    zona.addEventListener('click', function () {
      BR.elegirArchivos(extensiones, true).then(alRecibir, function (e) {
        BR.toast(e.message, 'alerta');
      });
    });
    zona.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        zona.click();
      }
    });
    zona.addEventListener('dragover', function (ev) {
      ev.preventDefault();
      zona.classList.add('br-drop--activa');
    });
    zona.addEventListener('dragleave', function () {
      zona.classList.remove('br-drop--activa');
    });
    zona.addEventListener('drop', function (ev) {
      ev.preventDefault();
      zona.classList.remove('br-drop--activa');
      entregar(ev.dataTransfer.files);
    });
  };
  // Soltar un archivo FUERA de una zona no debe abrirlo en el navegador (con file:// lo mostraría y la app se perdería).
  // Escucha en la ventana, en fase de burbuja: las zonas de arriba ya han llamado a preventDefault y a esas no se las toca.
  function arrastraArchivos(ev) {
    var t = ev.dataTransfer && ev.dataTransfer.types;
    return !!t && Array.prototype.indexOf.call(t, 'Files') > -1;
  }
  window.addEventListener('dragover', function (ev) {
    if (!arrastraArchivos(ev) || ev.defaultPrevented) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'none'; // cursor de «no se puede» y el navegador no hace nada
  });
  window.addEventListener('drop', function (ev) {
    if (arrastraArchivos(ev)) ev.preventDefault();
  });
  BR.leerTexto = function (file) {
    return file.text();
  };
  BR.leerBinario = function (file) {
    return file.arrayBuffer();
  };

  // Nombre de archivo seguro para descargas (sin rutas, sin caracteres raros).
  BR.nombreSeguro = function (nombre) {
    var s = BR.limpiarTexto(nombre)
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\.\.+/g, '.')
      .replace(/^\.+/, '');
    return s.slice(0, 120) || 'archivo';
  };
  // Descarga local: el navegador lo guarda en Descargas (o donde elija el usuario).
  BR.descargar = function (contenido, nombre, tipo) {
    var blob =
      contenido instanceof Blob
        ? contenido
        : new Blob([contenido], { type: tipo || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = BR.el('a', { download: BR.nombreSeguro(nombre) });
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  };

  /* ---------- 5. CSV ---------- */
  // Detecta separador ; o , y respeta comillas. Devuelve array de objetos.
  BR.csv = {
    leer: function (texto) {
      texto = texto.replace(/^\ufeff/, '');
      var primera = texto.split(/\r?\n/)[0] || '';
      var sep = primera.split(';').length >= primera.split(',').length ? ';' : ',';
      var filas = [],
        fila = [],
        campo = '',
        comillas = false;
      for (var i = 0; i < texto.length; i++) {
        var c = texto[i];
        if (comillas) {
          if (c === '"' && texto[i + 1] === '"') {
            campo += '"';
            i++;
          } else if (c === '"') comillas = false;
          else campo += c;
        } else if (c === '"') comillas = true;
        else if (c === sep) {
          fila.push(campo);
          campo = '';
        } else if (c === '\n' || c === '\r') {
          if (c === '\r' && texto[i + 1] === '\n') i++;
          fila.push(campo);
          filas.push(fila);
          fila = [];
          campo = '';
        } else campo += c;
      }
      if (campo !== '' || fila.length) {
        fila.push(campo);
        filas.push(fila);
      }
      filas = filas.filter(function (f) {
        return f.some(function (x) {
          return BR.limpiarTexto(x) !== '';
        });
      });
      if (!filas.length) return [];
      var cab = filas[0].map(BR.limpiarTexto);
      return filas.slice(1).map(function (f) {
        var o = {};
        cab.forEach(function (h, j) {
          o[h] = BR.limpiarTexto(f[j]);
        });
        return o;
      });
    },
    // Exporta para Excel español (; y BOM). Neutraliza inyección de fórmulas (=, +, -, @).
    escribir: function (filas, columnas) {
      columnas = columnas || (filas[0] ? Object.keys(filas[0]) : []);
      function celda(v) {
        if (v === null || v === undefined) v = '';
        if (typeof v === 'number') return String(v).replace('.', ',');
        v = String(v);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
        return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }
      var lineas = [columnas.map(celda).join(';')];
      filas.forEach(function (f) {
        lineas.push(
          columnas
            .map(function (c) {
              return celda(f[c]);
            })
            .join(';'),
        );
      });
      return '﻿' + lineas.join('\r\n');
    },
  };

  /* ---------- 6. Excel (requiere lib/xlsx.full.min.js local) ---------- */
  BR.excel = {
    disponible: function () {
      return typeof window.XLSX !== 'undefined';
    },
    _req: function () {
      if (!BR.excel.disponible())
        throw new Error('Falta lib/xlsx.full.min.js (ver lib/LEEME.md). Puedes usar CSV mientras tanto.');
    },
    // Devuelve { hojas: ['Hoja1', ...], leer(nombreHoja) -> filas[] }
    abrir: function (file) {
      BR.excel._req();
      return file.arrayBuffer().then(function (buf) {
        var wb = window.XLSX.read(buf, { type: 'array', cellDates: true });
        return {
          hojas: wb.SheetNames.slice(),
          leer: function (hoja) {
            var ws = wb.Sheets[hoja || wb.SheetNames[0]];
            var filas = window.XLSX.utils.sheet_to_json(ws, { defval: '', raw: true });
            return filas.map(function (f) {
              var o = {};
              Object.keys(f).forEach(function (k) {
                o[BR.limpiarTexto(k)] = typeof f[k] === 'string' ? BR.limpiarTexto(f[k]) : f[k];
              });
              return o;
            });
          },
        };
      });
    },
    // hojas: { 'Pedido': filas[], 'Resumen': filas[] }
    descargar: function (hojas, nombre) {
      BR.excel._req();
      var wb = window.XLSX.utils.book_new();
      Object.keys(hojas).forEach(function (h) {
        window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(hojas[h]), h.slice(0, 31));
      });
      var out = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      BR.descargar(
        new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        nombre,
      );
    },
  };

  /* ---------- 7. Almacenamiento local (solo si hace falta) ----------
     OJO: en file:// todas las páginas comparten el mismo localStorage.
     Por eso cada app usa su propio prefijo. */
  BR.almacen = function (app) {
    var pref = 'br:' + app + ':';
    return {
      leer: function (k, porDefecto) {
        try {
          var v = localStorage.getItem(pref + k);
          return v === null ? porDefecto : JSON.parse(v);
        } catch {
          return porDefecto;
        }
      },
      guardar: function (k, v) {
        try {
          localStorage.setItem(pref + k, JSON.stringify(v));
          return true;
        } catch {
          BR.toast('No se pudo guardar en este navegador. Exporta una copia.', 'alerta');
          return false;
        }
      },
      borrar: function (k) {
        try {
          localStorage.removeItem(pref + k);
        } catch {
          /* nada */
        }
      },
      // Copia de seguridad a un .json que guarda el usuario
      exportar: function () {
        var datos = {};
        try {
          Object.keys(localStorage).forEach(function (k) {
            if (k.indexOf(pref) === 0) datos[k.slice(pref.length)] = JSON.parse(localStorage.getItem(k));
          });
        } catch {
          /* nada */
        }
        BR.descargar(
          JSON.stringify({ app: app, fecha: new Date().toISOString(), datos: datos }, null, 2),
          app + '_copia.json',
          'application/json',
        );
      },
      importar: function (file) {
        var self = this;
        return file.text().then(function (t) {
          var j = JSON.parse(t); // JSON.parse no ejecuta código
          if (!j || j.app !== app || typeof j.datos !== 'object')
            throw new Error('La copia no es de esta app');
          Object.keys(j.datos).forEach(function (k) {
            self.guardar(k, j.datos[k]);
          });
        });
      },
    };
  };

  /* ---------- 8. Avisos ---------- */
  BR.toast = function (msg, tipo) {
    var cont = BR.$('.br-toasts');
    if (!cont) {
      cont = BR.el('div', { class: 'br-toasts', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(cont);
    }
    var t = BR.el('div', { class: 'br-toast' + (tipo === 'alerta' ? ' br-toast--alerta' : ''), text: msg });
    cont.appendChild(t);
    setTimeout(
      function () {
        t.remove();
      },
      tipo === 'alerta' ? 6000 : 3000,
    );
  };

  /* ---------- 9. KPIs ---------- */
  // BR.kpis(contenedor, [{etiqueta, valor, nota, alerta}]) — máximo 4
  BR.kpis = function (cont, lista) {
    BR.vaciar(cont);
    lista.slice(0, 4).forEach(function (k) {
      cont.appendChild(
        BR.el(
          'div',
          { class: 'br-kpi' + (k.alerta ? ' br-kpi--alerta' : '') },
          BR.el('div', { class: 'br-kpi__etiqueta', text: k.etiqueta }),
          BR.el('div', { class: 'br-kpi__valor', text: k.valor }),
          k.nota ? BR.el('div', { class: 'br-kpi__nota', text: k.nota }) : null,
        ),
      );
    });
  };

  /* ---------- 10. Tabla ordenable ----------
     columnas: [{clave, titulo, tipo:'texto'|'num'|'eur2'|..., render(fila)->Node|string, clase(fila)->string, editable}]
     opciones: {total: filaTotal, alEditar(fila, clave, valor)} */
  BR.tabla = function (cont, columnas, filas, opciones) {
    opciones = opciones || {};
    var orden = { clave: null, dir: 1 };
    var wrap = BR.el('div', { class: 'br-tabla-wrap' });
    var tabla = BR.el('table', { class: 'br-tabla' });
    wrap.appendChild(tabla);
    BR.vaciar(cont).appendChild(wrap);

    function esNum(c) {
      return c.tipo && c.tipo !== 'texto';
    }
    function pintarCelda(c, f) {
      var v = f[c.clave];
      var td = BR.el('td', { class: esNum(c) ? 'num' : '' });
      if (c.render) {
        var r = c.render(f);
        td.appendChild(typeof r === 'string' ? document.createTextNode(r) : r);
      } else
        td.textContent = esNum(c) && BR.fmt[c.tipo] ? BR.fmt[c.tipo](v) : v === undefined ? '' : String(v);
      if (c.clase) {
        var cl = c.clase(f);
        if (cl) td.classList.add(cl);
      }
      // Trazabilidad: si la fila explica de dónde sale este valor, se muestra al pasar el ratón
      if (f._traza && f._traza[c.clave]) {
        td.title = f._traza[c.clave];
        td.classList.add('br-celda-traza');
      }
      if (c.editable) {
        td.classList.add('br-celda-entrada');
        td.contentEditable = 'plaintext-only';
        td.setAttribute('role', 'textbox');
        td.addEventListener('focus', function () {
          td.textContent = v === undefined ? '' : String(v);
        });
        td.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            td.blur();
          }
        });
        td.addEventListener('blur', function () {
          var nuevo = esNum(c) ? BR.aNumero(td.textContent) : BR.limpiarTexto(td.textContent);
          if (esNum(c) && isNaN(nuevo)) {
            BR.toast('Valor no numérico en ' + c.titulo, 'alerta');
            nuevo = v;
          }
          if (opciones.alEditar) opciones.alEditar(f, c.clave, nuevo);
        });
      }
      return td;
    }
    function pintar() {
      BR.vaciar(tabla);
      var trh = BR.el('tr');
      columnas.forEach(function (c, i) {
        var th = BR.el('th', { class: esNum(c) ? 'num' : '', scope: 'col', text: c.titulo, tabindex: '0' });
        th.setAttribute(
          'aria-sort',
          orden.clave === c.clave ? (orden.dir > 0 ? 'ascending' : 'descending') : 'none',
        );
        function ordenar() {
          orden.dir = orden.clave === c.clave ? -orden.dir : 1;
          orden.clave = c.clave;
          pintar();
          var nueva = tabla.querySelectorAll('th')[i];
          if (nueva) nueva.focus(); // pintar() rehace la cabecera: sin esto el teclado se queda sin foco
        }
        th.addEventListener('click', ordenar);
        th.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            ordenar();
          }
        });
        trh.appendChild(th);
      });
      tabla.appendChild(BR.el('thead', null, trh));
      var datos = filas.slice();
      if (orden.clave)
        datos.sort(function (a, b) {
          var x = a[orden.clave],
            y = b[orden.clave];
          if (typeof x === 'number' && typeof y === 'number') return (x - y) * orden.dir;
          return String(x).localeCompare(String(y), 'es', { numeric: true }) * orden.dir;
        });
      var tb = BR.el('tbody');
      if (!datos.length)
        tb.appendChild(
          BR.el(
            'tr',
            null,
            BR.el('td', { colspan: columnas.length, class: 'br-vacio', text: 'Sense dades per mostrar' }),
          ),
        );
      datos.forEach(function (f) {
        var tr = BR.el('tr', { class: f._incidencias && f._incidencias.length ? 'br-fila-incidencia' : '' });
        columnas.forEach(function (c) {
          tr.appendChild(pintarCelda(c, f));
        });
        tb.appendChild(tr);
      });
      if (opciones.total) {
        var tt = BR.el('tr', { class: 'br-total' });
        columnas.forEach(function (c) {
          var v = opciones.total[c.clave];
          tt.appendChild(
            BR.el('td', {
              class: esNum(c) ? 'num' : '',
              text: v === undefined ? '' : esNum(c) && BR.fmt[c.tipo] ? BR.fmt[c.tipo](v) : String(v),
            }),
          );
        });
        tb.appendChild(tt);
      }
      tabla.appendChild(tb);
    }
    pintar();
    return {
      refrescar: function (nuevas, total) {
        filas = nuevas;
        if (total) opciones.total = total;
        pintar();
      },
    };
  };

  /* ---------- 11. Varios ---------- */
  BR.hoy = function () {
    return BR.fmt.fecha(new Date());
  };
  BR.suma = function (filas, k) {
    return filas.reduce(function (s, f) {
      return s + (Number(f[k]) || 0);
    }, 0);
  };
  BR.debounce = function (fn, ms) {
    var t;
    return function () {
      var a = arguments,
        s = this;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(s, a);
      }, ms || 200);
    };
  };

  // No se congela: js/brigada-datos.js añade BR.dinero, BR.fechas, BR.validar, BR.cuadre, BR.prueba
  window.BR = BR;
})();
