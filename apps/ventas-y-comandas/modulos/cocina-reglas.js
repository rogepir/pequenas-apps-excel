/* =====================================================================
   REGLAS · Menús menjador: comanda de cocina a partir de los pedidos diarios (R-20 … R-24; R-80 … R-86: hojas de comedor y de bistec)
   Lógica pura. Agrupa por hora de servicio y plato, sin las canceladas. Las comandas con una hora
   que no se entiende no se pierden: se recogen aparte para avisar. El fichero no trae cantidad: «Bistec (x3)» = 3 raciones.
   ===================================================================== */
(function () {
  'use strict';

  var COC = {},
    C = window.COMUN,
    X = window.XIO;
  COC.HORA_DESCONEGUDA = 'Hora no reconeguda';
  var HORA = /(\d{1,2}:\d{2})/;
  // R-21 · Multiplicador tal como lo escribe el programa de pedidos: entre paréntesis y al final del nombre.
  // Los paréntesis se exigen a propósito: un «x3» suelto podría formar parte del nombre del plato.
  var MULTIPLICADOR = /\s*\(\s*[xX]\s*(\d+)\s*\)\s*$/;
  // Variante sin paréntesis: no se aplica, pero se recoge para avisar (si un día cambia el formato, se ve en vez de contar de menos)
  var MULTIPLICADOR_DUDOSO = /\S\s+[xX]\s*(\d+)\s*$/;

  COC.separaMultiplicador = function (menu) {
    // «Bistec (x3)» -> ['Bistec', 3]
    var m = MULTIPLICADOR.exec(menu);
    if (!m) return [menu.trim(), 1];
    var unidades = parseInt(m[1], 10),
      nombre = menu.replace(MULTIPLICADOR, '').trim();
    if (!nombre || unidades < 1) return [menu.trim(), 1]; // un nombre que solo fuera «(x3)», o un cero, no tiene sentido
    if (unidades > LIM.MAX_MULTIPLICADOR) return [menu.trim(), 1]; // M.4 · «(x99999999999)» no son raciones: una sola, y se avisa (COC.multiplicadorExcesivo)
    return [nombre, unidades];
  };
  COC.multiplicadorExcesivo = function (menu) {
    var m = MULTIPLICADOR.exec(menu);
    return !!m && parseInt(m[1], 10) > LIM.MAX_MULTIPLICADOR && !!menu.replace(MULTIPLICADOR, '').trim();
  };
  var FILA_TOTAL = /^(SUB)?TOTAL(\s|$)/i;
  function horaValida(h) {
    var p = h.split(':');
    return Number(p[0]) <= 23 && Number(p[1]) <= 59;
  } // «25:99» no es una hora de servicio

  /* Procesa los registros ya leídos (objetos por cabecera). Devuelve la comanda. */
  COC.analizarRegistros = function (registres) {
    if (!registres.length) throw X.ExcelError('El fitxer no conté cap comanda.');
    var agrupat = {},
      senseHora = [],
      desglossats = [],
      dubtosos = [],
      comensals = {},
      ordre = [],
      fechas = {},
      lect = LIM.nuevaLectura();

    registres.forEach(function (row) {
      if (X.text(row['Estado']).trim().toLowerCase().indexOf('cancelado') > -1) return; // 'cancelado' tal como lo genera el programa de pedidos
      if (FILA_TOTAL.test(X.text(row['Menú']).trim())) {
        lect.totales++;
        return;
      } // M.4 · una fila de TOTAL / SUBTOTAL no es un plato que cocinar
      var horaRaw = X.text(row['Hora entr.']),
        m = HORA.exec(horaRaw),
        hora;
      if (m && horaValida(m[1])) hora = m[1];
      else {
        hora = COC.HORA_DESCONEGUDA;
        senseHora.push({
          comensal: X.text(row['Comensal'] || row['Email'] || '—').trim(),
          menu: X.text(row['Menú'] || '—').trim(),
          hora_original: horaRaw || '(buit)',
        });
      }
      var menu = X.text(row['Menú'] || 'Plat sense nom').trim();
      if (!menu) return;
      var obs = X.text(row['Observ.']).trim();

      var sp = COC.separaMultiplicador(menu),
        nom = sp[0],
        unitats = sp[1];
      if (COC.multiplicadorExcesivo(menu)) {
        lect.cantidades++;
        if (dubtosos.indexOf(menu) === -1) dubtosos.push(menu);
      }
      // R-80 · Cada comensal con sus platos: se agrupa por número de ticket (si no lo hay, por correo o nombre y hora)
      var ticket = X.text(row['Número de ticket'] || row['Ticket']).trim(),
        correu = X.text(row['Email']).trim(),
        nomC = X.text(row['Comensal']).trim(),
        fecha = COC.fechaDe(horaRaw);
      var clau = ticket || (correu || nomC) + '|' + hora,
        cm = comensals[clau];
      if (!cm) {
        cm = comensals[clau] = { nom: nomC, email: correu, hora: hora, fecha: fecha, platos: [] };
        ordre.push(cm);
      } else if (!cm.nom && nomC) cm.nom = nomC;
      cm.platos.push({ nom: nom, unitats: unitats, obs: obs });
      if (fecha) fechas[fecha] = (fechas[fecha] || 0) + 1;
      else if (COC.fechaImposible(horaRaw)) lect.fechas++;
      if (unitats > 1) desglossats.push({ hora: hora, original: menu, plat: nom, unitats: unitats });
      else if (MULTIPLICADOR_DUDOSO.test(menu)) {
        if (dubtosos.indexOf(menu) === -1) dubtosos.push(menu);
      }

      var plats = agrupat[hora] || (agrupat[hora] = {});
      if (!Object.prototype.hasOwnProperty.call(plats, nom))
        plats[nom] = { name: nom, count: unitats, obs: obs ? [obs] : [] };
      else {
        plats[nom].count += unitats;
        if (obs) plats[nom].obs.push(obs);
      }
    });

    if (!Object.keys(agrupat).length)
      throw X.ExcelError(
        'No hi ha cap comanda activa al fitxer.\n\nTotes les files estan cancel·lades o el fitxer no té el format de PEDIDOS diaris del programa de comandes.',
      );
    var blocs = Object.keys(agrupat)
      .sort()
      .map(function (h) {
        return {
          hour: h,
          dishes: Object.keys(agrupat[h])
            .sort()
            .map(function (n) {
              return agrupat[h][n];
            }),
        };
      });
    var fs = Object.keys(fechas).sort(function (a, b) {
      return fechas[b] - fechas[a] || (a < b ? -1 : 1);
    });
    ordre.forEach(function (c) {
      c.nom = c.nom || COC.nombreDeCorreo(c.email) || 'Sense nom';
    });
    return {
      blocs: blocs,
      sense_hora: senseHora,
      desglossats: desglossats,
      multiplicadors_dubtosos: dubtosos,
      comensals: ordre,
      data: fs[0] || null,
      dates: fs.slice().sort(),
      lectura: lect,
    };
  };

  COC.totalPlats = function (comanda) {
    return comanda.blocs.reduce(function (s, b) {
      return s + COC.totalBloc(b);
    }, 0);
  }; // raciones, no comensales
  COC.totalBloc = function (bloc) {
    return bloc.dishes.reduce(function (s, d) {
      return s + d.count;
    }, 0);
  };

  // R-24 · Corregir el nombre de un plato (solo para esta comanda). Si ya hay otro igual en la franja, se fusionan sumando.
  // Devuelve {fusiona: plato existente | null}; la pantalla pide confirmación antes de llamar con confirmado = true.
  COC.buscaGemelo = function (bloc, plat, nuevo) {
    var k = nuevo.trim().toLowerCase();
    return (
      bloc.dishes.filter(function (p) {
        return p !== plat && p.name.trim().toLowerCase() === k;
      })[0] || null
    );
  };
  COC.renombra = function (bloc, plat, nuevo) {
    if (nuevo.trim().toLowerCase() === plat.name.trim().toLowerCase()) return false;
    var gemelo = COC.buscaGemelo(bloc, plat, nuevo);
    if (gemelo) {
      gemelo.count += plat.count;
      plat.obs.forEach(function (o) {
        if (gemelo.obs.indexOf(o) === -1) gemelo.obs.push(o);
      });
      bloc.dishes.splice(bloc.dishes.indexOf(plat), 1);
    } else plat.name = nuevo.trim();
    bloc.dishes.sort(function (a, b) {
      var x = a.name.toLowerCase(),
        y = b.name.toLowerCase();
      return x < y ? -1 : x > y ? 1 : 0;
    });
    return true;
  };

  COC.analizar = function (XLSX, buffer, nombre) {
    var libro = X.abrir(XLSX, buffer, nombre),
      filas = X.filasDeHoja(XLSX, libro.Sheets[libro.SheetNames[0]]),
      res = COC.analizarRegistros(X.registros(filas));
    res.lectura = LIM.sumaLectura(filas.lectura, res.lectura); // errores de Excel y texto tocado al leer + lo contado al analizar
    return res;
  };

  /* ---------- Hojas de comedor y de bistec (R-80 … R-86) ---------- */
  var FECHA_ES = /(\d{1,2})\/(\d{1,2})\/(\d{4})/,
    FECHA_ISO = /(\d{4})-(\d{2})-(\d{2})/;
  // R-81 · La fecha viene dentro de «Hora entr.» («30/9/2026 14:00:00»): dd/mm/aaaa o aaaa-mm-dd -> 'AAAA-MM-DD' (o null)
  // M.4: solo fechas que existen y de un año creíble (LIM); «31/02/2026» o «3000-01-01» -> null (el fichero «no porta data»)
  COC.fechaDe = function (texto) {
    var t = String(texto || ''),
      m = FECHA_ES.exec(t),
      iso = null;
    if (m) iso = m[3] + '-' + C.cero2(Number(m[2])) + '-' + C.cero2(Number(m[1]));
    else {
      m = FECHA_ISO.exec(t);
      iso = m ? m[1] + '-' + m[2] + '-' + m[3] : null;
    }
    return iso && LIM.fechaIsoReal(iso) ? iso : null;
  };
  COC.fechaImposible = function (texto) {
    var t = String(texto || '');
    return (FECHA_ES.test(t) || FECHA_ISO.test(t)) && !COC.fechaDe(t);
  }; // parecía una fecha pero no existe
  COC.diaSemana = function (iso) {
    return iso
      ? new Date(
          Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))),
        ).getUTCDay()
      : null;
  }; // 0 = domingo … 5 = viernes
  COC.esViernes = function (iso) {
    return COC.diaSemana(iso) === 5;
  };
  COC.DIES = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];

  // D1 · Un comensal sin nombre se muestra con la parte del correo anterior a la @ («nom.cognom» -> «Nom Cognom»)
  COC.nombreDeCorreo = function (email) {
    var l = String(email || '')
      .split('@')[0]
      .trim();
    return l
      .replace(/[._-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .map(function (w) {
        return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
      })
      .join(' ');
  };

  // R-82 · Tipo de plato: 1r (primer), 2n (segon) o altres. Se decide por el nombre (sin acentos ni mayúsculas) con una lista editable.
  COC.TIPUS = ['primer', 'segon', 'altre'];
  COC.ETIQUETA_TIPUS = { primer: '1r', segon: '2n', altre: 'Altres' }; // lo que dice el desplegable de cada plato
  COC.normaPlat = function (nom) {
    return String(nom || '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  };
  COC.tipusDe = function (nom, mapa) {
    var k = COC.normaPlat(nom);
    return mapa && Object.prototype.hasOwnProperty.call(mapa, k) && COC.TIPUS.indexOf(mapa[k]) > -1
      ? mapa[k]
      : null;
  };
  var PRIMERS = [
    'sopa',
    'crema',
    'ensalada',
    'ensaladilla',
    'amanida',
    'verdura',
    'verdures',
    'judia',
    'judias',
    'judies',
    'garbanzo',
    'cigrons',
    'lenteja',
    'llentia',
    'llenties',
    'potaje',
    'arroz',
    'arros',
    'pasta',
    'macarron',
    'espagueti',
    'fideua',
    'canelon',
    'canalons',
    'pure',
    'empedrado',
    'menestra',
    'escalivada',
    'gazpacho',
    'coliflor',
    'brocoli',
    'espinaca',
    'espinacs',
    'alubia',
    'mongeta',
    'caldo',
    'brou',
    'hummus',
    'tallarin',
    'raviol',
  ];
  var SEGONS = [
    'pollo',
    'pollastre',
    'pechuga',
    'pit de',
    'ternera',
    'vedella',
    'cerdo',
    'porc',
    'lomo',
    'llom',
    'bistec',
    'bistek',
    'filete',
    'filet',
    'merluza',
    'lluc',
    'bacalao',
    'bacalla',
    'salmon',
    'salmo',
    'dorada',
    'orada',
    'atun',
    'tonyina',
    'pescado',
    'peix',
    'butifarra',
    'salchicha',
    'salsitxa',
    'hamburguesa',
    'hamburguer',
    'albondiga',
    'mandonguilla',
    'tortilla',
    'truita',
    'huevo',
    'croqueta',
    'croquet',
    'conejo',
    'conill',
    'cordero',
    'xai',
    'pavo',
    'gall dindi',
    'sepia',
    'calamar',
    'gamba',
    'muslo',
    'cuixa',
    'costilla',
    'costella',
    'chuleta',
    'cuixot',
    'jamon',
    'pernil',
    'fricandó',
    'fricando',
    'estofat',
  ];
  // Solo SUGIERE (el usuario lo confirma): gana la palabra clave que aparece antes en el nombre
  COC.sugiereTipus = function (nom) {
    var t = COC.normaPlat(nom),
      mejor = null,
      pos = 1e9;
    [
      ['primer', PRIMERS],
      ['segon', SEGONS],
    ].forEach(function (par) {
      par[1].forEach(function (k) {
        var i = t.indexOf(k);
        if (i > -1 && i < pos) {
          pos = i;
          mejor = par[0];
        }
      });
    });
    return mejor;
  };
  // Platos de la comanda que aún no tienen tipo: [{nom, norm, unitats, sugerit}] (un nombre una sola vez)
  COC.platosSinTipo = function (comanda, mapa) {
    var vistos = {},
      out = [];
    comanda.blocs.forEach(function (b) {
      b.dishes.forEach(function (d) {
        var k = COC.normaPlat(d.name);
        if (COC.tipusDe(d.name, mapa)) return;
        if (!vistos[k]) {
          vistos[k] = { nom: d.name, norm: k, unitats: 0, sugerit: COC.sugiereTipus(d.name) };
          out.push(vistos[k]);
        }
        vistos[k].unitats += d.count;
      });
    });
    return out;
  };
  // R-83 · Hoja de cocina: los platos de una franja agrupados por tipo (1r, 2n, altres y, al final, los sin clasificar), por orden alfabético
  COC.agrupaPerTipus = function (bloc, mapa) {
    var g = { primer: [], segon: [], altre: [], sense: [] };
    bloc.dishes
      .filter(function (d) {
        return d.count > 0;
      })
      .forEach(function (d) {
        g[COC.tipusDe(d.name, mapa) || 'sense'].push(d);
      });
    return g;
  };

  function cmpNom(a, b) {
    var x = a.nom.localeCompare(b.nom, 'ca', { sensitivity: 'base' });
    return x || (a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0);
  }
  // R-84 · Hoja de comedor: horas con comensales (orden de hora, «Hora no reconeguda» al final) y, por hora, cada comensal con sus platos por tipo, por orden alfabético
  COC.horesComensals = function (comanda) {
    var hs = {};
    comanda.comensals.forEach(function (c) {
      hs[c.hora] = true;
    });
    return Object.keys(hs).sort(function (a, b) {
      return a === COC.HORA_DESCONEGUDA ? 1 : b === COC.HORA_DESCONEGUDA ? -1 : a < b ? -1 : a > b ? 1 : 0;
    });
  };
  function lineaDe(c, filtro, mapa) {
    var l = { nom: c.nom, primer: [], segon: [], altre: [], sense: [], obs: [] };
    c.platos.forEach(function (p) {
      if (filtro && !filtro(p)) return;
      l[COC.tipusDe(p.nom, mapa) || 'sense'].push(p.nom + (p.unitats > 1 ? ' (x' + p.unitats + ')' : ''));
      if (p.obs && l.obs.indexOf(p.obs) === -1) l.obs.push(p.obs);
    });
    return l;
  }
  COC.llistaComedor = function (comanda, hora, mapa) {
    return comanda.comensals
      .filter(function (c) {
        return c.hora === hora;
      })
      .map(function (c) {
        return lineaDe(c, null, mapa);
      })
      .sort(cmpNom);
  };
  // R-85 · Hoja de bistec: solo los comensales que han pedido un plato de bistec, por hora, con ese plato
  COC.esBistec = function (nom) {
    return /\bbist(ec|ek|e)\b/.test(COC.normaPlat(nom));
  };
  COC.llistaBistec = function (comanda, mapa) {
    return COC.horesComensals(comanda)
      .map(function (h) {
        var llista = comanda.comensals
          .filter(function (c) {
            return (
              c.hora === h &&
              c.platos.some(function (p) {
                return COC.esBistec(p.nom);
              })
            );
          })
          .map(function (c) {
            return lineaDe(
              c,
              function (p) {
                return COC.esBistec(p.nom);
              },
              mapa,
            );
          })
          .sort(cmpNom);
        return {
          hora: h,
          comensals: llista,
          racions: comanda.comensals
            .filter(function (c) {
              return c.hora === h;
            })
            .reduce(function (s, c) {
              return (
                s +
                c.platos
                  .filter(function (p) {
                    return COC.esBistec(p.nom);
                  })
                  .reduce(function (t, p) {
                    return t + p.unitats;
                  }, 0)
              );
            }, 0),
        };
      })
      .filter(function (x) {
        return x.comensals.length;
      });
  };
  // Si se corrige el nombre de un plato en la comanda, también en la lista de comensales de esa hora
  COC.renombraEnComensals = function (comanda, hora, viejo, nuevo) {
    comanda.comensals.forEach(function (c) {
      if (c.hora === hora)
        c.platos.forEach(function (p) {
          if (p.nom === viejo) p.nom = nuevo.trim();
        });
    });
  };

  window.COC = COC;
})();
