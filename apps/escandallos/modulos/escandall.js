/* Generador d'escandalls · INTERFAZ. La lógica está en calculo-reglas.js, tiquet-reglas.js, unidades-reglas.js, tarifa-reglas.js,
   almacen-reglas.js, comprobaciones-reglas.js y excel-interno.js. Flujo: 1 datos del evento → 2 productos → 3 líneas →
   4 resumen y exportación (Excel interno y tiquet del cliente para imprimir / guardar como PDF).
   Reglas que viven aquí (el resto, en los *-reglas.js; mapa completo en docs/REGLAS_NEGOCIO.md):
   R-15 anadir() · R-23 leerNumero() y leerCampos() (PAX u horas ilegibles bloquean el export) · R-24 arranque y usarTarifa() ·
   R-26 buscarProductos(), mostrarOfertas() y elegirGrupo() · R-16 cargar() · R-46 desar() · R-47 pintaEstadoGuardado(), cargarSeguro() y el aviso al cerrar. */
(function () {
  'use strict';

  // G: escandall en curso (esc), tarifa en uso (bd), selección en curso (prov, prod, grupo), modo manual, `sucio` = hay cambios sin guardar,
  // `id` = el elemento del historial con el que se trabaja (null = aún no está en el historial; R-46), y la tabla de líneas (vista)
  var anunciaTotal; // E-05 · se crea al arrancar (ver abajo): anuncia el total cuando se deja de teclear
  var $ = BR.$,
    G = {
      esc: nuevo(),
      bd: null,
      prov: null,
      prod: null,
      manual: false,
      sucio: false,
      id: null,
      vista: null,
    };
  var XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  function nuevo() {
    return { cliente: '', evento: '', fecha: '', pax: 0, horas_mano_obra: 0, lineas: [] };
  }
  function hoyIso() {
    return HIST.ahoraIso().slice(0, 10);
  }
  function cantidadConUnidad(l) {
    return CALC.fmtGComa(l.cantidad) + (l.um ? ' ' + l.um.toLowerCase() : '');
  }
  function preparar(l) {
    // el total se puede ordenar en la tabla; no se guarda
    Object.defineProperty(l, 'total', {
      get: function () {
        return l.cantidad * l.precio_unitario;
      },
      enumerable: false,
      configurable: true,
    });
    return l;
  }

  /* ---------- Campos del evento ---------- */
  function leerNumero(input, errEl, entero, max) {
    // R-23 · texto -> {valor, error}; vacío = 0; lo ilegible, negativo o desmesurado se señala
    var t = input.value.trim(),
      msg = '',
      v = 0,
      n = null;
    if (t !== '') {
      n = CALC.aNumero(t);
      if (n === null) msg = 'Escriu un número (ex. 12 o 4,5).';
      else if (n < 0) msg = 'No pot ser negatiu.';
      else if (n > max) msg = 'Massa gran (màxim ' + LIM.miles(max) + ').';
      else v = entero ? Math.trunc(n) : n;
    }
    var nota = msg || (entero && t !== '' && v !== n ? 'Només enters: es farà servir ' + v + '.' : ''); // F2-05 · «12,7» sigue valiendo 12 (R-23) pero ya no en silencio: se dice, sin bloquear
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    errEl.textContent = nota;
    errEl.classList.toggle('oculto', !nota);
    errEl.classList.toggle('campo__error--nota', !msg && !!nota); // F2-05 · una nota no es un error: àmbar, no el roig d'error
    return { valor: v, error: msg };
  }
  function leerCampos() {
    G.esc.cliente = $('#in-cliente').value.trim();
    G.esc.evento = $('#in-evento').value.trim();
    G.esc.fecha = $('#in-fecha').value.trim();
    var p = leerNumero($('#in-pax'), $('#err-pax'), true, LIM.MAX_PAX),
      h = leerNumero($('#in-horas'), $('#err-horas'), false, LIM.MAX_HORAS);
    G.esc.pax = p.valor;
    G.esc.horas_mano_obra = h.valor;
    return !(p.error || h.error);
  }
  function ponerCampos(e) {
    $('#in-cliente').value = e.cliente;
    $('#in-evento').value = e.evento;
    $('#in-fecha').value = e.fecha;
    $('#in-pax').value = e.pax ? String(e.pax) : '';
    $('#in-horas').value = e.horas_mano_obra ? CALC.fmtGComa(e.horas_mano_obra) : '';
  }

  /* ---------- Tabla de líneas ---------- */
  var COLUMNAS = [
    { clave: 'descripcion', titulo: 'Producte' },
    {
      clave: 'es_material',
      titulo: 'Tipus',
      render: function (l) {
        return BR.el('span', {
          class: 'br-chip ' + (l.es_material ? 'br-chip--alergeno' : 'br-chip--activo'),
          text: l.es_material ? 'Material' : 'Menjar',
        });
      },
    },
    {
      clave: 'cantidad',
      titulo: 'Quantitat',
      tipo: 'cant',
      render: function (l) {
        return cantidadConUnidad(l);
      },
    },
    {
      clave: 'precio_unitario',
      titulo: 'Preu/u',
      tipo: 'cant',
      render: function (l) {
        return CALC.fmt3Coma(l.precio_unitario) + ' €';
      },
    },
    {
      clave: 'total',
      titulo: 'Total',
      tipo: 'eur2',
      render: function (l) {
        return CALC.fmtEur(CALC.totalLinea(l));
      },
    },
    {
      clave: '_av',
      titulo: 'Avís',
      render: function (l) {
        var s = BR.el('span');
        (l._incidencias || []).forEach(function (x) {
          s.appendChild(
            BR.el('span', {
              class: 'br-chip br-chip--vigilar',
              text: x.regla === 'R-17' ? 'Preu 0' : 'Repetit',
              title: x.texto,
            }),
          );
        });
        return s;
      },
    },
    {
      clave: '_acc',
      titulo: '',
      render: function (l) {
        var pos = String(G.esc.lineas.indexOf(l)); // data-acc y data-lin: a qué botón vuelve el foco después de redibujar la tabla (F2-04, foco.js)
        var btnEditar = BR.el('button', {
          type: 'button',
          class: 'br-btn',
          text: 'Edita',
          'aria-label': 'Edita ' + l.descripcion,
          'data-acc': 'edita',
          'data-lin': pos,
        });
        var btnTiquet = BR.el('button', {
          type: 'button',
          class: 'br-btn',
          'aria-label': 'Nom al tiquet de ' + l.descripcion,
          'data-acc': 'tiquet',
          'data-lin': pos,
          text:
            l.visible_tiquet === false ? 'No surt' : (l.nombre_tiquet || '').trim() ? 'Nom propi' : 'Tiquet',
        });
        var btnElimina = BR.el('button', {
          type: 'button',
          class: 'br-btn br-btn--peligro',
          text: '✕',
          'aria-label': 'Elimina ' + l.descripcion,
        });
        btnEditar.addEventListener('click', function () {
          DLG.editarLinea(l, function () {
            cambioEn(l, 'edita');
          });
        });
        btnTiquet.addEventListener('click', function () {
          DLG.tiquetLinea(l, function () {
            cambioEn(l, 'tiquet');
          });
        });
        btnElimina.addEventListener('click', function () {
          // al borrar, el foco pasa al «Edita» de la línea que ocupa su sitio (no al «Elimina»: un Enter de más no borra la siguiente); sin líneas, al campo de producto
          var i = G.esc.lineas.indexOf(l);
          G.esc.lineas.splice(i, 1);
          cambio();
          FOCO.linea(
            'edita',
            function () {
              return Math.min(i, G.esc.lineas.length - 1);
            },
            ['#in-prod', '#sw-manual'],
          );
        });
        return BR.el('div', { class: 'acciones-linea' }, btnEditar, btnTiquet, btnElimina);
      },
    },
  ];

  /* ---------- Refresco de toda la pantalla ---------- */
  function cambio() {
    G.sucio = true;
    refrescar();
  }
  function cambioEn(l, acc) {
    cambio();
    FOCO.linea(acc, function () {
      return G.esc.lineas.indexOf(l);
    });
  } // F2-04 · tras editar, el foco vuelve al botón de la misma línea

  function refrescar() {
    var camposOk = leerCampos(),
      e = G.esc,
      opc = AJ.opciones(),
      res = CALC.calcular(e, opc),
      ben = opc.beneficio;
    var bd = G.bd,
      meta = bd ? bd.meta : null;
    var avL = CHK.avisosLineas(e),
      avG = CHK.avisosGenerales(e, meta, hoyIso()),
      redondeo = CHK.textoRedondeo(e, res),
      cuadres = CHK.cuadres(e, res, opc.tarifa_mano_obra, ben);
    var cuadra = cuadres.every(function (c) {
      return c.ok;
    });
    e.lineas.forEach(function (l) {
      l._incidencias = avL.filter(function (a) {
        return a.lineas.indexOf(e.lineas.indexOf(l)) > -1;
      });
      BR.trazar(
        l,
        'total',
        cantidadConUnidad(l) +
          ' × ' +
          CALC.fmt3Coma(l.precio_unitario) +
          ' € = ' +
          CALC.fmtEur(CALC.totalLinea(l)) +
          ' (R-01)',
      );
    });
    var avisos = [];
    if (!camposOk)
      avisos.push({
        gravedad: 'bloquea',
        texto: 'Revisa els camps en vermell (PAX i hores): fins que no siguin correctes no es pot exportar.',
      });
    if (!cuadra)
      avisos.push({
        gravedad: 'bloquea',
        texto: "Hi ha un quadre que no coincideix (vegeu més avall): no s'exporta fins que es resolgui.",
      });
    avisos = avisos.concat(avL, avG);
    var bloquea = avisos.some(function (a) {
        return a.gravedad === 'bloquea';
      }),
      hayLineas = e.lineas.length > 0,
      nMaterial = e.lineas.filter(function (l) {
        return l.es_material;
      }).length;

    anunciaTotal(
      'Total sense IVA: ' +
        CALC.fmtEur(res.total) +
        (e.pax ? ' · ' + CALC.fmtEur(res.total_pax) + ' per comensal' : ''),
    );
    BR.kpis($('#kpis'), [
      {
        etiqueta: 'Total · sense IVA',
        valor: CALC.fmtEur(res.total),
        nota: 'cost ' + CALC.fmtEur(res.coste),
      },
      {
        etiqueta: 'Total / PAX',
        valor: e.pax ? CALC.fmtEur(res.total_pax) : '–',
        nota: e.pax ? e.pax + ' comensals' : 'sense comensals',
      },
      {
        etiqueta: 'Línies',
        valor: String(e.lineas.length),
        nota: e.lineas.length - nMaterial + ' menjar · ' + nMaterial + ' material',
      },
      {
        etiqueta: 'Avisos',
        valor: String(
          avisos.filter(function (a) {
            return a.gravedad !== 'info';
          }).length,
        ),
        alerta: bloquea,
        nota: bloquea ? 'hi ha errors' : 'cap bloqueja',
      },
    ]);

    var zonaAvisosLineas = BR.vaciar($('#avisos-lineas'));
    avisos.forEach(function (a) {
      zonaAvisosLineas.appendChild(
        BR.el('div', {
          class:
            'br-aviso br-aviso--' +
            (a.gravedad === 'bloquea' ? 'alerta' : a.gravedad === 'revisar' ? 'supuesto' : 'info'),
          text: a.texto,
        }),
      );
    });
    $('#n-lineas').textContent = e.lineas.length + (e.lineas.length === 1 ? ' línia' : ' línies');
    G.vista.refrescar(e.lineas);
    $('#tabla-lineas').classList.toggle('oculto', !hayLineas);
    if (!$('#vacio-lineas'))
      $('#tabla-lineas').parentNode.insertBefore(
        BR.el(
          'div',
          { id: 'vacio-lineas', class: 'br-vacio' },
          BR.el('strong', { text: 'Encara no hi ha cap línia' }),
          'Cerca un proveïdor i un producte a dalt, o activa «Producte manual».',
        ),
        $('#tabla-lineas'),
      );
    $('#vacio-lineas').classList.toggle('oculto', hayLineas);

    pintaResumen(res, redondeo);
    BR.pintarCuadres($('#cuadres'), cuadres);
    ['#btn-excel', '#btn-pdf', '#btn-desar', '#btn-json'].forEach(function (s) {
      $(s).disabled = !hayLineas || bloquea;
    });
    $('#btn-copia').disabled = !G.id || !hayLineas || bloquea; // «com a còpia» solo tiene sentido si ya hay uno guardado del que hacer copia
    pintaEstadoGuardado();
    BR.vaciar($('#vista-tiquet')).appendChild(TV.crear(e, res, BR.hoy()));
    $('#tarjeta-tiquet').classList.toggle('oculto', !hayLineas);

    var zonaAvisosGenerales = BR.vaciar($('#avisos-generales'));
    if (!bd)
      zonaAvisosGenerales.appendChild(
        BR.el('div', {
          class: 'br-aviso br-aviso--alerta',
          text: 'No hi ha cap tarifa carregada (falta datos/tarifa.js). Pots afegir productes manuals o carregar la tarifa a Configuració.',
        }),
      );
    if (G.ajustesRotos)
      zonaAvisosGenerales.appendChild(
        BR.el('div', {
          class: 'br-aviso br-aviso--supuesto',
          text:
            "La configuració desada (mà d'obra o benefici) no era vàlida i s'ha esborrat: es fan servir els valors per defecte (" +
            CALC.fmtGComa(CALC.MANO_OBRA_BASE) +
            ' € × ' +
            CALC.fmtGComa(CALC.MANO_OBRA_FACTOR) +
            ' i ' +
            CALC.fmtGComa(CALC.BENEFICIO * 100) +
            ' % de benefici). Revisa-ho a Configuració.',
        }),
      );
    $('#btn-add').disabled = !G.manual && !G.prod;
    var nom = e.evento || e.cliente || '';
    PASOS.pon(
      !nom ? 1 : !hayLineas ? 2 : bloquea ? 3 : 4,
      [
        nom || 'Client i esdeveniment',
        hayLineas ? '' : 'Cap línia encara',
        hayLineas ? e.lineas.length + (e.lineas.length > 1 ? ' línies' : ' línia') : 'Afegeix línies',
        bloquea ? 'Hi ha errors per resoldre' : hayLineas ? 'Llest per exportar' : 'Falta afegir línies',
      ],
      [1, 2, 3, 4],
    );
    PASOS.titulo(nom || "Generador d'escandalls");
  }
  var TITULOS_PASO = ['#t-evento', '#t-prod', '#t-lin', '#t-res']; // el título de cada tarjeta, en el orden de los 4 pasos
  PASOS.alClicar(function (n) {
    var titulo = document.querySelector(TITULOS_PASO[n - 1]);
    if (titulo) titulo.scrollIntoView({ block: 'start' });
  });

  // E-01 · la nota del redondeo va al pie del resumen, pegada a los importes de los que habla (antes era un aviso fijo encima de las líneas)
  function pintaResumen(res, redondeo) {
    var pct = CALC.fijo(res.beneficio * 100, 0) + '%';
    var filas = [
      ['Subtotal menjar', res.subtotal_comida, '', 'Suma de les línies de menjar'],
      ['Subtotal material', res.subtotal_material, '', 'Suma de les línies de material'],
      [
        "Mà d'obra",
        res.importe_mano_obra,
        '',
        CALC.fmtGComa(res.horas_mano_obra) +
          ' h × ' +
          CALC.fijo(res.tarifa_mano_obra, 4).replace('.', ',') +
          ' €/h = ' +
          CALC.fmtEur(res.importe_mano_obra) +
          ' (R-02)',
      ],
      ['COST', res.coste, 'sub', "Menjar + material + mà d'obra (R-03)"],
      ['Benefici (' + pct + ')', res.beneficio_importe, '', 'Cost × ' + pct + ' (R-04)'],
      [
        'TOTAL · SENSE IVA',
        res.total,
        'tot',
        'Cost × (1 + ' + pct + ') = ' + CALC.fmtEur(res.total) + ' (R-04)',
      ],
      [
        'Total / PAX',
        res.pax ? res.total_pax : null,
        'mut',
        res.pax
          ? CALC.fmtEur(res.total) + ' ÷ ' + res.pax + ' comensals (R-05)'
          : 'Sense comensals no es calcula',
      ],
    ];
    var tb = BR.el('tbody');
    filas.forEach(function (f) {
      tb.appendChild(
        BR.el(
          'tr',
          { class: f[2] },
          BR.el('td', { text: f[0] }),
          BR.el('td', {
            class: 'num br-celda-traza',
            title: f[3],
            text: f[1] === null ? '–' : CALC.fmtEur(f[1]),
          }),
        ),
      );
    });
    BR.vaciar($('#resum')).appendChild(
      BR.el('table', { class: 'tabla-resum', 'aria-label': "Resum de l'escandall" }, tb),
    );
    if (redondeo) $('#resum').appendChild(BR.el('p', { class: 'mut nota-resum', text: redondeo }));
  }

  // R-24 · Pone en uso una tarifa (la de la carpeta, o la propia guardada en el navegador) y limpia la selección en curso
  function usarTarifa(datos, guardada) {
    G.datos = datos;
    G.guardada = !!guardada;
    G.bd = datos ? TARIFA.crearBD(datos) : null;
    G.prov = null;
    G.grupo = null;
    $('#in-prov').value = '';
    limpiarProducto(true);
    refrescar();
  }

  /* ---------- Búsqueda de proveedor y producto ---------- */
  var despProv,
    despProd,
    PLACEHOLDER_PROD = 'Escriu el producte (o tria abans un proveïdor)';
  function buscarProveedores() {
    var t = $('#in-prov').value;
    if (G.prov && t !== G.prov.nombre) {
      G.prov = null;
      limpiarProducto(true);
    }
    if (G.grupo && !t.trim()) {
      mostrarOfertas(G.grupo, '');
      return;
    }
    if (!G.bd) {
      despProv.cerrar();
      return;
    }
    if (despProv.corto(t)) return; // E-03
    if (G.grupo) {
      mostrarOfertas(G.grupo, t);
      return;
    }
    var r = G.bd.buscarProveedores(t, 25);
    despProv.mostrar(
      r.map(function (p) {
        return {
          izq: p.proveedor.trim(),
          dcha: p.n_productos + ' prod.',
          valor: { cod: p.cod_proveedor, nombre: p.proveedor.trim() },
        };
      }),
      r.length + ' resultats',
      'Sense resultats',
    );
  }
  // R-26 · Producto primero: los proveedores que tienen el producto elegido, del más barato al más caro (la lista ya viene ordenada)
  function textoPrecio(o) {
    return o.precio > 0 ? CALC.fmt3Coma(o.precio) + ' €/' + o.um.toLowerCase() : 'sense preu';
  }
  function mostrarOfertas(g, filtro) {
    var q = TARIFA.normalizar(filtro || ''),
      visibles = g.ofertas.filter(function (o) {
        return !q || TARIFA.normalizar(o.proveedor).indexOf(q) > -1;
      });
    despProv.mostrar(
      visibles.map(function (o) {
        return {
          izq: o.proveedor.trim(),
          dcha: textoPrecio(o),
          aviso: !(o.precio > 0),
          valor: { oferta: o },
        };
      }),
      g.ofertas.length + ' proveïdors tenen «' + g.articulo.trim() + '» · del més barat al més car',
      'Cap proveïdor coincideix',
    );
  }
  function elegirGrupo(g) {
    $('#in-prod').value = g.articulo.trim();
    if (g.ofertas.length === 1) {
      elegirOferta(g.ofertas[0]);
      return;
    }
    G.prov = null;
    $('#in-prov').value = '';
    limpiarProducto(false);
    G.grupo = g;
    $('#info-sel').textContent = 'Tria el proveïdor de «' + g.articulo.trim() + '».';
    $('#in-prov').focus();
    mostrarOfertas(g, '');
  }
  function elegirOferta(o) {
    G.grupo = null;
    G.prov = { cod: o.cod_proveedor, nombre: o.proveedor.trim() };
    $('#in-prov').value = G.prov.nombre;
    elegirProducto(o);
  }
  function elegirProveedor(v) {
    if (v.oferta) {
      elegirOferta(v.oferta);
      return;
    }
    G.grupo = null;
    G.prov = v;
    $('#in-prov').value = v.nombre;
    var p = $('#in-prod');
    p.disabled = false;
    p.placeholder = 'Escriu per buscar…';
    p.value = '';
    limpiarProducto(false);
    p.focus();
  }
  function buscarProductos() {
    var t = $('#in-prod').value;
    if (G.manual) {
      $('#chk-material').checked = t.trim() ? TIQ.sugerirMaterial(t) : false;
      return;
    }
    if (G.prod && t.trim() !== G.prod.articulo.trim()) limpiarProducto(false);
    G.grupo = null;
    if (!G.bd) {
      despProd.cerrar();
      return;
    }
    if (despProd.corto(t)) return; // E-03
    if (!G.prov) {
      var gr = G.bd.buscarArticulos(t, 40);
      despProd.mostrar(
        gr.map(function (g) {
          var o = g.ofertas[0],
            n = g.ofertas.length;
          return {
            izq: g.articulo.trim(),
            dcha:
              n === 1
                ? textoPrecio(o) + ' · ' + o.proveedor.trim().slice(0, 22)
                : n + ' proveïdors · des de ' + textoPrecio(o),
            aviso: !(o.precio > 0),
            valor: { grupo: g },
          };
        }),
        gr.length + ' resultats a tota la tarifa',
        'Sense resultats',
      );
      return;
    }
    var r = G.bd.buscarProductos(G.prov.cod, t, 40);
    despProd.mostrar(
      r.map(function (p) {
        return { izq: p.articulo.trim(), dcha: textoPrecio(p), aviso: !(p.precio > 0), valor: p };
      }),
      r.length + ' resultats · ' + G.prov.nombre,
      'Sense resultats',
    );
  }
  function elegirResultadoProd(v) {
    if (v.grupo) elegirGrupo(v.grupo);
    else elegirProducto(v);
  }
  function elegirProducto(p) {
    G.prod = p;
    $('#in-prod').value = p.articulo.trim();
    configurarUnidad(p.um);
    $('#chk-material').checked = TIQ.sugerirMaterial(p.articulo);
    $('#info-sel').textContent =
      'Tarifa: ' +
      (p.precio > 0 ? CALC.fmt3Coma(p.precio) + ' €/' + p.um.toLowerCase() : 'sense preu (0 €)') +
      (p.fecha_desde ? ' · des del ' + CALC.fechaEs(p.fecha_desde) : '') +
      ' · ' +
      p.proveedor.trim();
    $('#btn-add').disabled = false;
    $('#in-cant').value = '';
    $('#in-cant').focus();
  }
  function configurarUnidad(um) {
    var ops = UNI.opcionesPara(um),
      sel = $('#sel-unidad');
    BR.vaciar(sel);
    if (ops.length) {
      ops.forEach(function (o) {
        sel.appendChild(BR.el('option', { value: o.etiqueta, text: o.etiqueta }));
      });
      sel.value = UNI.predeterminadaPara(um).etiqueta;
    }
    sel.classList.toggle('oculto', !ops.length);
    $('#lbl-um').classList.toggle('oculto', !!ops.length);
    $('#lbl-um').textContent = (um || '').trim().toLowerCase();
    pintaPrecioUnidad();
  }
  function precioActual() {
    if (!G.prod) return 0;
    var o = UNI.porEtiqueta(G.prod.um, $('#sel-unidad').value);
    return o ? UNI.precio(o, G.prod.precio) : G.prod.precio;
  }
  function pintaPrecioUnidad() {
    // el precio resultante de la unidad elegida va en la etiqueta de Quantitat
    var o = G.prod && UNI.porEtiqueta(G.prod.um, $('#sel-unidad').value);
    $('#lbl-cant').textContent = o ? 'Quantitat · ' + CALC.fmt3Coma(precioActual()) + ' €' : 'Quantitat';
  }
  function limpiarProducto(vaciarCampo) {
    G.prod = null;
    if (vaciarCampo) {
      G.grupo = null;
      $('#in-prod').value = '';
      $('#in-prod').disabled = !G.manual && !G.bd;
      $('#in-prod').placeholder = G.manual ? 'Ex. Bocata de pernil' : PLACEHOLDER_PROD;
    }
    $('#sel-unidad').classList.add('oculto');
    $('#lbl-um').classList.remove('oculto');
    $('#lbl-um').textContent = '';
    $('#lbl-cant').textContent = 'Quantitat';
    $('#chk-material').checked = false;
    $('#info-sel').textContent = '';
    $('#btn-add').disabled = !G.manual;
  }
  function alternarManual() {
    G.manual = $('#sw-manual').checked;
    despProv.cerrar();
    despProd.cerrar();
    $('#in-cant').value = '';
    $('#in-preu').value = '';
    $('#in-prod').value = '';
    [
      ['#in-cant', '#err-cant'],
      ['#in-preu', '#err-preu'],
      ['#in-prod', '#err-prod'],
    ].forEach(function (p) {
      marcarInvalido($(p[0]), '', $(p[1]));
    }); // E-04 · un error de antes no se queda al cambiar de modo
    $('#caja-prov').classList.toggle('oculto', G.manual);
    $('#caja-preu').classList.toggle('oculto', !G.manual);
    $('#lbl-prod').textContent = G.manual ? 'Nom del producte' : 'Producte';
    G.prov = null;
    $('#in-prov').value = '';
    limpiarProducto(true);
    $('#in-prod').disabled = !G.manual && !G.bd;
    $('#btn-add').disabled = !G.manual;
  }

  /* ---------- Añadir línea (R-01 el total; R-15 cantidad y precio manual mayores que 0) ---------- */
  function marcarInvalido(input, msg, errEl) {
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (errEl) {
      errEl.textContent = msg || '';
      errEl.classList.toggle('oculto', !msg);
    }
    if (msg) input.focus();
  }
  function anadir() {
    if (G.esc.lineas.length >= LIM.MAX_LINEAS) {
      BR.toast('Un pressupost no pot tenir més de ' + LIM.MAX_LINEAS + ' línies.', 'alerta');
      return;
    }
    var cant = CALC.positivo($('#in-cant').value);
    if (cant !== null && cant > LIM.MAX_CANTIDAD) {
      marcarInvalido(
        $('#in-cant'),
        'Massa gran (màxim ' + LIM.miles(LIM.MAX_CANTIDAD) + ').',
        $('#err-cant'),
      );
      return;
    }
    if (cant === null) {
      marcarInvalido($('#in-cant'), 'La quantitat ha de ser un número més gran que 0.', $('#err-cant'));
      return;
    }
    marcarInvalido($('#in-cant'), '', $('#err-cant'));
    var linea;
    if (G.manual) {
      var nom = LIM.texto($('#in-prod').value, LIM.MAX_DESCRIPCION).texto,
        precio = CALC.positivo($('#in-preu').value);
      if (!nom) {
        marcarInvalido($('#in-prod'), 'Escriu el nom del producte.', $('#err-prod'));
        return;
      }
      marcarInvalido($('#in-prod'), '', $('#err-prod'));
      if (precio === null || precio > LIM.MAX_PRECIO_LINEA) {
        marcarInvalido(
          $('#in-preu'),
          precio === null
            ? 'El preu ha de ser més gran que 0.'
            : 'Massa gran (màxim ' + LIM.miles(LIM.MAX_PRECIO_LINEA) + ').',
          $('#err-preu'),
        );
        return;
      }
      marcarInvalido($('#in-preu'), '', $('#err-preu'));
      linea = {
        descripcion: nom,
        cantidad: cant,
        precio_unitario: precio,
        um: '',
        es_material: $('#chk-material').checked,
        cod_proveedor: '',
        cod_articulo: '',
        nombre_tiquet: '',
        visible_tiquet: true,
      };
      $('#in-prod').value = '';
      $('#in-preu').value = '';
      $('#chk-material').checked = false;
    } else {
      if (!G.prod) return;
      var o = UNI.porEtiqueta(G.prod.um, $('#sel-unidad').value);
      linea = {
        descripcion: G.prod.articulo.trim(),
        cantidad: cant,
        precio_unitario: precioActual(),
        um: o ? o.um : G.prod.um.trim(),
        es_material: $('#chk-material').checked,
        cod_proveedor: G.prod.cod_proveedor,
        cod_articulo: G.prod.cod_articulo,
        nombre_tiquet: '',
        visible_tiquet: true,
      };
      $('#in-prod').value = '';
      limpiarProducto(false);
    }
    $('#in-cant').value = '';
    G.esc.lineas.push(preparar(linea));
    cambio();
    $('#in-prod').focus();
  }

  /* ---------- Guardar, abrir, exportar ---------- */
  // R-46 · SOLO «Desa» y «Desa com a còpia» escriben en el historial (la versión anterior también lo hacía al generar Excel o PDF; se quitó a propósito).
  // «Desa» actualiza el presupuesto del historial con el que se trabaja (G.id); «com a còpia» crea otro y pasa a trabajar con ese.
  function desar(comoCopia) {
    var idPrevio = G.id,
      item = HIST.guardar(G.esc, comoCopia ? null : idPrevio);
    if (!item) {
      BR.toast(
        "No s'ha desat a l'historial: " + HIST.motivo + ' Descarrega el fitxer (.json) si el vols guardar.',
        'alerta',
      );
      return null;
    }
    G.id = item.id;
    G.sucio = false;
    refrescar();
    BR.toast(GUARD.mensajeDesar(item, idPrevio, comoCopia));
    return item;
  }
  // R-47 · el chip de la cabecera: «Canvis sense desar» (ambre), «Desat a l'historial» (gris) o nada
  var TEXTO_ESTADO = { pendiente: 'Canvis sense desar', desat: "Desat a l'historial", '': '' };
  function pintaEstadoGuardado() {
    var est = GUARD.estado(G.sucio, G.esc.lineas.length, G.id),
      chip = $('#chip-pendent');
    chip.textContent = TEXTO_ESTADO[est];
    chip.classList.toggle('oculto', !est);
    chip.classList.toggle('chip--aviso', est === 'pendiente');
    chip.classList.toggle('chip--neutro', est !== 'pendiente');
  }
  function hayPendiente() {
    return GUARD.hayPendiente(G.sucio, G.esc.lineas.length);
  }
  function nombreBase() {
    return EXC.nombreFichero(G.esc, new Date()).replace(/\.xlsx$/, '');
  }
  function cargar(esc, avisos, id) {
    // id = el del historial si se abre desde ahí; si viene de un archivo, null (R-46)
    var antes = G.esc,
      sucioAntes = G.sucio,
      idAntes = G.id;
    try {
      G.esc = esc;
      G.id = id || null;
      esc.lineas.forEach(preparar);
      ponerCampos(esc);
      G.sucio = false;
      refrescar();
    } catch (e) {
      // lo que había se queda como estaba: no se pierde el trabajo por un archivo raro
      G.esc = antes;
      G.sucio = sucioAntes;
      G.id = idAntes;
      ponerCampos(antes);
      refrescar();
      BR.toast(
        "No s'ha pogut obrir el pressupost (el fitxer té dades que no es poden mostrar). Es manté el que tenies.",
        'alerta',
      );
      return;
    }
    BR.toast(
      'Pressupost obert: ' +
        ([esc.cliente, esc.evento].filter(Boolean).join(' · ') || '(sense nom)') +
        '.' +
        (avisos && avisos.length
          ? ' ⚠ ' +
            avisos.slice(0, 3).join(' ') +
            (avisos.length > 3 ? ' (+' + (avisos.length - 3) + ' avisos més)' : '')
          : ''),
    );
  }
  function cargarSeguro(esc, avisos, id) {
    // R-47 · si hay cambios sin guardar, se pregunta antes de pisarlos
    if (hayPendiente())
      DLG.confirmar(
        'Pressupost sense desar',
        "El pressupost actual té canvis sense desar. Si n'obres un altre es perdran.",
        "Obre'l igualment",
        function () {
          cargar(esc, avisos, id);
        },
      );
    else cargar(esc, avisos, id);
  }

  $('#btn-excel').addEventListener('click', function () {
    try {
      var res = CALC.calcular(G.esc, AJ.opciones());
      var hoja = EXC.hoja(G.esc, res, null);
      BR.descargar(new Blob([XLSXW.crear(hoja)], { type: XLSX_MIME }), EXC.nombreFichero(G.esc, new Date()));
      BR.toast('Excel intern generat. Mira a la carpeta Baixades.' + GUARD.avisoExportar(hayPendiente())); // no se archiva (R-46)
    } catch (err) {
      BR.toast("No s'ha pogut generar l'Excel: " + err.message, 'alerta');
    }
  });
  $('#btn-pdf').addEventListener('click', function () {
    // no se archiva (R-46)
    if (hayPendiente()) BR.toast('Imprimint el tiquet.' + GUARD.avisoExportar(true));
    var titol = document.title;
    document.title = nombreBase(); // el navegador propone este nombre al guardar el PDF
    window.addEventListener(
      'afterprint',
      function () {
        document.title = titol;
      },
      { once: true },
    );
    window.print();
  });
  $('#btn-desar').addEventListener('click', function () {
    desar(false);
  });
  $('#btn-copia').addEventListener('click', function () {
    desar(true);
  });
  $('#btn-json').addEventListener('click', function () {
    BR.descargar(
      JSON.stringify(ALM.aDict(G.esc, HIST.ahoraIso()), null, 2),
      ALM.nombreSeguro([G.esc.cliente, G.esc.evento].filter(Boolean).join(' - ') || 'Escandall') +
        ' ' +
        HIST.ahoraIso().replace(/[-:T]/g, '').slice(0, 13) +
        '.json',
      'application/json',
    ); // descargar el .json no es «Desa»: el historial no cambia, así que el aviso de cambios sin guardar sigue (R-47)
  });
  $('#btn-fitxer').addEventListener('click', function () {
    BR.elegirArchivos(['.json'], false)
      .then(function (fs) {
        if (fs[0].size > LIM.MAX_BYTES_JSON)
          throw new Error(
            'El fitxer és massa gran per ser un pressupost (màxim ' + (LIM.MAX_BYTES_JSON >> 20) + ' MB).',
          );
        return fs[0].text();
      })
      .then(function (t) {
        var avisos = [];
        cargarSeguro(ALM.desdeTexto(t, avisos), avisos);
      })
      .catch(function (e) {
        BR.toast("No s'ha pogut obrir el pressupost: " + LIM.traduce(e), 'alerta');
      });
  });
  $('#btn-historial').addEventListener('click', function () {
    DLG.historial(cargarSeguro, function () {
      // si se elimina del historial el que está en pantalla, deja de constar como guardado
      if (
        G.id &&
        !HIST.listar().some(function (x) {
          return x.id === G.id;
        })
      ) {
        G.id = null;
        refrescar();
      }
    });
  });
  $('#btn-config').addEventListener('click', function () {
    DLG.configuracion({
      bd: function () {
        return G.bd;
      },
      alGuardar: function () {
        G.ajustesRotos = false;
        refrescar();
        BR.toast('Configuració desada.');
      },
      datos: function () {
        return G.datos;
      },
      esGuardada: function () {
        return G.guardada;
      },
      alNuevaTarifa: function (datos) {
        var limpia = TARIFA.sanear(datos);
        return TARIFA_ALM.guardar(limpia).then(function (ok) {
          usarTarifa(limpia, ok);
          return ok;
        });
      },
      alRestaurar: function () {
        return TARIFA_ALM.borrar().then(function () {
          usarTarifa(window.TARIFA_DATOS || null, false);
        });
      },
    });
  });
  $('#btn-buida').addEventListener('click', function () {
    DLG.confirmar(
      'Buida-ho tot',
      "S'esborraran les dades de l'esdeveniment i totes les línies de la pantalla. L'historial no es toca.",
      'Buida-ho',
      function () {
        G.esc = nuevo();
        ponerCampos(G.esc);
        $('#in-cant').value = '';
        limpiarProducto(false);
        G.sucio = false;
        G.id = null;
        refrescar();
      },
    );
  });
  window.addEventListener('beforeunload', function (ev) {
    if (hayPendiente()) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  }); // R-47 · no perder un presupuesto por cerrar la pestaña

  /* ---------- Arranque ---------- */
  ['#in-cliente', '#in-evento', '#in-fecha', '#in-pax', '#in-horas'].forEach(function (s) {
    $(s).addEventListener('input', cambio);
  });
  despProv = BUSCADOR.crear($('#in-prov'), $('#lista-prov'), elegirProveedor);
  despProd = BUSCADOR.crear($('#in-prod'), $('#lista-prod'), elegirResultadoProd);
  $('#in-prov').addEventListener('input', buscarProveedores);
  $('#in-prov').addEventListener('focus', function () {
    this.select();
    if (G.grupo) mostrarOfertas(G.grupo, '');
  });
  $('#in-prod').addEventListener('input', buscarProductos);
  $('#in-prod').addEventListener('focus', function () {
    if (G.prod) this.select();
  });
  $('#sw-manual').addEventListener('change', alternarManual);
  $('#sel-unidad').addEventListener('change', pintaPrecioUnidad);
  $('#btn-add').addEventListener('click', anadir);
  $('#in-cant').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (!$('#btn-add').disabled) anadir();
    }
  });
  anunciaTotal = ANUNCIAR.crear($('#anunci-total'), 600);
  G.vista = BR.tabla($('#tabla-lineas'), COLUMNAS, []);
  try {
    if (window.TARIFA_DATOS) {
      if (!TARIFA.validar(window.TARIFA_DATOS)) throw new Error('el format no és el esperat');
      G.datos = TARIFA.sanear(window.TARIFA_DATOS);
      G.bd = TARIFA.crearBD(G.datos);
    }
  } catch (e) {
    BR.toast("La tarifa no s'ha pogut llegir: " + e.message, 'alerta');
  }
  var descartados = HIST.limpiar(); // lo guardado que ya no sirve se quita (y se dice); lo bueno no se toca
  if (descartados)
    BR.toast(
      "S'han descartat " +
        descartados +
        (descartados === 1 ? ' element' : ' elements') +
        " de l'historial que no eren vàlids. La resta es manté.",
      'alerta',
    );
  G.ajustesRotos = AJ.revisar(); // X-02 · lo guardado en Configuració que no vale se borra y se avisa (aquí y en refrescar); la app arranca con los valores de fábrica
  if (G.ajustesRotos)
    BR.toast(
      "La configuració desada no era vàlida i s'ha esborrat. Es fan servir els valors per defecte.",
      'alerta',
    );
  $('#in-prod').disabled = !G.bd;
  $('#in-prod').placeholder = PLACEHOLDER_PROD;
  // R-24 · Si l'usuari va carregar una tarifa pròpia, substitueix la de la carpeta
  TARIFA_ALM.leer().then(function (d) {
    if (d === false) {
      TARIFA_ALM.borrar();
      BR.toast(
        "La tarifa desada en aquest navegador no és vàlida i s'ha descartat: es fa servir la de la carpeta.",
        'alerta',
      );
      return;
    }
    if (!d) return;
    try {
      usarTarifa(d, true);
      BR.toast('Tarifa pròpia carregada: ' + d.meta.origen + '.');
    } catch (e) {
      BR.toast("La tarifa desada no s'ha pogut llegir: " + e.message, 'alerta');
    }
  });
  $('#fecha').textContent = BR.hoy();
  refrescar();
})();
