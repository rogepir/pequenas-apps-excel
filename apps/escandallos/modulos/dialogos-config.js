/* =====================================================================
   CONFIGURACIÓ: tarifa de mano de obra, beneficio y actualización de la tarifa de compras (R-02, R-04, R-12, R-24, R-25).
   DLG.configuracion(ctx) con ctx = {bd(), datos(), esGuardada(), alGuardar(), alNuevaTarifa(datos) -> Promise<bool guardada>, alRestaurar() -> Promise}
   ===================================================================== */
(function () {
  'use strict';

  function pct(x) {
    return CALC.fijo(x * 100, 4)
      .replace(/\.?0+$/, '')
      .replace('.', ',');
  }
  // Una sola implementación de los miles: LIM.miles (limites-reglas.js). No se usa CALC.
  function miles(n) {
    return LIM.miles(n);
  }

  DLG.configuracion = function (ctx) {
    var a = AJ.leer();
    var inBase = BR.el('input', {
      class: 'br-input',
      type: 'text',
      inputmode: 'decimal',
      id: 'cf-base',
      'aria-label': 'Preu base',
    });
    var inFactor = BR.el('input', {
      class: 'br-input',
      type: 'text',
      inputmode: 'decimal',
      id: 'cf-factor',
      'aria-label': 'Factor',
    });
    var inBen = BR.el('input', {
      class: 'br-input',
      type: 'text',
      inputmode: 'decimal',
      id: 'cf-ben',
      'aria-label': 'Benefici en per cent',
    });
    inBase.value = CALC.fmtGComa(a.base);
    inFactor.value = CALC.fmtGComa(a.factor);
    inBen.value = pct(a.beneficio);
    var tarifaHora = BR.el('div', { class: 'dialogo__total' }),
      err = BR.el('div', { class: 'campo__error oculto', role: 'alert' });
    function pintaTarifaHora() {
      tarifaHora.textContent =
        '= ' + CALC.fijo(CALC.num(inBase.value) * CALC.num(inFactor.value), 4).replace('.', ',') + ' €/hora';
    }
    inBase.addEventListener('input', pintaTarifaHora);
    inFactor.addEventListener('input', pintaTarifaHora);
    pintaTarifaHora();

    // --- Tarifa de compras (R-24, R-25): la nueva SUSTITUYE a la anterior, previa confirmación, y se conserva en este navegador ---
    var info = BR.el('div', { class: 'mut tarea-pre' }),
      estado = BR.el('div', { class: 'br-mt tarea-pre', role: 'status' });
    // E-10 · mientras se lee la tarifa (SheetJS son ~1 MB y leer un Excel grande tarda) sale un esqueleto donde va a salir el resultado; sin porcentaje, no hay barra de progreso
    var esq = BR.el(
      'div',
      { class: 'esqueleto-carga oculto', 'aria-hidden': 'true' },
      BR.el('div', { class: 'esqueleto esqueleto--titulo' }),
      BR.el('div', { class: 'esqueleto esqueleto--linea' }),
      BR.el('div', { class: 'esqueleto esqueleto--linea' }),
    );
    var btnAct = BR.el('button', {
      type: 'button',
      class: 'br-btn',
      text: "Actualitza els preus des d'un Excel…",
    });
    var btnOk = BR.el('button', {
      type: 'button',
      class: 'br-btn br-btn--primario oculto',
      text: 'Substitueix la tarifa',
    });
    var btnNo = BR.el('button', { type: 'button', class: 'br-btn oculto', text: 'Cancel·la la importació' });
    var btnDesc = BR.el('button', { type: 'button', class: 'br-btn oculto', text: 'Descarrega tarifa.js' });
    var btnOrig = BR.el('button', {
      type: 'button',
      class: 'br-btn oculto',
      text: 'Torna a la tarifa original de la carpeta',
    });
    function pintaInfo() {
      var m = ctx.bd() ? ctx.bd().meta : null;
      info.textContent = m
        ? miles(m.n_productos) +
          ' productes · ' +
          miles(m.n_proveedores) +
          ' proveïdors · ' +
          miles(m.precio_cero || 0) +
          ' sense preu (0 €)\nOrigen: ' +
          m.origen +
          ' (' +
          CALC.fechaEs((m.fecha_importacion || '').slice(0, 10), '?') +
          ') · última tarifa del llistat: ' +
          CALC.fechaEs(m.ultima_tarifa, '?') +
          '\n' +
          (ctx.esGuardada()
            ? 'Tarifa pròpia, desada en aquest navegador (substitueix la de la carpeta).'
            : 'Tarifa original de la carpeta.')
        : 'No hi ha cap tarifa carregada (falta datos/tarifa.js).';
      btnOrig.classList.toggle('oculto', !ctx.esGuardada());
    }
    pintaInfo();
    var datosNuevos = null;
    function ocultaConfirmacion() {
      btnOk.classList.add('oculto');
      btnNo.classList.add('oculto');
    }
    btnAct.addEventListener('click', function () {
      BR.elegirArchivos(['.xlsm', '.xlsx'], false)
        .then(function (fs) {
          var f = fs[0];
          btnAct.disabled = true;
          btnAct.textContent = 'Important… (pot trigar)';
          ocultaConfirmacion();
          datosNuevos = null;
          estado.className = 'br-mt tarea-pre mut';
          estado.textContent = 'Llegint ' + f.name + '…';
          esq.classList.remove('oculto');
          return new Promise(function (ok) {
            setTimeout(ok, 60);
          })
            .then(function () {
              return Promise.all([XLSX_DEMANDA.promesa(), f.arrayBuffer()]);
            })
            .then(function (cargado) {
              var imp = TARIFA.importar(cargado[0], new Uint8Array(cargado[1])); // SheetJS se carga aquí, la primera vez que se pide; el archivo se comprueba antes de abrirlo
              datosNuevos = TARIFA.aDatos(imp.res, LIM.texto(f.name, 120).texto, HIST.ahoraIso());
              if (!TARIFA.validar(datosNuevos))
                throw LIM.errorUsuario('La tarifa llegida no té el format esperat.');
              datosNuevos = TARIFA.sanear(datosNuevos);
              var c = TARIFA.compara(ctx.datos(), datosNuevos),
                m = datosNuevos.meta;
              estado.className = 'br-mt tarea-pre';
              estado.textContent =
                'Tarifa nova «' +
                m.origen +
                '»: ' +
                miles(m.n_productos) +
                ' productes · ' +
                miles(m.n_proveedores) +
                ' proveïdors · ' +
                miles(m.precio_cero) +
                ' sense preu · última tarifa del llistat: ' +
                CALC.fechaEs(m.ultima_tarifa, '?') +
                '\n' +
                "Respecte a l'actual: " +
                miles(c.precio_distinto) +
                ' preus canvien · ' +
                miles(c.nuevos) +
                ' productes nous · ' +
                miles(c.desaparecen) +
                ' desapareixen · ' +
                miles(c.iguales) +
                ' iguals.\n' +
                "Si la substitueixes, la tarifa anterior s'esborra. Els escandalls ja fets no canvien (cada línia guarda el seu preu)." +
                (imp.avisos.length
                  ? '\n⚠ Revisa això abans de substituir-la.\n' + imp.avisos.join('\n')
                  : '');
              estado.classList.add(imp.avisos.length ? 'texto-aviso' : 'texto-ok');
              btnOk.classList.remove('oculto');
              btnNo.classList.remove('oculto');
            });
        })
        .catch(function (e) {
          datosNuevos = null;
          ocultaConfirmacion();
          estado.className = 'br-mt tarea-pre texto-error';
          estado.textContent = "No s'han pogut importar les tarifes: " + LIM.traduce(e);
        })
        .then(function () {
          esq.classList.add('oculto');
          btnAct.disabled = false;
          btnAct.textContent = "Actualitza els preus des d'un Excel…";
        });
    });
    btnNo.addEventListener('click', function () {
      datosNuevos = null;
      ocultaConfirmacion();
      estado.className = 'br-mt tarea-pre mut';
      estado.textContent = 'Importació cancel·lada: es manté la tarifa actual.';
    });
    btnOk.addEventListener('click', function () {
      if (!datosNuevos) return;
      ocultaConfirmacion();
      btnOk.disabled = true;
      ctx
        .alNuevaTarifa(datosNuevos)
        .catch(function (e) {
          estado.className = 'br-mt tarea-pre texto-error';
          estado.textContent = "No s'ha pogut aplicar la tarifa: " + LIM.traduce(e);
          btnOk.disabled = false;
          return null;
        })
        .then(function (guardada) {
          if (guardada === null) return;
          pintaInfo();
          estado.className = 'br-mt tarea-pre ' + (guardada ? 'texto-ok' : 'texto-aviso');
          estado.textContent = guardada
            ? "Tarifa substituïda. Queda desada en aquest navegador: es manté en tornar a obrir l'app."
            : '⚠ Tarifa substituïda només per a aquesta sessió: el navegador no ha pogut desar-la. Descarrega tarifa.js i substitueix datos/tarifa.js per fer-la permanent.';
          btnDesc.classList.remove('oculto');
          btnOk.disabled = false;
        });
    });
    btnDesc.addEventListener('click', function () {
      if (ctx.datos()) BR.descargar(TARIFA.textoJs(ctx.datos()), 'tarifa.js', 'text/javascript');
    });
    btnOrig.addEventListener('click', function () {
      ocultaConfirmacion();
      datosNuevos = null;
      ctx.alRestaurar().then(function () {
        pintaInfo();
        estado.className = 'br-mt tarea-pre texto-ok';
        estado.textContent =
          "S'ha tornat a la tarifa original de la carpeta (la tarifa pròpia s'ha esborrat d'aquest navegador).";
      });
    });

    var cuerpo = BR.el(
      'div',
      null,
      BR.el('h3', { text: "Mà d'obra" }),
      BR.el('p', { class: 'mut', text: 'La tarifa per hora es calcula multiplicant els dos valors.' }),
      DLG.campo('Preu base (€)', inBase),
      DLG.campo('Factor', inFactor),
      tarifaHora,
      BR.el('h3', { class: 'br-mt', text: 'Benefici' }),
      BR.el('p', { class: 'mut', text: "S'aplica sobre el cost total, mà d'obra inclosa." }),
      DLG.campo('Benefici (%)', inBen),
      err,
      BR.el('h3', { class: 'br-mt', text: 'Tarifes de compra' }),
      info,
      BR.el('div', { class: 'br-acciones br-mt' }, btnAct, btnOrig),
      estado,
      esq,
      BR.el('div', { class: 'br-acciones br-mt' }, btnOk, btnNo, btnDesc),
    );

    DLG.crear('Configuració', cuerpo, [
      {
        texto: 'Restaura els valors per defecte',
        clic: function () {
          inBase.value = CALC.fmtGComa(CALC.MANO_OBRA_BASE);
          inFactor.value = CALC.fmtGComa(CALC.MANO_OBRA_FACTOR);
          inBen.value = pct(CALC.BENEFICIO);
          pintaTarifaHora();
          err.classList.add('oculto');
          return false;
        },
      },
      { texto: 'Cancel·la' },
      {
        texto: 'Desa',
        clase: 'br-btn--primario',
        clic: function () {
          var b = CALC.aNumero(inBase.value),
            f = CALC.aNumero(inFactor.value),
            p = CALC.aNumero(inBen.value),
            msg = '';
          if (b === null || f === null || !(b > 0) || !(f > 0))
            msg = 'El preu base i el factor han de ser números més grans que 0.';
          else if (b > LIM.MAX_MANO_BASE)
            msg = 'El preu base és massa gran (màxim ' + miles(LIM.MAX_MANO_BASE) + ' €).';
          else if (f > LIM.MAX_MANO_FACTOR)
            msg = 'El factor és massa gran (màxim ' + miles(LIM.MAX_MANO_FACTOR) + ').';
          else if (p === null || p < 0) msg = 'El benefici ha de ser un número i no pot ser negatiu.';
          else if (p > LIM.MAX_BENEFICIO_PCT)
            msg = 'El benefici és massa gran (màxim ' + miles(LIM.MAX_BENEFICIO_PCT) + ' %).';
          if (msg) {
            err.textContent = msg;
            err.classList.remove('oculto');
            return false;
          }
          if (!AJ.guardar(b, f, p / 100)) return false;
          ctx.alGuardar();
        },
      },
    ]);
  };
})();
