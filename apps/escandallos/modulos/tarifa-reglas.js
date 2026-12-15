/* =====================================================================
   REGLAS · Tarifa de compras: importación y búsquedas (R-12 … R-15)
   Lógica pura. Aquí la "base de datos" son arrays en memoria.
   Hoja 'BBDD' del Excel de tarifas, columnas por POSICIÓN:
   0 COD_PROVEEDOR · 1 PROVEEDOR · 2 COD_ARTICULO · 3 ARTICULO · 4 COD_ART_PROV · 5 ARTICULO_PROV ·
   6 FECHA_DESDE · 7 FECHA_HASTA · 8 PRECIO · 9 UM
   ===================================================================== */
(function () {
  'use strict';

  var TARIFA = {};
  TARIFA.HOJA = 'BBDD';
  TARIFA.CABECERAS = [
    'COD_PROVEEDOR',
    'PROVEEDOR',
    'COD_ARTICULO',
    'ARTICULO',
    'COD_ART_PROV',
    'ARTICULO_PROV',
    'FECHA_DESDE',
    'FECHA_HASTA',
    'PRECIO',
    'UM',
  ];

  // Mayúsculas y sin acentos, para búsquedas tolerantes (como etl.normalizar; ver el aviso en tiquet-reglas.js sobre por qué hay tres)
  TARIFA.normalizar = function (texto) {
    if (!texto) return '';
    return String(texto).normalize('NFKD').replace(/\p{M}/gu, '').toUpperCase();
  };
  function marca(v) {
    return v !== null && typeof v === 'object' && !(v instanceof Date);
  } // celda con error de fórmula o sin valor guardado (ver filasDeLibro)
  function limpiar(v) {
    return v === null || v === undefined || marca(v) ? '' : LIM.limpia(v);
  }

  // Fecha de Excel (número de serie) -> Date (UTC) o null. Solo se entienden fechas de Excel.
  function aFecha(v) {
    if (v instanceof Date) return isNaN(v) ? null : v;
    return typeof v === 'number' && v > 20000 && v < 80000
      ? new Date(Math.round((v - 25569) * 86400000))
      : null;
  }
  function iso(d) {
    return d.toISOString().slice(0, 10);
  }

  // R-13 · Precio de una celda -> {valor, caso}. Solo vale un número decimal (como float() de Python: «0x10» no es 16) y creíble (0 … MAX_PRECIO).
  // caso: 'ok' · 'vacio' · 'ilegible' (texto, infinito…) · 'error' (#N/A…) · 'sinvalor' (fórmula sin valor guardado) · 'negativo' · 'alto'. Todo menos 'ok' y 'vacio' vale 0 y se cuenta.
  var DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
  TARIFA.leerPrecio = function (bruto) {
    if (marca(bruto)) return { valor: 0, caso: bruto.error ? 'error' : 'sinvalor' };
    if (bruto === null || bruto === undefined || bruto === '') return { valor: 0, caso: 'vacio' };
    var n;
    if (typeof bruto === 'number') n = bruto;
    else {
      var t = LIM.limpia(bruto);
      if (t === '') return { valor: 0, caso: 'vacio' };
      n = typeof bruto === 'string' && DECIMAL.test(t) ? Number(t) : NaN;
    }
    if (!isFinite(n)) return { valor: 0, caso: 'ilegible' };
    if (n < 0) return { valor: 0, caso: 'negativo' };
    if (n > LIM.MAX_PRECIO) return { valor: 0, caso: 'alto' };
    if (n > 0 && n < LIM.MIN_PRECIO) return { valor: 0, caso: 'ilegible' };
    return { valor: n === 0 ? 0 : n, caso: 'ok' };
  };

  // Fila de total o resumen colada en la hoja (el código de proveedor o de artículo es «TOTAL», «SUBTOTAL», «SUMA», «RESUMEN»). Un producto cuyo NOMBRE empieza por «Total» sí entra.
  var FILA_TOTAL = /^(sub\s*)?totals?$|^suma$|^resum(en)?$/i;

  /* R-12 · Se queda UNA tarifa por (proveedor, artículo): la de FECHA_DESDE más reciente (a igual fecha, la última fila).
     Filas sin proveedor o artículo, o con proveedor "(blank)", se descartan y se cuentan. Las filas de total no entran (D-04),
     el precio ilegible, negativo o increíble vale 0 y se cuenta, los nombres se limpian y se recortan, y hay topes.
     filas = array de filas (la 0 es la cabecera). Devuelve {proveedores, productos, resumen}. */
  TARIFA.desdeFilas = function (filas) {
    var vigentes = new Map(),
      leidas = 0,
      descartadas = 0,
      totales = 0,
      recortados = 0,
      casos = {};
    function texto(v, n) {
      var r = LIM.texto(marca(v) ? '' : v, n);
      if (r.recortado) recortados++;
      return r.texto;
    }
    for (var i = 1; i < filas.length; i++) {
      var f = filas[i];
      if (
        !f ||
        f.every(function (c) {
          return c === null || c === undefined || c === '';
        })
      )
        continue;
      var codProv = limpiar(f[0]),
        proveedor = limpiar(f[1]),
        codArt = limpiar(f[2]);
      if (!codProv || !codArt || proveedor === '(blank)') {
        descartadas++;
        continue;
      }
      if (FILA_TOTAL.test(codProv) || FILA_TOTAL.test(codArt)) {
        totales++;
        continue;
      }
      if (codProv.length > LIM.MAX_COD || codArt.length > LIM.MAX_COD) {
        descartadas++;
        continue;
      }
      var pr = TARIFA.leerPrecio(f[8]);
      if (pr.caso !== 'ok' && pr.caso !== 'vacio') casos[pr.caso] = (casos[pr.caso] || 0) + 1;
      var d = aFecha(f[6]),
        fechaTxt = limpiar(f[6]);
      var reg = {
        cod_proveedor: codProv,
        proveedor: texto(proveedor, LIM.MAX_NOMBRE),
        cod_articulo: codArt,
        articulo: texto(f[3], LIM.MAX_NOMBRE),
        precio: pr.valor,
        um: texto(f[9], LIM.MAX_UM),
        fecha_desde: d ? iso(d) : /^\d{4}-\d{2}-\d{2}$/.test(fechaTxt) ? fechaTxt : '',
        _orden: d ? d.getTime() : -Infinity,
      };
      leidas++;
      var clave = codProv + '\u0000' + codArt,
        actual = vigentes.get(clave);
      if (!actual || reg._orden >= actual._orden) vigentes.set(clave, reg);
    }
    var provs = new Map(),
      productos = [];
    vigentes.forEach(function (r) {
      productos.push({
        cod_proveedor: r.cod_proveedor,
        proveedor: r.proveedor,
        cod_articulo: r.cod_articulo,
        articulo: r.articulo,
        precio: r.precio,
        um: r.um,
        fecha_desde: r.fecha_desde,
      });
      var p = provs.get(r.cod_proveedor);
      if (!p)
        provs.set(r.cod_proveedor, {
          cod_proveedor: r.cod_proveedor,
          proveedor: r.proveedor,
          n_productos: 1,
        });
      else p.n_productos++;
    });
    if (productos.length > LIM.MAX_PRODUCTOS)
      throw LIM.errorUsuario(
        'La tarifa té més de ' +
          LIM.MAX_PRODUCTOS.toLocaleString('es-ES') +
          ' productes: no és el llistat de tarifes de compra.',
      );
    if (provs.size > LIM.MAX_PROVEEDORES)
      throw LIM.errorUsuario(
        'La tarifa té més de ' +
          LIM.MAX_PROVEEDORES.toLocaleString('es-ES') +
          ' proveïdors: no és el llistat de tarifes de compra.',
      );
    var proveedores = Array.from(provs.values());
    return {
      proveedores: proveedores,
      productos: productos,
      resumen: {
        filas_leidas: leidas,
        descartadas: descartadas,
        totales: totales,
        recortados: recortados,
        productos: productos.length,
        proveedores: proveedores.length,
        precio_cero: productos.filter(function (p) {
          return !(p.precio > 0);
        }).length,
        casos_precio: casos,
        ultima_tarifa:
          productos
            .map(function (p) {
              return p.fecha_desde;
            })
            .filter(function (d) {
              return /^\d{4}-\d{2}-\d{2}$/.test(d);
            })
            .sort()
            .pop() || '',
      },
    };
  };

  // Valor de una celda de SheetJS: error de fórmula y fórmula sin valor guardado NO son números ni textos (SheetJS da el error como un número: 42 para #N/A)
  function valorCelda(c) {
    if (c.t === 'e') return { error: true };
    if (c.v === undefined || c.v === null) return c.f !== undefined ? { sinValor: true } : null;
    return c.v;
  }

  /* R-22 · Lee la hoja BBDD de un libro de SheetJS (XLSX pasado por parámetro) -> {filas, avisos, recortada, tope}.
     Solo se miran las celdas que EXISTEN, hasta MAX_FILAS_TARIFA filas y 30 columnas: una hoja con el rango declarado «A1:XFD1048576» no puede colgar el navegador.
     Columnas: si las 10 cabeceras están, cada una una sola vez, se leen por NOMBRE (da igual el orden); si no, por POSICIÓN.
     La columna PRECIO es la que da los números: si en la posición 9 no hay una cabecera PRECIO, no se carga (mejor un mensaje que precios de otra columna). */
  var COLS_LEIDAS = 30;
  TARIFA.filasDeLibro = function (XLSX, libro) {
    if (libro.SheetNames.indexOf(TARIFA.HOJA) === -1) {
      throw LIM.errorUsuario(
        "El fitxer no té el full '" +
          TARIFA.HOJA +
          "'. Fulls disponibles: " +
          libro.SheetNames.slice(0, 12).join(', ') +
          (libro.SheetNames.length > 12 ? '…' : '') +
          '.',
      );
    }
    var ws = libro.Sheets[TARIFA.HOJA],
      crudo = [],
      tope = false,
      avisos = [];
    Object.keys(ws || {}).forEach(function (ref) {
      if (ref.charAt(0) === '!') return;
      var a = XLSX.utils.decode_cell(ref);
      if (a.c >= COLS_LEIDAS) return;
      if (a.r > LIM.MAX_FILAS_TARIFA) {
        tope = true;
        return;
      }
      var fila = crudo[a.r] || (crudo[a.r] = new Array(COLS_LEIDAS).fill(null));
      fila[a.c] = valorCelda(ws[ref]);
    });
    if (!crudo.length) throw LIM.errorUsuario("El full '" + TARIFA.HOJA + "' està buit.");
    var cab = (crudo[0] || []).map(function (c) {
      return TARIFA.normalizar(limpiar(c));
    });
    var pos = TARIFA.CABECERAS.map(function (n) {
      var s = [];
      cab.forEach(function (c, i) {
        if (c === n) s.push(i);
      });
      return s;
    });
    var porNombre = pos.every(function (s) {
        return s.length === 1;
      }),
      mapa = porNombre
        ? pos.map(function (s) {
            return s[0];
          })
        : TARIFA.CABECERAS.map(function (n, i) {
            return i;
          });
    if (
      porNombre &&
      mapa.some(function (c, i) {
        return c !== i;
      })
    )
      avisos.push("Les columnes no estan en l'ordre habitual: s'han llegit pel nom de la capçalera.");
    if (!porNombre) {
      if (cab[8] !== 'PRECIO')
        throw LIM.errorUsuario(
          'A la columna 9 hi hauria de dir «PRECIO» i hi diu «' +
            LIM.retalla(cab[8] || '(buida)', 30) +
            "». No es carrega per no agafar preus d'una altra columna. Comprova que és el full BBDD del llistat de tarifes.",
        );
      [0, 1, 2, 3, 9].forEach(function (i) {
        if (cab[i] !== TARIFA.CABECERAS[i])
          avisos.push(
            'Columna ' +
              (i + 1) +
              ": s'esperava «" +
              TARIFA.CABECERAS[i] +
              '» i hi ha «' +
              LIM.retalla(cab[i] || '(buida)', 30) +
              '».',
          );
      });
      if (pos[8].length > 1)
        avisos.push("La capçalera PRECIO apareix més d'una vegada: s'ha llegit la de la columna 9.");
    }
    var filas = crudo.map(function (f) {
      return f
        ? mapa.map(function (i) {
            return f[i];
          })
        : f;
    });
    for (var i = 0; i < filas.length; i++) if (!filas[i]) filas[i] = null; // les files buides de dalt a baix, com un array normal
    return { filas: filas, avisos: avisos, tope: tope };
  };

  /* Del archivo (bytes) a la tarifa: lo comprueba, lo lee y lo convierte. Devuelve {res, lectura, avisos}.
     Todo error es un Error con .usuario = true y un mensaje en catalán que dice qué pasa y qué hacer. */
  TARIFA.importar = function (XLSX, bytes) {
    LIM.comprovaXlsx(bytes);
    var libro;
    try {
      libro = XLSX.read(bytes, { type: 'array', sheets: TARIFA.HOJA, sheetRows: LIM.MAX_FILAS_TARIFA + 2 });
    } catch (e) {
      throw LIM.errorUsuario(
        "No s'ha pogut llegir el fitxer d'Excel: està malmès o no és un llistat de tarifes. Torna a desar-lo des d'Excel i prova-ho de nou.",
      );
    }
    var lectura = TARIFA.filasDeLibro(XLSX, libro);
    if (lectura.tope)
      throw LIM.errorUsuario(
        'El full «' +
          TARIFA.HOJA +
          '» té més de ' +
          LIM.MAX_FILAS_TARIFA.toLocaleString('es-ES') +
          ' files: no és el llistat de tarifes de compra (el normal en té unes desenes de milers o menys).',
      );
    var res = TARIFA.desdeFilas(lectura.filas);
    if (!res.productos.length)
      throw LIM.errorUsuario('El full «' + TARIFA.HOJA + '» no té cap producte vàlid.');
    return { res: res, lectura: lectura, avisos: TARIFA.avisos(res, lectura) };
  };

  // Lo que la persona debe saber de la tarifa que va a cargar, en frases (catalán). Vacío = nada raro.
  TARIFA.avisos = function (res, lectura) {
    var r = res.resumen,
      c = r.casos_precio || {},
      a = ((lectura && lectura.avisos) || []).slice();
    function n(x) {
      return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    if (c.ilegible)
      a.push(
        n(c.ilegible) +
          ' preus no es poden llegir (text, coma decimal, símbol…): valen 0 € i surten «sense preu».',
      );
    if (c.error) a.push(n(c.error) + " preus tenen un error de fórmula d'Excel (#N/A, #REF!…): valen 0 €.");
    if (c.sinvalor)
      a.push(
        n(c.sinvalor) +
          " preus són una fórmula sense valor desat (Excel fet per un programa): valen 0 €. Obre el fitxer a Excel, desa'l i torna'l a carregar.",
      );
    if (c.negativo) a.push(n(c.negativo) + ' preus són negatius: valen 0 €.');
    if (c.alto) a.push(n(c.alto) + " preus passen d'1.000.000 €: valen 0 €.");
    if (r.totales)
      a.push(
        n(r.totales) + " files de total o resum (TOTAL, SUBTOTAL, SUMA…) no s'han llegit com a productes.",
      );
    if (r.descartadas)
      a.push(n(r.descartadas) + " files sense proveïdor o article (o amb codi massa llarg) s'han descartat.");
    if (r.recortados) a.push(n(r.recortados) + " noms eren massa llargs i s'han retallat.");
    return a;
  };

  /* Formato compacto de datos/tarifa.js (window.TARIFA_DATOS) y su lectura */
  TARIFA.aDatos = function (res, origen, fechaIso) {
    var idx = new Map(),
      prov = res.proveedores.map(function (p, i) {
        idx.set(p.cod_proveedor, i);
        return [p.cod_proveedor, p.proveedor];
      });
    return {
      meta: {
        origen: origen,
        fecha_importacion: fechaIso,
        n_productos: res.productos.length,
        n_proveedores: prov.length,
        precio_cero: res.resumen.precio_cero,
        ultima_tarifa: res.resumen.ultima_tarifa,
      },
      prov: prov,
      prod: res.productos.map(function (p) {
        return [idx.get(p.cod_proveedor), p.cod_articulo, p.articulo, p.precio, p.um, p.fecha_desde];
      }),
    };
  };
  TARIFA.textoJs = function (datos) {
    return (
      '/* Tarifa de compras (generada por la app: Configuració > Actualitzar tarifes). Datos fijos. */\nwindow.TARIFA_DATOS = ' +
      JSON.stringify(datos) +
      ';\n'
    );
  };

  /* R-24 · Una tarifa guardada en el navegador se valida antes de usarla (estructura e índices); si algo no cuadra, se descarta */
  TARIFA.validar = function (d) {
    if (
      !d ||
      typeof d !== 'object' ||
      Array.isArray(d) ||
      !d.meta ||
      typeof d.meta !== 'object' ||
      !Array.isArray(d.prov) ||
      !Array.isArray(d.prod) ||
      !d.prod.length
    )
      return false;
    if (d.prod.length > LIM.MAX_PRODUCTOS || d.prov.length > LIM.MAX_PROVEEDORES) return false;
    for (var i = 0; i < d.prov.length; i++)
      if (!Array.isArray(d.prov[i]) || typeof d.prov[i][0] !== 'string' || typeof d.prov[i][1] !== 'string')
        return false;
    for (var j = 0; j < d.prod.length; j++) {
      var p = d.prod[j];
      if (
        !Array.isArray(p) ||
        p.length < 5 ||
        !Number.isInteger(p[0]) ||
        p[0] < 0 ||
        p[0] >= d.prov.length ||
        typeof p[1] !== 'string' ||
        typeof p[2] !== 'string' ||
        typeof p[3] !== 'number' ||
        !isFinite(p[3]) ||
        typeof p[4] !== 'string' ||
        (p[5] !== undefined && typeof p[5] !== 'string')
      )
        return false;
    }
    return true;
  };

  /* Copia limpia de una tarifa que ya pasó validar(): nombres sin invisibles y recortados, precio entre 0 y MAX_PRECIO, fechas ISO o vacías,
     y el resumen (meta) recalculado a partir de los datos y no de lo que diga el archivo. Una tarifa buena sale igual que entró. */
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  TARIFA.sanear = function (d) {
    var prov = d.prov.map(function (p) {
      return [LIM.texto(p[0], LIM.MAX_COD).texto, LIM.texto(p[1], LIM.MAX_NOMBRE).texto];
    });
    var prod = d.prod.map(function (p) {
      var precio = p[3] > 0 && p[3] <= LIM.MAX_PRECIO ? p[3] : 0;
      return [
        p[0],
        LIM.texto(p[1], LIM.MAX_COD).texto,
        LIM.texto(p[2], LIM.MAX_NOMBRE).texto,
        precio,
        LIM.texto(p[4], LIM.MAX_UM).texto,
        typeof p[5] === 'string' && ISO.test(p[5]) ? p[5] : '',
      ];
    });
    var m = d.meta;
    return {
      meta: {
        origen: LIM.texto(m.origen, 120).texto,
        fecha_importacion:
          typeof m.fecha_importacion === 'string' ? LIM.texto(m.fecha_importacion, 19).texto : '',
        n_productos: prod.length,
        n_proveedores: prov.length,
        precio_cero: prod.filter(function (p) {
          return !(p[3] > 0);
        }).length,
        ultima_tarifa:
          prod
            .map(function (p) {
              return p[5];
            })
            .filter(Boolean)
            .sort()
            .pop() || '',
      },
      prov: prov,
      prod: prod,
    };
  };

  /* R-25 · Qué cambia al sustituir la tarifa: productos nuevos, que desaparecen, con otro precio. Un producto es (proveedor, artículo). */
  TARIFA.compara = function (viejo, nuevo) {
    function mapa(d) {
      var m = {};
      d.prod.forEach(function (p) {
        m[d.prov[p[0]][0] + '|' + p[1]] = p[3];
      });
      return m;
    }
    var a = viejo ? mapa(viejo) : {},
      b = mapa(nuevo),
      r = { nuevos: 0, desaparecen: 0, precio_distinto: 0, iguales: 0 };
    Object.keys(b).forEach(function (k) {
      if (!(k in a)) r.nuevos++;
      else if (a[k] !== b[k]) r.precio_distinto++;
      else r.iguales++;
    });
    Object.keys(a).forEach(function (k) {
      if (!(k in b)) r.desaparecen++;
    });
    return r;
  };

  function cmp(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  // "Base de datos" en memoria con las mismas búsquedas que database.py. datos = formato compacto.
  TARIFA.crearBD = function (datos) {
    var provs = datos.prov.map(function (p) {
      return { cod_proveedor: p[0], proveedor: p[1], norm: TARIFA.normalizar(p[1]), n_productos: 0 };
    });
    var prods = datos.prod.map(function (p) {
      var pr = provs[p[0]];
      pr.n_productos++;
      return {
        cod_proveedor: pr.cod_proveedor,
        proveedor: pr.proveedor,
        cod_articulo: p[1],
        articulo: p[2],
        norm: TARIFA.normalizar(p[2]),
        precio: p[3],
        um: p[4],
        fecha_desde: p[5] || '',
      };
    });
    // Map y no {}: un código «__proto__», «constructor» o «toString» es un código como otro cualquiera
    var porProv = new Map(),
      porArticulo = new Map();
    prods.forEach(function (p) {
      if (!porProv.has(p.cod_proveedor)) porProv.set(p.cod_proveedor, []);
      porProv.get(p.cod_proveedor).push(p);
      if (!porArticulo.has(p.cod_articulo)) porArticulo.set(p.cod_articulo, []);
      porArticulo.get(p.cod_articulo).push(p);
    });
    function publico(p) {
      return {
        cod_proveedor: p.cod_proveedor,
        proveedor: p.proveedor,
        cod_articulo: p.cod_articulo,
        articulo: p.articulo,
        precio: p.precio,
        um: p.um,
        fecha_desde: p.fecha_desde,
      };
    }
    return {
      meta: datos.meta,
      // R-14 · el texto se busca como texto literal (la versión anterior trataba % y _ como comodines por accidente)
      buscarProveedores: function (texto, limite) {
        var q = TARIFA.normalizar(texto);
        return provs
          .filter(function (p) {
            return p.norm.indexOf(q) > -1;
          })
          .sort(function (a, b) {
            return cmp(a.proveedor, b.proveedor);
          })
          .slice(0, limite === undefined ? 50 : limite)
          .map(function (p) {
            return { cod_proveedor: p.cod_proveedor, proveedor: p.proveedor, n_productos: p.n_productos };
          });
      },
      // R-26 · Producto primero: se busca en TODA la tarifa y se agrupa por artículo (COD_ARTICULO); cada grupo trae los proveedores que lo tienen,
      // del más barato al más caro (los «sin precio» al final).
      buscarArticulos: function (texto, limite) {
        var q = TARIFA.normalizar(texto),
          vistos = new Set(),
          grupos = [];
        prods.forEach(function (p) {
          if (p.norm.indexOf(q) === -1 || vistos.has(p.cod_articulo)) return;
          vistos.add(p.cod_articulo);
          var of = porArticulo
            .get(p.cod_articulo)
            .map(publico)
            .sort(function (x, y) {
              var cx = x.precio > 0 ? 0 : 1,
                cy = y.precio > 0 ? 0 : 1;
              return cx - cy || x.precio - y.precio || cmp(x.proveedor, y.proveedor);
            });
          grupos.push({ cod_articulo: p.cod_articulo, articulo: p.articulo, ofertas: of });
        });
        return grupos
          .sort(function (a, b) {
            return cmp(a.articulo, b.articulo);
          })
          .slice(0, limite === undefined ? 40 : limite);
      },
      // R-14 · productos de UN proveedor (la otra mitad de «buscar primero el proveedor»)
      buscarProductos: function (codProveedor, texto, limite) {
        var q = TARIFA.normalizar(texto);
        return (porProv.get(codProveedor) || [])
          .filter(function (p) {
            return p.norm.indexOf(q) > -1;
          })
          .sort(function (a, b) {
            return cmp(a.articulo, b.articulo);
          })
          .slice(0, limite === undefined ? 100 : limite)
          .map(publico);
      },
    };
  };

  window.TARIFA = TARIFA;
})();
