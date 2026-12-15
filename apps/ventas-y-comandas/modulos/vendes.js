/* Números final de mes · INTERFAZ. La lógica está en vendes-reglas.js, contracte-reglas.js y exportar-informes.js.
   Flujo: elegir el Excel del programa de ventas (y, si se quiere, el full Calcul del año de contrato) → desglose del mes y acumulado del año de contrato →
   descargar el Calcul actualizado (se parchea el mismo archivo: solo cambian las 4 celdas azules de cada mes) y/o el informe Excel (se archiva en el historial). */
(function () {
  'use strict';

  var $ = BR.$,
    C = window.COMUN,
    G = { inf: null, archivo: null, calculs: [], sel: {} };

  function obreCorreus() {
    // el editor se abre con los correos desconocidos del último fichero, si hay
    DLG.correus(G.inf ? G.inf.correus_desconeguts : [], function () {
      if (G.archivo) {
        try {
          processa(G.archivo);
        } catch (e) {
          BR.toast(e.message, 'alerta');
        }
      }
    });
  }

  function processa(a) {
    G.archivo = a;
    G.inf = VEN.analizar(window.XLSX, a.buf, a.nombre, ALMACEN.correus.leer());
    G.sel = CONV.seleccionDefecto(G.inf);
    mostra();
  }

  // R-73 · Cada archivo se reconoce por su contenido: con pestaña «Datos» es del programa de ventas; si no, tiene que ser el full Calcul
  function clasifica(a) {
    var libro = XIO.abrir(window.XLSX, a.buf, a.nombre);
    if (
      libro.SheetNames.some(function (n) {
        return n.toLowerCase().indexOf('datos') > -1;
      })
    )
      return { tipo: 'ventas', a: a };
    var calc;
    try {
      calc = CAL.leeContracte(window.XLSX, libro, a.nombre);
    } catch (e) {
      throw XIO.ExcelError(
        "No s'ha trobat la pestanya 'Datos' del programa de vendes, i tampoc no sembla el full Calcul de l'any de contracte (cal una capçalera amb «Mes», «Sencers Cole», «Mitjos Cole», «Sencers Resi» i «Mitjos Resi»).\n\nPestanyes trobades: [" +
          (libro.SheetNames.join(', ') || '(cap)') +
          ']\n\nPuja el fitxer original del programa de vendes o el full Calcul.',
      );
    }
    calc.buf = a.buf;
    calc.nombre = a.nombre;
    return { tipo: 'calcul', calc: calc };
  }
  function ponCalcul(calc) {
    // un full por año de contrato: el nuevo sustituye al del mismo año
    G.calculs = G.calculs
      .filter(function (c) {
        return c.any !== calc.any;
      })
      .concat([calc])
      .sort(function (a, b) {
        return a.any - b.any;
      });
    pintaEstadoCalcul();
  }
  function pintaEstadoCalcul() {
    var t = G.calculs
      .map(function (c) {
        // el aviso de lo que se ha tenido que tocar al leer el full (cifras o paràmetres fora del que és creïble…) va debajo
        return ['✓ Full Calcul «' + c.nom_fitxer + '» (any de contracte ' + CON.nomAny(c.any) + ')']
          .concat(
            LIM.avisosLectura(c.lectura).map(function (a) {
              return '⚠ ' + a;
            }),
          )
          .join('\n');
      })
      .join('\n');
    $('#estat-calcul').textContent = t;
    $('#estat-calcul').classList.toggle('oculto', !t);
    if (G.inf) pintaContracte();
  }
  function recibe(archivos) {
    // 1 o varios archivos, en cualquier orden
    var clasificados = archivos.map(clasifica),
      calculs = clasificados.filter(function (x) {
        return x.tipo === 'calcul';
      }),
      tc = clasificados.filter(function (x) {
        return x.tipo === 'ventas';
      });
    if (tc.length > 1)
      throw XIO.ExcelError(
        "Has carregat més d'un Excel del programa de vendes. Carrega'n un de sol cada vegada.",
      );
    calculs.forEach(function (x) {
      ponCalcul(x.calc);
    });
    if (tc.length) processa(tc[0].a);
    else if (calculs.length && !G.inf) PAG.muestraError($('#error'), '');
  }

  function sumaDias(inf, k) {
    return inf.daily_breakdown.reduce(function (s, d) {
      return s + d[k];
    }, 0);
  }

  // MR-02 · El desglose ya no es una región viva (se leía la tarjeta entera en cada recálculo): solo se anuncia una línea corta, con el nº de avisos que lleva.
  function anunciaContracte() {
    var n = $('#contracte').querySelectorAll('.br-aviso').length;
    $('#estat-contracte').textContent =
      'Contracte actualitzat' + (n ? ' · ' + n + (n > 1 ? ' avisos' : ' avís') : '');
  }
  function pintaContracte() {
    CONV.pinta($('#contracte'), G, function () {
      pintaContracte();
      actualizaBotonCalcul();
    });
    anunciaContracte();
    actualizaBotonCalcul();
  }
  function actualizaBotonCalcul() {
    var hay =
      G.inf &&
      G.calculs.some(function (c) {
        return Object.keys(CONV.nuevosDe(c, G.inf, G.sel)).length;
      });
    $('#btn-calcul').disabled = !hay;
  }

  // F3-07 · La barra de pasos: «Revisar» (3) al cargar y «Exportar» (4) cuando ya se ha descargado el informe o el Calcul (antes se quedaba siempre en el 3)
  function pintaPasos(actual) {
    var inf = G.inf,
      incid = inf.correus_desconeguts.length;
    PASOS.pon(
      actual,
      [
        G.archivo ? G.archivo.nombre : '',
        incid ? incid + (incid > 1 ? ' correus per assignar' : ' correu per assignar') : 'Cap incidència',
        inf.contracte.length + (inf.contracte.length === 1 ? ' fila del Calcul' : ' files del Calcul'),
        'Calcul i informe Excel',
      ],
      [4],
    );
  }

  function mostra() {
    var inf = G.inf;
    $('#pantalla-carga').classList.add('oculto');
    $('#pantalla-resultados').classList.remove('oculto');
    pintaContracte();
    var mp = inf.mes_predominant;
    PASOS.archivo(G.archivo ? G.archivo.nombre : null);
    PASOS.titulo(mp ? C.NOMS_MESOS[mp[1] - 1] + ' ' + mp[0] : 'Números final de mes');
    pintaPasos(3);
    BR.kpis($('#kpis1'), [
      {
        etiqueta: 'Ingressos nets totals',
        valor: C.eur(inf.total_revenue),
        nota: inf.daily_breakdown.length + ' dies amb moviment',
      },
      { etiqueta: 'Menús sencers', valor: String(inf.menus_enteros), nota: C.eur(inf.ingresos_menus) },
      { etiqueta: 'Mitjos menús', valor: String(inf.medios_menus), nota: C.eur(inf.ingresos_medios) },
      { etiqueta: 'Entrepans', valor: String(inf.bocadillos), nota: C.eur(inf.ingresos_bocadillos) },
    ]);
    BR.kpis($('#kpis2'), [
      {
        etiqueta: 'Pax residència',
        valor: String(inf.pax_residencia),
        nota: inf.residencia_emails.length + ' comensals diferents',
      },
      {
        etiqueta: 'Pax col·legi / personal',
        valor: String(inf.pax_colegio),
        nota: inf.colegio_emails.length + ' comensals diferents',
      },
      {
        etiqueta: 'Menús sencers per origen',
        valor: inf.un_menu_res + ' / ' + inf.un_menu_col,
        nota: 'Residència ' + C.eur(inf.in_menu_res) + ' · Col·legi ' + C.eur(inf.in_menu_col),
      },
      {
        etiqueta: 'Mitjos menús per origen',
        valor: inf.un_med_res + ' / ' + inf.un_med_col,
        nota: 'Residència ' + C.eur(inf.in_med_res) + ' · Col·legi ' + C.eur(inf.in_med_col),
      },
    ]);

    var av = BR.vaciar($('#avisos'));
    if (inf.correus_desconeguts.length) {
      // un correo desconocido se ha contado como Col·legi: si en realidad es de una residente, sus menús están mal imputados
      var n = inf.correus_desconeguts.length;
      av.appendChild(
        BR.el(
          'div',
          { class: 'br-aviso br-aviso--supuesto tarea-pre' },
          n +
            (n > 1 ? ' correus no consten' : ' correu no consta') +
            " a la llista i s'han comptat com a Col·legi: " +
            inf.correus_desconeguts.join(', '),
          BR.el('div', { class: 'br-mt' }, PAG.boto('Assignar-los…', 'br-btn--primario', obreCorreus)),
        ),
      );
    }
    LIM.avisosLectura(inf.lectura).forEach(function (t) {
      av.appendChild(BR.el('div', { class: 'br-aviso br-aviso--alerta tarea-pre', role: 'alert', text: t }));
    }); // M.4 · lo que se ha tenido que tocar al leer el Excel
    if (inf.filas_sin_importe) {
      // X-02 · filas aceptadas que no suman: antes se descartaban en silencio
      var ns = inf.filas_sin_importe;
      av.appendChild(
        BR.el('div', {
          class: 'br-aviso br-aviso--alerta tarea-pre',
          role: 'alert',
          text:
            ns +
            (ns > 1
              ? " files de venda acceptades no s'han comptat"
              : " fila de venda acceptada no s'ha comptat") +
            ": l'import i la quantitat no són números (potser s'han escrit com a text, p. ex. «dos»). Els totals no " +
            (ns > 1 ? 'les inclouen' : 'la inclouen') +
            '. Revisa ' +
            (ns > 1 ? 'les' : 'la') +
            " a l'Excel original.",
        }),
      );
    }
    var d = inf.daily_breakdown,
      cols = [
        { clave: 'date', titulo: 'Data' },
        {
          clave: 'total',
          titulo: 'Total dia',
          clase: function () {
            return 'num';
          },
        },
        {
          clave: 'pax',
          titulo: 'Pax',
          clase: function () {
            return 'num';
          },
        },
        {
          clave: 'col',
          titulo: 'Col·legi',
          clase: function () {
            return 'num';
          },
        },
        {
          clave: 'res',
          titulo: 'Residència',
          clase: function () {
            return 'num';
          },
        },
        { clave: 'sencers', titulo: 'Sencers (T/C/R)' },
        { clave: 'mitjos', titulo: 'Mitjos (T/C/R)' },
        { clave: 'entrepans', titulo: 'Entrepans (T/C/R)' },
      ];
    var filas = d.map(function (x) {
      return {
        date: x.date,
        total: C.eur(x.total_revenue),
        pax: x.total_comensales,
        col: C.eur(x.colegio_revenue),
        res: C.eur(x.residencia_revenue),
        sencers: x.platos_enteros + ' / ' + x.col_enteros + ' / ' + x.res_enteros,
        mitjos: x.platos_medios + ' / ' + x.col_medios + ' / ' + x.res_medios,
        entrepans: x.platos_bocadillos + ' / ' + x.col_bocadillos + ' / ' + x.res_bocadillos,
      };
    });
    BR.tabla($('#tabla'), cols, filas, {
      total: {
        date: 'TOTALS',
        total: C.eur(inf.total_revenue),
        pax: sumaDias(inf, 'total_comensales'),
        col: C.eur(sumaDias(inf, 'colegio_revenue')),
        res: C.eur(sumaDias(inf, 'residencia_revenue')),
        sencers: inf.menus_enteros + ' / ' + inf.un_menu_col + ' / ' + inf.un_menu_res,
        mitjos: inf.medios_menus + ' / ' + inf.un_med_col + ' / ' + inf.un_med_res,
        entrepans:
          inf.bocadillos + ' / ' + sumaDias(inf, 'col_bocadillos') + ' / ' + sumaDias(inf, 'res_bocadillos'),
      },
    });
  }

  // R-75 · Escribe solo las 4 celdas azules de cada mes elegido en una copia del full; fórmulas y formato quedan intactos
  function descargaCalcul() {
    var tareas = [];
    G.calculs.forEach(function (calc) {
      var nuevos = CONV.nuevosDe(calc, G.inf, G.sel),
        claus = Object.keys(nuevos),
        cambios = [],
        detalle = [],
        hayDif = false;
      claus.forEach(function (clau) {
        var f = calc.files[clau],
          v = nuevos[clau],
          dif = v.some(function (x, i) {
            return (x || 0) !== (f.valors[i] || 0);
          });
        v.forEach(function (x, i) {
          cambios.push({ fila: f.fila, col: calc.cols[CONV.CLAVES[i]], valor: x });
        });
        hayDif = hayDif || dif;
        detalle.push(
          '  · ' +
            f.etiqueta +
            ': ' +
            (f.valors.every(function (x) {
              return x === null;
            })
              ? '(buit)'
              : f.valors
                  .map(function (x) {
                    return x || 0;
                  })
                  .join(' / ')) +
            '   →   ' +
            v.join(' / ') +
            (dif ? '' : '   (igual)'),
        );
      });
      if (claus.length)
        tareas.push({
          calc: calc,
          claus: claus,
          nuevos: nuevos,
          cambios: cambios,
          detalle: detalle,
          hayDif: hayDif,
        });
    });
    if (!tareas.length) {
      DLG.aviso('Res per actualitzar', 'No hi ha cap mes marcat per aplicar a un full Calcul carregat.');
      return;
    }
    var texto = tareas
      .map(function (t) {
        return (
          'Full «' +
          t.calc.nom_fitxer +
          '» (any de contracte ' +
          CON.nomAny(t.calc.any) +
          ') · (sencers Cole / mitjos Cole / sencers Resi / mitjos Resi)\n' +
          t.detalle.join('\n')
        );
      })
      .join('\n\n');
    function fer() {
      var d = PAG.hoy(),
        z = C.cero2,
        sello =
          d.getFullYear() +
          z(d.getMonth() + 1) +
          z(d.getDate()) +
          '-' +
          z(d.getHours()) +
          z(d.getMinutes()) +
          z(d.getSeconds()),
        hechos = [];
      tareas
        .reduce(function (prev, t) {
          return prev.then(function () {
            return XPATCH.aplicar(t.calc.buf, t.cambios).then(function (bytes) {
              var base = t.calc.nombre.replace(/_actualitzat_\d{8}-\d{6}(?=\.[^.]+$)/, ''),
                ext = (/\.[^.]+$/.exec(base) || ['.xlsx'])[0],
                salida = LIM.raizNombre(base.replace(/\.[^.]+$/, '')) + '_actualitzat_' + sello + ext; // M.4 · raíz recortada: un nombre larguísimo no se come la extensión
              PAG.descarga(bytes, salida);
              t.calc.buf = bytes;
              t.calc.nombre = salida;
              t.calc.nom_fitxer = salida;
              t.claus.forEach(function (clau) {
                t.calc.files[clau].valors = t.nuevos[clau].slice();
              }); // el acumulado ya cuenta con ellas
              hechos.push(salida);
              return PAG.archiva({
                modul: 'vendes',
                nom: salida,
                copia: bytes,
                periode: 'Full any contracte ' + CON.nomAny(t.calc.any),
                resum: t.claus.length + (t.claus.length > 1 ? ' mesos actualitzats' : ' mes actualitzat'),
                detall: {
                  tipus: 'calcul_menus',
                  mesos_actualitzats: t.claus.map(function (k) {
                    return t.calc.files[k].etiqueta;
                  }),
                },
              });
            });
          });
        }, Promise.resolve())
        .then(function () {
          pintaContracte();
          pintaPasos(4);
          DLG.aviso(
            'Full desat',
            "S'ha descarregat " +
              hechos
                .map(function (h) {
                  return '«' + h + '»';
                })
                .join(' i ') +
              ".\n\nEl full original no s'ha tocat. Obre'l a l'Excel: es recalcularà sol.",
          );
        })
        .catch(function (e) {
          DLG.aviso("No s'ha pogut desar", e.message);
        });
    }
    if (
      !tareas.some(function (t) {
        return t.hayDif;
      })
    )
      DLG.confirmar(
        'El full ja està al dia',
        texto + '\n\nVols descarregar-ne una còpia igualment?',
        "Descarrega'n una còpia",
        fer,
      );
    else
      DLG.confirmar(
        'Actualitzar el full Calcul',
        texto +
          "\n\nEs descarregarà un fitxer nou; l'original no es toca. Fórmules i format queden intactes.",
        "Descarrega'l",
        fer,
      );
  }

  function exporta() {
    var inf = G.inf,
      hoy = PAG.hoy();
    try {
      var bytes = XLSXW.crear(EXP.vendes(inf)),
        nom = EXP.nombreVendes(hoy),
        dies = inf.daily_breakdown.map(function (x) {
          return x.date;
        }),
        mp = inf.mes_predominant;
      PAG.descarga(bytes, nom);
      pintaPasos(4);
      PAG.archiva({
        modul: 'vendes',
        nom: nom,
        copia: bytes,
        periode: dies.length ? dies[0] + ' a ' + dies[dies.length - 1] : 'Sense dates',
        resum:
          C.eur(inf.total_revenue) +
          ' · ' +
          (inf.pax_residencia + inf.pax_colegio) +
          ' pax · ' +
          inf.menus_enteros +
          ' sencers',
        detall: {
          any: mp ? mp[0] : null,
          mes: mp ? mp[1] : null,
          sencers_cole: inf.un_menu_col,
          mitjos_cole: inf.un_med_col,
          sencers_resi: inf.un_menu_res,
          mitjos_resi: inf.un_med_res,
          ingressos: Number(C.fijo(inf.total_revenue, 2)),
          pax_residencia: inf.pax_residencia,
          pax_colegi: inf.pax_colegio,
          menus_sencers: inf.menus_enteros,
          mitjos_menus: inf.medios_menus,
          entrepans: inf.bocadillos,
        },
      }); // M.4 · sin «origen» (el nombre del archivo cargado: nadie lo lee y puede llevar nombres de personas)
    } catch (e) {
      BR.toast("No s'ha pogut generar l'informe: " + e.message, 'alerta');
    }
  }

  var menu = [{ texto: 'Gestionar els correus de comensals…', clic: obreCorreus }];
  $('#menu-carga').appendChild(PAG.menu(menu));
  $('#menu-res').appendChild(PAG.menu(menu));
  // Si el error es un aviso del motor al elegir archivo (tipo o tamaño), sale solo en catalán; si no, el de siempre
  // F3-16 · Si todas las ventas están canceladas el error de la regla decía solo «no s'ha pogut interpretar»: aquí se le añade la pista.
  var PISTA_CANCELADES =
    "\n\nSi totes les files de vendes del fitxer estan cancel·lades (l'estat no és «Acceptat»), no hi ha res per comptar: comprova l'estat a l'Excel d'origen.";
  // Aviso de archivo (tipo o tamaño) = por su CONTENIDO: el motor viejo lo lanza en castellano (LIM.traduce lo pasa al catalán) y el nuevo ya en catalán (traduce no lo cambia).
  var AVISO_ARCHIVO = /^(Aquest tipus de fitxer|El fitxer és massa gran)/;
  function mensaje(e) {
    var t = LIM.traduce(e);
    if (e && e.name === 'ExcelError')
      return e.message + (e.message.indexOf("cap no s'ha pogut interpretar") > -1 ? PISTA_CANCELADES : '');
    if (t !== (e && e.message) || AVISO_ARCHIVO.test(String(t))) return t;
    return 'Error inesperat en processar el fitxer.\n\n' + (e && e.message);
  }
  BR.zonaArchivos($('#drop'), ['.xlsx', '.xlsm'], function (files) {
    var tarea = PAG.conEspera($('#pantalla-carga'), function () {
      return Promise.all(Array.prototype.map.call(files, PAG.leer)).then(PAG.cede).then(recibe);
    }); // MR-01 · mientras lee: zona apagada + esqueleto
    if (!tarea) return; // ya hay archivos leyéndose: el segundo no entra
    PAG.muestraError($('#error'), '');
    tarea.catch(function (e) {
      PAG.muestraError($('#error'), mensaje(e));
    });
  });
  $('#btn-carrega-calcul').addEventListener('click', function () {
    BR.elegirArchivos(['.xlsx', '.xlsm'], true)
      .then(function (fs) {
        return Promise.all(fs.map(PAG.leer));
      })
      .then(function (arch) {
        arch.forEach(function (a) {
          var x = clasifica(a);
          if (x.tipo !== 'calcul')
            throw XIO.ExcelError('«' + a.nombre + '» és un Excel del programa de vendes, no un full Calcul.');
          ponCalcul(x.calc);
        });
      })
      .catch(function (e) {
        BR.toast(mensaje(e), 'alerta');
      });
  });
  $('#btn-calcul').addEventListener('click', descargaCalcul);
  $('#btn-excel').addEventListener('click', exporta);
  $('#btn-nou').addEventListener('click', function () {
    PAG.nuevoFichero(function () {
      G.inf = null;
      G.archivo = null;
      G.sel = {};
      PASOS.pon(1, []);
      PASOS.archivo(null);
      PASOS.titulo('Números final de mes');
      $('#pantalla-resultados').classList.add('oculto');
      $('#pantalla-carga').classList.remove('oculto');
    });
  });
  PASOS.alClicar(function (n) {
    if (n === 1) $('#btn-nou').click();
    else if (n === 2) $('#avisos').scrollIntoView({ block: 'start' });
    else if (n === 3) $('#contracte').scrollIntoView({ block: 'start' });
    else ($('#btn-calcul').disabled ? $('#btn-excel') : $('#btn-calcul')).focus(); // F3-07 · el foco a un botón deshabilitado no hacía nada: sin full Calcul va al informe Excel
  });
  $('#fecha').textContent = BR.hoy();
})();
