/* =====================================================================
   BRIGADA WEB · brigada-datos.js v1.1
   Lo que hace que una app sea FIABLE, no solo bonita:
   - BR.dinero      cálculos en céntimos, redondeos explícitos, reparto sin descuadre
   - BR.cantidad    redondeo a envase/múltiplo y unidades sobrantes ("fantasma")
   - BR.fechas      fechas de Excel, días de servicio, periodos
   - BR.validar     incidencias por fila (nunca descartar en silencio)
   - BR.cuadre      comprobar que un total coincide por dos caminos
   - BR.trazar      explicar de dónde sale cada número
   - BR.prueba      casos de prueba ejecutables en el navegador
   Requiere js/brigada.js cargado antes.
   ===================================================================== */
(function () {
  'use strict';
  var BR = window.BR;
  if (!BR) throw new Error('Carga js/brigada.js antes que brigada-datos.js');

  /* Redondeo decimal sin errores de coma flotante (1.005 -> 1.01, no 1.00) */
  function redondear(v, dec, modo) {
    var f = Math.pow(10, dec || 0);
    var x = Number((Math.abs(v) * f).toFixed(6));
    var r = modo === 'arriba' ? Math.ceil(x) : modo === 'abajo' ? Math.floor(x) : Math.round(x);
    return (v < 0 ? -r : r) / f;
  }
  BR.redondear = redondear;

  /* ---------- 1. Dinero: siempre en CÉNTIMOS ENTEROS ----------
     0.1 + 0.2 = 0.30000000000000004 en JS. Con céntimos enteros no pasa. */
  BR.dinero = {
    // 12,345 € -> 1235 céntimos (modo: 'mitad' | 'arriba' | 'abajo')
    cent: function (euros, modo) {
      return Math.round(redondear(Number(euros) * 100, 0, modo));
    },
    euros: function (cent) {
      return cent / 100;
    },
    // Importe de una línea: cantidad × precio, redondeado UNA vez al céntimo
    linea: function (cantidad, precioEuros, modo) {
      return Math.round(redondear(Number(cantidad) * Number(precioEuros) * 100, 0, modo));
    },
    sumar: function (lista) {
      return lista.reduce(function (s, c) {
        return s + (Math.round(c) || 0);
      }, 0);
    },
    // Reparte un total entre partes proporcionalmente; la suma SIEMPRE da el total.
    // (método del mayor resto: los céntimos sobrantes van a las partes con mayor decimal)
    repartir: function (totalCent, pesos) {
      var sumaP = pesos.reduce(function (s, p) {
        return s + p;
      }, 0);
      if (!sumaP)
        return pesos.map(function () {
          return 0;
        });
      var base = pesos.map(function (p) {
        var e = (totalCent * p) / sumaP;
        return { ent: Math.floor(e), resto: e - Math.floor(e) };
      });
      var falta =
        totalCent -
        base.reduce(function (s, b) {
          return s + b.ent;
        }, 0);
      base
        .map(function (b, i) {
          return { i: i, r: b.resto };
        })
        .sort(function (a, b) {
          return b.r - a.r;
        })
        .slice(0, falta)
        .forEach(function (x) {
          base[x.i].ent += 1;
        });
      return base.map(function (b) {
        return b.ent;
      });
    },
    // IVA: por línea o sobre el total dan céntimos distintos. La regla se decide, no se supone.
    iva: function (baseCent, tipoPct) {
      var cuota = Math.round(redondear((baseCent * tipoPct) / 100, 0));
      return { base: baseCent, cuota: cuota, total: baseCent + cuota };
    },
    // Diferencia entre redondear cada línea y redondear el total: el "céntimo fantasma"
    descuadreRedondeo: function (cantidades, precios) {
      var porLinea = cantidades.reduce(function (s, q, i) {
        return s + BR.dinero.linea(q, precios[i]);
      }, 0);
      var exacto = cantidades.reduce(function (s, q, i) {
        return s + q * precios[i] * 100;
      }, 0);
      return porLinea - Math.round(redondear(exacto, 0));
    },
  };

  /* ---------- 2. Cantidades: envases, múltiplos y unidades fantasma ---------- */
  BR.cantidad = {
    // Necesito 7, se vende de 6 en 6 -> pido 12, sobran 5 (unidades fantasma)
    aMultiplo: function (necesario, multiplo, modo) {
      if (!multiplo || multiplo <= 0) return { pedir: necesario, envases: null, sobrante: 0 };
      var env =
        modo === 'abajo'
          ? Math.floor(redondear(necesario / multiplo, 6))
          : Math.ceil(redondear(necesario / multiplo, 6));
      var pedir = redondear(env * multiplo, 6);
      return { pedir: pedir, envases: env, sobrante: redondear(pedir - necesario, 6) };
    },
    // Precio de una unidad suelta cuando se compra por envase/kg
    precioUnidad: function (precioEnvase, unidadesPorEnvase) {
      return unidadesPorEnvase ? precioEnvase / unidadesPorEnvase : NaN;
    },
  };

  /* ---------- 3. Fechas ---------- */
  var p2 = function (n) {
    return (n < 10 ? '0' : '') + n;
  };
  BR.fechas = {
    // Acepta Date, número de serie de Excel, 'dd/mm/aaaa', 'dd-mm-aa', 'aaaa-mm-dd'. Devuelve Date (00:00) o null.
    leer: function (v) {
      if (v instanceof Date) return isNaN(v) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
      if (typeof v === 'number' && v > 20000 && v < 80000) {
        // serie Excel (1900)
        var d = new Date(Math.round((v - 25569) * 86400000));
        return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      }
      var s = BR.limpiarTexto(v),
        m;
      if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return BR.fechas._crear(+m[1], +m[2], +m[3]);
      if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(s))) {
        var a = +m[3];
        if (a < 100) a += 2000;
        return BR.fechas._crear(a, +m[2], +m[1]);
      }
      return null;
    },
    _crear: function (a, mes, dia) {
      var d = new Date(a, mes - 1, dia);
      return d.getFullYear() === a && d.getMonth() === mes - 1 && d.getDate() === dia ? d : null; // rechaza 31/02
    },
    clave: function (d) {
      return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    },
    mes: function (d) {
      return d.getFullYear() + '-' + p2(d.getMonth() + 1);
    },
    diaSemana: function (d) {
      return d.getDay() === 0 ? 7 : d.getDay();
    }, // 1 = lunes … 7 = domingo
    nombreDia: function (d) {
      return ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][
        BR.fechas.diaSemana(d)
      ];
    },
    rango: function (desde, hasta) {
      var out = [],
        d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
      while (d <= hasta) {
        out.push(new Date(d));
        d.setDate(d.getDate() + 1);
      }
      return out;
    },
    // Días de servicio entre dos fechas. opciones: {dias: [1..7], festivos: ['2026-12-25', …]}
    diasServicio: function (desde, hasta, opciones) {
      opciones = opciones || {};
      var dias = opciones.dias || [1, 2, 3, 4, 5, 6, 7],
        fest = opciones.festivos || [];
      return BR.fechas.rango(desde, hasta).filter(function (d) {
        return dias.indexOf(BR.fechas.diaSemana(d)) > -1 && fest.indexOf(BR.fechas.clave(d)) === -1;
      });
    },
    enPeriodo: function (d, desde, hasta) {
      return d >= desde && d <= hasta;
    },
    ultimoDiaMes: function (a, mes) {
      return new Date(a, mes, 0);
    },
  };

  /* ---------- 4. Validación con incidencias ----------
     reglas: { campo: { requerido, tipo: 'texto'|'numero'|'entero'|'fecha', min, max, lista: [...], unico, gravedad } }
     extra:  [ { id: 'R-07', gravedad: 'revisar', comprobar: function (fila) { return 'mensaje' | null; } } ]
     gravedad: 'bloquea' (la fila NO entra en cálculos) · 'revisar' (entra, pero marcada) · 'info'
     Devuelve { validas, todas, incidencias }  — ninguna fila desaparece sin dejar rastro. */
  BR.validar = function (filas, reglas, extra, opciones) {
    opciones = opciones || {};
    var offset = opciones.filaInicial || 2; // fila 1 = cabecera en Excel
    var incidencias = [],
      vistos = {};
    var todas = filas.map(function (orig, i) {
      var f = Object.assign({}, orig);
      f._fila = i + offset;
      f._incidencias = [];
      function inc(campo, msg, grav, regla) {
        var x = {
          fila: f._fila,
          campo: campo,
          valor: orig[campo],
          mensaje: msg,
          gravedad: grav || 'bloquea',
          regla: regla || '',
        };
        f._incidencias.push(x);
        incidencias.push(x);
      }
      Object.keys(reglas).forEach(function (campo) {
        var r = reglas[campo],
          v = f[campo],
          g = r.gravedad;
        var vacio = v === undefined || v === null || BR.limpiarTexto(v) === '';
        if (vacio) {
          if (r.requerido) inc(campo, 'Falta ' + campo, g, r.regla);
          return;
        }
        if (r.tipo === 'numero' || r.tipo === 'entero') {
          var n = BR.aNumero(v);
          if (isNaN(n)) return inc(campo, '"' + v + '" no es un número', g, r.regla);
          if (r.tipo === 'entero' && n !== Math.round(n))
            inc(campo, campo + ' debería ser entero (' + v + ')', 'revisar', r.regla);
          f[campo] = n;
          if (r.min !== undefined && n < r.min)
            inc(campo, campo + ' por debajo de ' + r.min + ' (' + v + ')', g || 'revisar', r.regla);
          if (r.max !== undefined && n > r.max)
            inc(campo, campo + ' por encima de ' + r.max + ' (' + v + ')', g || 'revisar', r.regla);
        } else if (r.tipo === 'fecha') {
          var d = BR.fechas.leer(v);
          if (!d) return inc(campo, '"' + v + '" no es una fecha válida', g, r.regla);
          f[campo] = d;
        } else {
          f[campo] = BR.limpiarTexto(v);
        }
        if (r.lista) {
          var claves = r.lista.map(BR.clave);
          if (claves.indexOf(BR.clave(f[campo])) === -1)
            inc(campo, '"' + v + '" no está en la lista de ' + campo + ' conocidos', g || 'revisar', r.regla);
        }
        if (r.unico) {
          var k = campo + '|' + BR.clave(f[campo] instanceof Date ? BR.fechas.clave(f[campo]) : f[campo]);
          if (vistos[k])
            inc(campo, campo + ' repetido (también en fila ' + vistos[k] + ')', g || 'revisar', r.regla);
          else vistos[k] = f._fila;
        }
      });
      (extra || []).forEach(function (r) {
        var msg = r.comprobar(f);
        if (msg) inc(r.campo || '', msg, r.gravedad || 'revisar', r.id);
      });
      return f;
    });
    var validas = todas.filter(function (f) {
      return !f._incidencias.some(function (x) {
        return x.gravedad === 'bloquea';
      });
    });
    return { validas: validas, todas: todas, incidencias: incidencias };
  };

  // Reglas reutilizables para BR.validar(…, extra)
  BR.reglasComunes = {
    // Filas "TOTAL"/"Suma" dentro de los datos: si no se excluyen, se suman dos veces
    filaTotal: function (campo) {
      return {
        id: 'D-01',
        campo: campo,
        gravedad: 'bloquea',
        comprobar: function (f) {
          return /^(total|totales|suma|subtotal)\b/i.test(BR.limpiarTexto(f[campo]))
            ? 'Fila de total dentro de los datos: se excluye para no sumarla dos veces'
            : null;
        },
      };
    },
    // Errores de fórmula de Excel en cualquier campo
    errorExcel: function () {
      return {
        id: 'D-02',
        gravedad: 'bloquea',
        comprobar: function (f) {
          var k = Object.keys(f).filter(function (c) {
            return (
              c[0] !== '_' &&
              /^#(N\/A|REF!|¡REF!|VALUE!|¡VALOR!|DIV\/0!|¡DIV\/0!|NAME\?|¿NOMBRE\?|NUM!|¡NUM!)/i.test(
                String(f[c]),
              )
            );
          })[0];
          return k ? 'Error de fórmula de Excel en ' + k + ' (' + f[k] + ')' : null;
        },
      };
    },
  };

  // Panel de incidencias plegable
  BR.pintarIncidencias = function (cont, incidencias) {
    BR.vaciar(cont);
    if (!incidencias.length) {
      cont.appendChild(
        BR.el('div', { class: 'br-aviso br-aviso--ok', text: '✓ Sin incidencias en los datos cargados.' }),
      );
      return;
    }
    var nb = incidencias.filter(function (x) {
      return x.gravedad === 'bloquea';
    }).length;
    var det = BR.el(
      'details',
      { class: 'br-incidencias br-aviso ' + (nb ? 'br-aviso--alerta' : 'br-aviso--supuesto'), open: nb > 0 },
      BR.el('summary', {
        text:
          incidencias.length +
          ' incidencias · ' +
          nb +
          ' filas fuera del cálculo · ' +
          (incidencias.length - nb) +
          ' para revisar',
      }),
    );
    var cols = [
      { clave: 'fila', titulo: 'Fila', tipo: 'num' },
      {
        clave: 'gravedad',
        titulo: 'Gravedad',
        render: function (x) {
          return BR.el('span', { class: 'br-gravedad br-gravedad--' + x.gravedad, text: x.gravedad });
        },
      },
      { clave: 'campo', titulo: 'Campo' },
      { clave: 'mensaje', titulo: 'Qué pasa' },
      { clave: 'regla', titulo: 'Regla' },
    ];
    var caja = BR.el('div');
    det.appendChild(caja);
    cont.appendChild(det);
    BR.tabla(caja, cols, incidencias);
  };

  /* ---------- 5. Cuadres: el mismo total por dos caminos ----------
     BR.cuadre('Raciones servidas = facturadas', a, b, {tolerancia: 0, formato: BR.fmt.num}) */
  BR.cuadre = function (nombre, a, b, opciones) {
    opciones = opciones || {};
    var dif = redondear(a - b, 6);
    return {
      nombre: nombre,
      a: a,
      b: b,
      dif: dif,
      ok: Math.abs(dif) <= (opciones.tolerancia || 0),
      formato: opciones.formato || BR.fmt.num,
    };
  };
  BR.pintarCuadres = function (cont, lista) {
    BR.vaciar(cont);
    var caja = BR.el('div', { class: 'br-cuadres' });
    lista.forEach(function (c) {
      caja.appendChild(
        BR.el(
          'div',
          { class: 'br-cuadre ' + (c.ok ? 'br-cuadre--ok' : 'br-cuadre--ko') },
          BR.el('span', {
            class: 'br-cuadre__icono',
            text: c.ok ? '✓' : '✗',
            'aria-label': c.ok ? 'quadra' : 'no quadra',
          }),
          BR.el('span', { text: c.nombre }),
          BR.el('span', {
            class: 'br-cuadre__dif',
            text: c.ok ? c.formato(c.a) || '0' : 'Diferència: ' + (c.formato(c.dif) || c.dif),
          }),
        ),
      );
    });
    cont.appendChild(caja);
    return lista.every(function (c) {
      return c.ok;
    });
  };

  /* ---------- 6. Trazabilidad ----------
     BR.trazar(fila, 'importe', '10 kg × 2,00 €/kg = 20,00 €') -> se ve al pasar el ratón por la celda */
  BR.trazar = function (fila, campo, texto) {
    if (!fila._traza) Object.defineProperty(fila, '_traza', { value: {}, enumerable: false, writable: true });
    fila._traza[campo] = texto;
    return fila;
  };

  /* ---------- 7. Pruebas ejecutables (pruebas/pruebas.html) ---------- */
  var pruebas = [];
  BR.prueba = function (nombre, fn) {
    pruebas.push({ nombre: nombre, fn: fn });
  };
  BR.igual = function (real, esperado, detalle) {
    var a = real instanceof Date ? BR.fechas.clave(real) : JSON.stringify(real);
    var b = esperado instanceof Date ? BR.fechas.clave(esperado) : JSON.stringify(esperado);
    if (a !== b) throw new Error((detalle ? detalle + ': ' : '') + 'esperado ' + b + ', obtenido ' + a);
  };
  BR.ejecutarPruebas = function (cont) {
    var res = pruebas.map(function (p) {
      try {
        p.fn();
        return { nombre: p.nombre, ok: true, error: '' };
      } catch (e) {
        return { nombre: p.nombre, ok: false, error: e.message };
      }
    });
    var fallos = res.filter(function (r) {
      return !r.ok;
    }).length;
    if (cont) {
      BR.vaciar(cont).appendChild(
        BR.el('div', {
          class: 'br-aviso ' + (fallos ? 'br-aviso--alerta' : 'br-aviso--ok'),
          text:
            (fallos ? '✗ ' + fallos + ' de ' : '✓ ') +
            res.length +
            ' pruebas ' +
            (fallos ? 'fallan' : 'correctas'),
        }),
      );
      var caja = BR.el('div', { class: 'br-pruebas' });
      cont.appendChild(caja);
      BR.tabla(
        caja,
        [
          {
            clave: 'ok',
            titulo: 'Estado',
            render: function (r) {
              return BR.el('span', { class: r.ok ? 'ok' : 'ko', text: r.ok ? '✓ OK' : '✗ FALLA' });
            },
          },
          { clave: 'nombre', titulo: 'Caso' },
          { clave: 'error', titulo: 'Detalle' },
        ],
        res,
      );
    }
    document.title = (fallos ? 'FALLAN ' + fallos : 'OK') + ' · Pruebas';
    return { total: res.length, fallos: fallos, resultados: res };
  };
})();
