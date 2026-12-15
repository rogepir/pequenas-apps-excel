/* =====================================================================
   REGLAS · Números final de mes: auditoría de ventas del programa de ventas (R-01 … R-08)
   Lógica pura. El Excel del programa de ventas no tiene columnas estables: los datos se
   localizan por su contenido (el código de centro, una @, el rango de los importes).
   ===================================================================== */
(function () {
  'use strict';

  var VEN = {},
    C = window.COMUN,
    X = window.XIO;
  VEN.CODI_CENTRE = 'DEMO01';

  /* ---------- Correos de comensales: solo se guarda la huella SHA-256 (R-03) ---------- */
  var COR = {};
  COR.huella = function (email) {
    return C.sha256Hex(String(email).toLowerCase().trim());
  };
  // true = Residència, false = Col·legi. Devuelve [esResidencia, esConocido]. Aquí se consulta el mapa por huella; un correo que no sale cuenta como Col·legi pero se avisa.
  COR.clasificaHuella = function (h, mapa) {
    return Object.prototype.hasOwnProperty.call(mapa, h) ? [!!mapa[h], true] : [false, false];
  };
  // Los dominios corporativos se reconocen solos; el resto se busca en el mapa por la huella de su correo.
  COR.clasifica = function (email, mapa) {
    var e = String(email).toLowerCase().trim();
    if (e.indexOf('resi.demo') > -1) return [true, true];
    if (e.indexOf('cole.demo') > -1) return [false, true];
    return COR.clasificaHuella(COR.huella(e), mapa);
  };
  window.COR = COR;

  function nuevoDia(date) {
    return {
      date: date,
      total_revenue: 0,
      colegio_revenue: 0,
      residencia_revenue: 0,
      total_comensales: 0,
      colegio_comensales: 0,
      residencia_comensales: 0,
      platos_enteros: 0,
      col_enteros: 0,
      res_enteros: 0,
      platos_medios: 0,
      col_medios: 0,
      res_medios: 0,
      platos_bocadillos: 0,
      col_bocadillos: 0,
      res_bocadillos: 0,
    };
  }

  // R-01 · Importes candidatos de una fila: se descartan los grandes (códigos, series de fechas), los ceros y el texto largo.
  // S-06 · M.4: un importe por debajo de medio céntimo (0,0000001) cuenta como cero, no como una venta: solo pasa con datos corruptos.
  // out.diminutos = cuántos se han descartado así; out.espacios = cuántos importes en texto tenían un espacio dentro («-4 ,20»: se leen solo hasta el espacio, como siempre).
  var MIN_IMPORTE = 0.005;
  function numericosDeFila(fila) {
    var out = [];
    out.diminutos = 0;
    out.espacios = 0;
    fila.forEach(function (c) {
      var v = null,
        conEspacio = false;
      if (X.isNumber(c)) v = c;
      else if (typeof c === 'string') {
        var p = X.jsParseFloat(c.replace(/,/g, '.'));
        if (p !== null && c.trim().length < 8) {
          v = p;
          conEspacio = LIM.espacioEnNumero(c);
        }
      }
      if (v === null || !(Math.abs(v) < 500) || v === 0) return;
      if (Math.abs(v) < MIN_IMPORTE) {
        out.diminutos++;
        return;
      }
      if (conEspacio) out.espacios++;
      out.push(v);
    });
    return out;
  }

  function hojaDatos(libro) {
    for (var i = 0; i < libro.SheetNames.length; i++)
      if (libro.SheetNames[i].toLowerCase().indexOf('datos') > -1) return libro.Sheets[libro.SheetNames[i]];
    throw X.ExcelError(
      "No s'ha trobat la pestanya 'Datos' a l'Excel.\n\nPestanyes trobades: [" +
        (libro.SheetNames.join(', ') || '(cap pestanya detectada)') +
        "]\n\nAssegura't de pujar el fitxer original del programa de vendes.",
    );
  }

  /* Procesa filas ya leídas (arrays). mapa = {huella: bool}. Devuelve el informe de ventas. */
  VEN.analizarFilas = function (rows, mapa) {
    var inici = -1,
      i;
    for (i = 0; i < rows.length; i++) {
      if (rows[i].length > 10 && X.text(rows[i][0]).indexOf(VEN.CODI_CENTRE) > -1) {
        inici = i;
        break;
      }
    }
    if (inici === -1)
      throw X.ExcelError(
        "No s'han trobat registres de vendes (" +
          VEN.CODI_CENTRE +
          ').\n\nEl fitxer pot ser incorrecte o tenir un format diferent del previst.',
      );

    var registres = [],
      lect = LIM.nuevaLectura(),
      sinImporte = 0; // X-02 · sinImporte solo CUENTA: no entra en ninguna suma
    // R-05 · Si la fila de cabecera (justo encima de la primera venta) trae «Fecha Entrega», esa es la fecha de la venta; si no, la mayor fecha de la fila
    var cab = inici > 0 ? rows[inici - 1] : [],
      iEntrega = cab.findIndex(function (c) {
        return X.text(c).trim().toLowerCase() === 'fecha entrega';
      });
    for (i = inici; i < rows.length; i++) {
      var row = rows[i];
      if (!row.length || row.length < 15) continue;
      var producte = X.text(row[row.length - 1]).toLowerCase();
      if (
        !['menú', 'menu', 'bocadillo', 'entrep'].some(function (k) {
          return producte.indexOf(k) > -1;
        })
      )
        continue;

      var email = 'sense_registre@colegi.demo.example',
        iEmail = -1;
      for (var j = 0; j < row.length; j++)
        if (typeof row[j] === 'string' && row[j].indexOf('@') > -1) {
          iEmail = j;
          break;
        }
      if (iEmail !== -1) email = String(row[iEmail]).trim();
      else if (row.length > 5 && typeof row[5] === 'string' && row[5] && row[5].indexOf('Venta') === -1)
        email = row[5].trim().replace(/\s+/g, '_') + '@colegi.demo.example';

      var esDevolucion = row.some(function (c) {
        return typeof c === 'string' && (c.indexOf('Devolución') > -1 || c.indexOf('Devolucion') > -1);
      });
      var esVenta = row.some(function (c) {
        return typeof c === 'string' && c.indexOf('Venta') > -1;
      });
      var estadoValido = row.some(function (c) {
        return typeof c === 'string' && c.indexOf('Aceptado') > -1;
      });
      var nums = numericosDeFila(row);
      if (estadoValido && nums.diminutos) lect.cantidades++;
      // X-02 · Una venta aceptada sin NINGÚN número (importe y cantidad escritos como texto) se descarta: aquí solo se cuenta, para avisar. No cambia ninguna suma.
      if (
        estadoValido &&
        !nums.length &&
        !nums.diminutos &&
        !/^(SUB)?TOTAL(\s|$)/i.test(X.text(row[0]).trim())
      )
        sinImporte++;
      if (!nums.length || !estadoValido) continue;

      var qty = 1,
        enters = nums.filter(function (n) {
          return Number.isInteger(n) && n > 0 && n < 100;
        });
      if (enters.length) qty = enters[0];
      // En una devolución el precio y el total van en positivo (y pueden ser enteros, p. ej. 5 €): la cantidad es el entero NEGATIVO de la fila
      if (esDevolucion) {
        var cantNeg = nums.filter(function (n) {
          return Number.isInteger(n) && n < 0 && n > -100;
        });
        if (cantNeg.length) qty = -cantNeg[0];
      }

      var totalVenta = 0,
        unidades = 0;
      if (esVenta) {
        // en el programa de ventas las ventas se anotan en negativo; se toma la última
        var neg = nums.filter(function (n) {
          return n < 0;
        });
        if (neg.length) {
          totalVenta = neg[neg.length - 1];
          unidades = qty;
        }
      } else if (esDevolucion) {
        totalVenta = nums[nums.length - 1];
        unidades = -qty;
      }
      if (totalVenta === 0 || unidades === 0) continue;
      if (/^(SUB)?TOTAL(\s|$)/i.test(X.text(row[0]).trim())) {
        lect.totales++;
        continue;
      } // M.4 · una fila de TOTAL / SUBTOTAL no es una venta, aunque lleve «menú» y «Aceptado»

      lect.espacios += nums.espacios; // importes con un espacio dentro de una venta que sí se cuenta
      var fechas = row.map(X.celdaAIsoFecha).filter(Boolean).sort();
      var entrega = iEntrega >= 0 ? X.celdaAIsoFecha(row[iEntrega]) : null,
        entregaMala = iEntrega >= 0 && X.fechaDescartada(row[iEntrega]);
      if (row.some(X.fechaDescartada)) lect.fechas++;
      // La venta se asigna por fecha de entrega: si esa fecha existe pero es imposible, la venta queda «sense data» (no se cuela con otra fecha de la fila)
      registres.push({
        date: entrega || (!entregaMala && fechas.length ? fechas[fechas.length - 1] : 'Sense Data'),
        email: email.toLowerCase(),
        product: producte,
        price: -totalVenta,
        unidades: unidades,
      });
    }
    if (!registres.length)
      throw X.ExcelError(
        "S'han trobat files de vendes però cap no s'ha pogut interpretar.\n\nComprova que el fitxer inclou les columnes d'estat (Acceptat), l'import i el producte.",
      );

    var inf = {
      total_revenue: 0,
      menus_enteros: 0,
      ingresos_menus: 0,
      medios_menus: 0,
      ingresos_medios: 0,
      bocadillos: 0,
      ingresos_bocadillos: 0,
      in_menu_res: 0,
      un_menu_res: 0,
      in_menu_col: 0,
      un_menu_col: 0,
      in_med_res: 0,
      un_med_res: 0,
      in_med_col: 0,
      un_med_col: 0,
      pax_residencia: 0,
      pax_colegio: 0,
    };
    var emailsRes = {},
      emailsCol = {},
      desconocidos = {},
      dies = {},
      contrato = {},
      sinFecha = [0, 0, 0, 0];

    registres.forEach(function (r) {
      var preu = r.price,
        un = r.unidades,
        p = r.product,
        tipus;
      inf.total_revenue += preu;
      if (p.indexOf('completo') > -1) {
        tipus = 'entero';
        inf.menus_enteros += un;
        inf.ingresos_menus += preu;
      } // R-02
      else if (p.indexOf('medio') > -1) {
        tipus = 'medio';
        inf.medios_menus += un;
        inf.ingresos_medios += preu;
      } else if (p.indexOf('bocadillo') > -1 || p.indexOf('entrep') > -1) {
        tipus = 'bocadillo';
        inf.bocadillos += un;
        inf.ingresos_bocadillos += preu;
      } else tipus = 'otro';

      var cl = COR.clasifica(r.email, mapa),
        esRes = cl[0];
      if (tipus === 'entero' || tipus === 'medio') {
        // R-70 · sencers y mitjos de Cole y Resi, por fila del full Calcul
        var idx = (esRes ? 2 : 0) + (tipus === 'entero' ? 0 : 1),
          per = r.date === 'Sense Data' ? null : CON.periodoDe(r.date);
        if (!per) sinFecha[idx] += un;
        else {
          var kc = per.any + '|' + per.clau,
            o = contrato[kc] || (contrato[kc] = { any: per.any, clau: per.clau, valors: [0, 0, 0, 0] });
          o.valors[idx] += un;
        }
      }
      if (!cl[1]) desconocidos[r.email] = true; // R-03

      if (tipus === 'entero') {
        if (esRes) {
          inf.in_menu_res += preu;
          inf.un_menu_res += un;
        } else {
          inf.in_menu_col += preu;
          inf.un_menu_col += un;
        }
      } else if (tipus === 'medio') {
        if (esRes) {
          inf.in_med_res += preu;
          inf.un_med_res += un;
        } else {
          inf.in_med_col += preu;
          inf.un_med_col += un;
        }
      }

      if (preu > 0) {
        // R-04 · los contadores de pax ignoran las devoluciones (importe negativo)
        if (esRes) {
          inf.pax_residencia += un;
          emailsRes[r.email] = true;
        } else {
          inf.pax_colegio += un;
          emailsCol[r.email] = true;
        }
      }
      if (r.date === 'Sense Data') return; // R-05
      var d = dies[r.date] || (dies[r.date] = nuevoDia(r.date));
      d.total_revenue += preu;
      d.total_comensales += un;
      if (tipus === 'entero') {
        d.platos_enteros += un;
        if (esRes) d.res_enteros += un;
        else d.col_enteros += un;
      } else if (tipus === 'medio') {
        d.platos_medios += un;
        if (esRes) d.res_medios += un;
        else d.col_medios += un;
      } else if (tipus === 'bocadillo') {
        d.platos_bocadillos += un;
        if (esRes) d.res_bocadillos += un;
        else d.col_bocadillos += un;
      }
      if (esRes) {
        d.residencia_revenue += preu;
        d.residencia_comensales += un;
      } else {
        d.colegio_revenue += preu;
        d.colegio_comensales += un;
      }
    });

    inf.daily_breakdown = Object.keys(dies)
      .sort()
      .map(function (k) {
        return dies[k];
      });
    inf.colegio_emails = Object.keys(emailsCol).sort();
    inf.residencia_emails = Object.keys(emailsRes).sort();
    inf.correus_desconeguts = Object.keys(desconocidos).sort();
    inf.mes_predominant = VEN.mesPredominante(inf.daily_breakdown);
    inf.contracte = Object.keys(contrato)
      .map(function (k) {
        return contrato[k];
      })
      .sort(function (a, b) {
        return a.any - b.any || CON.CLAUS.indexOf(a.clau) - CON.CLAUS.indexOf(b.clau);
      });
    inf.contracte_sin_fecha = sinFecha; // [sencers Cole, mitjos Cole, sencers Resi, mitjos Resi] de ventas sin fecha: no se pueden asignar a ningún mes
    // X-02 · filas aceptadas descartadas por no traer ningún número (la pantalla lo avisa). No enumerable a propósito: es un contador de aviso, no una cifra del informe, y así no entra en los recuentos de cifras.
    Object.defineProperty(inf, 'filas_sin_importe', { value: sinImporte, enumerable: false });
    inf.lectura = LIM.sumaLectura(rows.lectura, lect); // lo que se ha tenido que tocar al leer (la pantalla lo avisa)
    return inf;
  };

  // R-06 · (año, mes) con más movimiento, para agrupar las comparativas y rellenar el full anual
  VEN.mesPredominante = function (dias) {
    var cuenta = new Map(),
      mejor = null,
      max = -Infinity;
    dias.forEach(function (d) {
      var a = parseInt(d.date.slice(0, 4), 10),
        m = parseInt(d.date.slice(5, 7), 10);
      if (isNaN(a) || isNaN(m)) return;
      var k = a + '-' + m;
      cuenta.set(k, [a, m, (cuenta.has(k) ? cuenta.get(k)[2] : 0) + d.total_comensales]);
    });
    cuenta.forEach(function (v) {
      if (v[2] > max) {
        max = v[2];
        mejor = [v[0], v[1]];
      }
    });
    return mejor;
  };

  VEN.analizar = function (XLSX, buffer, nombre, mapa) {
    var libro = X.abrir(XLSX, buffer, nombre);
    return VEN.analizarFilas(X.filasDeHoja(XLSX, hojaDatos(libro)), mapa);
  };

  window.VEN = VEN;
})();
