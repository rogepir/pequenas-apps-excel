/* =====================================================================
   COMÚN · SHA-256, formato de números en catalán y lectura de Excel (sobre SheetJS)
   Lógica pura (sin DOM).
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- SHA-256 (para guardar los correos de comensales solo como huella) ---------- */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }
  function sha256(bytes) {
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length,
      n = ((l + 9 + 63) >> 6) << 6,
      m = new Uint8Array(n),
      i,
      j,
      w = new Array(64);
    m.set(bytes);
    m[l] = 0x80;
    var bits = l * 8;
    m[n - 4] = (bits >>> 24) & 255;
    m[n - 3] = (bits >>> 16) & 255;
    m[n - 2] = (bits >>> 8) & 255;
    m[n - 1] = bits & 255;
    m[n - 8] = Math.floor(bits / 4294967296) & 255; // bits altos (textos muy largos)
    for (i = 0; i < n; i += 64) {
      for (j = 0; j < 16; j++)
        w[j] = (m[i + 4 * j] << 24) | (m[i + 4 * j + 1] << 16) | (m[i + 4 * j + 2] << 8) | m[i + 4 * j + 3];
      for (j = 16; j < 64; j++) {
        var s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3),
          s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      var a = h[0],
        b = h[1],
        c = h[2],
        d = h[3],
        e = h[4],
        f = h[5],
        g = h[6],
        hh = h[7];
      for (j = 0; j < 64; j++) {
        var t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[j] + w[j]) | 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g;
        g = f;
        f = e;
        e = (d + t1) | 0;
        d = c;
        c = b;
        b = a;
        a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0;
      h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0;
      h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0;
      h[5] = (h[5] + f) | 0;
      h[6] = (h[6] + g) | 0;
      h[7] = (h[7] + hh) | 0;
    }
    return h
      .map(function (x) {
        return ('00000000' + (x >>> 0).toString(16)).slice(-8);
      })
      .join('');
  }

  var C = {};
  C.sha256Hex = function (texto) {
    return sha256(new TextEncoder().encode(String(texto)));
  };

  /* ---------- Formato catalán: 1234.5 -> '1.234,50' ---------- */
  // Redondeo «al par»: la mitad exacta va al par
  C.fijo = function (x, d) {
    x = Number(x);
    if (!isFinite(x)) return String(x);
    var neg = x < 0,
      a = Math.abs(x),
      s = a >= 1e21 ? BigInt(a).toString() + '.' + new Array(101).join('0') : a.toFixed(100),
      p = s.split('.'),
      digitos = p[0] + p[1].slice(0, d),
      resto = p[1].slice(d),
      primero = resto.charAt(0);
    var sube = primero > '5' || (primero === '5' && /[1-9]/.test(resto.slice(1)));
    if (primero === '5' && !sube) sube = Number(digitos.charAt(digitos.length - 1)) % 2 === 1;
    var t = (BigInt(digitos) + (sube ? 1n : 0n)).toString();
    if (t.length <= d) t = new Array(d - t.length + 2).join('0') + t;
    var out = d ? t.slice(0, t.length - d) + '.' + t.slice(t.length - d) : t;
    return (neg && /[1-9]/.test(out) ? '-' : '') + out;
  };
  C.num = function (valor, decimales) {
    var f = C.fijo(valor || 0, decimales === undefined ? 2 : decimales),
      neg = f.charAt(0) === '-';
    if (neg) f = f.slice(1);
    var p = f.split('.');
    return (neg ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p.length > 1 ? ',' + p[1] : '');
  };
  C.eur = function (valor) {
    return C.num(valor, 2) + ' €';
  };
  C.NOMS_MESOS = [
    'Gener',
    'Febrer',
    'Març',
    'Abril',
    'Maig',
    'Juny',
    'Juliol',
    'Agost',
    'Setembre',
    'Octubre',
    'Novembre',
    'Desembre',
  ];

  /* Fechas y horas en hora local, con ceros delante. Una sola versión para las pantallas, los nombres de archivo y la ficha del historial. */
  C.cero2 = function (n) {
    return (n < 10 ? '0' : '') + n;
  };
  C.fechaEs = function (d) {
    return C.cero2(d.getDate()) + '/' + C.cero2(d.getMonth() + 1) + '/' + d.getFullYear();
  }; // 05/12/2026
  C.isoDia = function (d) {
    return d.getFullYear() + '-' + C.cero2(d.getMonth() + 1) + '-' + C.cero2(d.getDate());
  }; // 2026-12-05
  C.horaMin = function (d) {
    return C.cero2(d.getHours()) + ':' + C.cero2(d.getMinutes());
  }; // 09:05
  C.isoDiaHora = function (d) {
    return C.isoDia(d) + 'T' + C.horaMin(d) + ':' + C.cero2(d.getSeconds());
  }; // 2026-12-05T09:05:03

  /* ---------- Lectura de Excel (lo que hacía SheetJS en la versión HTML) ---------- */
  var XIO = {};
  // Columnas de una hoja: 1 -> A, 27 -> AA; y al revés (solo las letras: 'AA' -> 27). Las usan el escritor de .xlsx, el parche y el diseño de los informes.
  XIO.colLetra = function (c) {
    var s = '';
    while (c > 0) {
      var m = (c - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      c = Math.floor((c - 1) / 26);
    }
    return s;
  };
  XIO.colNum = function (letras) {
    var n = 0;
    for (var i = 0; i < letras.length; i++) n = n * 26 + letras.charCodeAt(i) - 64;
    return n;
  };
  XIO.ExcelError = function (mensaje) {
    var e = new Error(mensaje);
    e.name = 'ExcelError';
    return e;
  };

  var PREFIJO_NUMERO = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/;
  XIO.jsParseFloat = function (valor) {
    // como parseFloat() de JavaScript: acepta cola ("12,50 €" -> 12,5); null si no hay número
    var m = PREFIJO_NUMERO.exec(String(valor).trim());
    return m ? Number(m[0]) : null;
  };
  XIO.isNumber = function (v) {
    return typeof v === 'number';
  };
  XIO.text = function (v) {
    // celda -> texto seguro (como String(v || ''))
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v);
  };

  var SERIE_MAX = 2958466; // 31/12/9999: un número de serie mayor no es una fecha que se pueda escribir
  function hhmmss(f) {
    var seg = Math.round(f * 86400),
      z = C.cero2;
    return z(Math.floor(seg / 3600) % 24) + ':' + z(Math.floor(seg / 60) % 60) + ':' + z(seg % 60);
  }
  // Hojas de un libro de SheetJS (XLSX pasado por parámetro) -> filas crudas con las celdas vacías finales recortadas
  // Devuelve las filas y, en .lectura, cuántas celdas ha habido que tocar (errores de Excel, texto retallat o netejat): la pantalla lo avisa (LIM.avisosLectura).
  // Una hoja con más filas o columnas que los topes de LIM se rechaza ANTES de recorrerla (una sola celda lejos haría un bucle de miles de millones).
  XIO.filasDeHoja = function (XLSX, ws) {
    var out = [],
      lec = LIM.nuevaLectura();
    out.lectura = lec;
    if (!ws || !ws['!ref']) return out;
    var r = XLSX.utils.decode_range(ws['!ref']);
    if (r.e.r + 1 > LIM.MAX_FILAS || r.e.c + 1 > LIM.MAX_COLUMNAS) {
      throw LIM.errorUsuario(
        'La fulla és massa gran: arriba a ' +
          (r.e.r + 1) +
          ' files i ' +
          (r.e.c + 1) +
          ' columnes, i el Motor llegeix com a màxim ' +
          LIM.MAX_FILAS +
          ' files i ' +
          LIM.MAX_COLUMNAS +
          " columnes. Un Excel d'aquest Motor és molt més petit: comprova que és el fitxer correcte.",
      );
    }
    for (var i = 0; i <= r.e.r; i++) {
      var fila = [];
      for (var j = 0; j <= r.e.c; j++) {
        var c = ws[XLSX.utils.encode_cell({ r: i, c: j })],
          v = null;
        if (c) {
          if (c.t === 'e') {
            v = c.w || '#ERROR';
            lec.errores++;
          } else v = c.v === undefined ? null : c.v;
        }
        // Como openpyxl: una celda con formato de fecha u hora se lee como fecha/hora (texto AAAA-MM-DD o HH:MM:SS), no como número de serie
        if (
          c &&
          c.t === 'n' &&
          typeof c.v === 'number' &&
          c.z &&
          XLSX.SSF &&
          XLSX.SSF.is_date(c.z) &&
          c.v >= 0 &&
          c.v < SERIE_MAX
        ) {
          v =
            c.v < 1 ? hhmmss(c.v) : new Date(Math.round((c.v - 25569) * 86400000)).toISOString().slice(0, 10);
        }
        if (typeof v === 'string') {
          var t = LIM.celda(v);
          if (t.limpiado) lec.limpiadas++;
          if (t.recortado) lec.recortadas++;
          v = t.texto;
        }
        fila.push(v);
      }
      while (fila.length && fila[fila.length - 1] === null) fila.pop();
      out.push(fila);
    }
    return out;
  };

  // Filas como diccionarios con la primera fila de cabecera; las celdas vacías no generan clave
  XIO.registros = function (filas) {
    if (!filas.length) return [];
    var cab = [],
      vistos = {};
    filas[0].forEach(function (c, i) {
      var nom = XIO.text(c).trim() || '__EMPTY_' + i;
      if (Object.prototype.hasOwnProperty.call(vistos, nom)) {
        vistos[nom]++;
        nom = nom + '_' + vistos[nom];
      } else vistos[nom] = 0;
      cab.push(nom);
    });
    var out = [];
    filas.slice(1).forEach(function (f) {
      var rec = Object.create(null),
        n = 0;
      f.forEach(function (v, i) {
        if (i < cab.length && v !== null && v !== '') {
          rec[cab[i]] = v;
          n++;
        }
      });
      if (n) out.push(rec);
    });
    return out;
  };

  XIO.abrir = function (XLSX, buffer, nombre) {
    if (/\.xls$/i.test(nombre || '')) {
      throw XIO.ExcelError(
        "El format .xls (Excel 97-2003) no és compatible.\n\nObre el fitxer amb l'Excel i desa'l com a .xlsx abans de tornar-ho a provar.",
      );
    }
    LIM.comprovaXlsx(buffer); // un .xlsx/.xlsm es un ZIP («PK»): vacío, .xls antiguo, otro formato, ZIP roto o ZIP trampa (gigas al descomprimir) se rechazan aquí, con su motivo
    try {
      return XLSX.read(buffer, { type: 'array', cellNF: true });
    } catch (e) {
      throw XIO.ExcelError(
        "No s'ha pogut obrir el fitxer.\n\nComprova que és un Excel vàlid (.xlsx).\n\nDetall: " + e.message,
      );
    }
  };

  var ISO = /\d{4}[-/]\d{2}[-/]\d{2}/;
  // Solo fechas que existen en el calendario y de un año creíble (LIM): «2026-02-31» o «3000-01-01» no son fechas -> null (la venta queda «sense data» y se avisa)
  XIO.celdaAIsoFecha = function (v) {
    // fecha AAAA-MM-DD de una celda: texto con la fecha dentro, o número de serie de Excel
    var iso = null;
    if (v instanceof Date) iso = isNaN(v) ? null : v.toISOString().slice(0, 10);
    else if (typeof v === 'string') {
      var m = ISO.exec(v);
      iso = m ? m[0].replace(/\//g, '-') : null;
    } else if (typeof v === 'number' && v > 43000 && v < 55000)
      iso = new Date(Date.UTC(1899, 11, 30) + v * 86400000).toISOString().slice(0, 10);
    return iso && LIM.fechaIsoReal(iso) ? iso : null;
  };
  XIO.fechaDescartada = function (v) {
    // ¿parecía una fecha pero no lo es? (para avisar). Mismas reglas que celdaAIsoFecha, sin validar.
    return (
      ((typeof v === 'string' && ISO.test(v)) || (typeof v === 'number' && v > 43000 && v < 55000)) &&
      !XIO.celdaAIsoFecha(v)
    );
  };

  window.COMUN = C;
  window.XIO = XIO;
})();
