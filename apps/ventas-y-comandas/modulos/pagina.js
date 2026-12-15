/* =====================================================================
   PAGINA · utilidades comunes de las pantallas de los módulos: leer el archivo elegido, mostrar errores, descargar,
   menú «···» y fecha/hora. Todo con BR.el / textContent.
   ===================================================================== */
(function () {
  'use strict';

  var PAG = {},
    XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  PAG.hoy = function () {
    return new Date();
  };

  // Lee el Excel elegido (máx. 25 MB lo comprueba BR) -> Promise<{buf: Uint8Array, nombre}>.
  // SheetJS ya no va en el HTML: se pide aquí, la primera vez que se elige un Excel (xlsx-demanda.js), a la vez que se lee el archivo.
  // Así todo el que recibe {buf, nombre} puede usar window.XLSX. Si la librería no carga, se muestra su mensaje tal cual (no es un fallo del archivo).
  PAG.leer = function (file) {
    return Promise.all([XLSX_DEMANDA.promesa(), file.arrayBuffer()])
      .then(function (r) {
        return { buf: new Uint8Array(r[1]), nombre: file.name };
      })
      .catch(function (e) {
        throw e && e.carrega ? XIO.ExcelError(e.message) : e;
      });
  };

  // MR-01 · Cede el paso al navegador para que PINTE el «llegint…» antes del trabajo pesado (abrir y analizar el Excel es síncrono y congela la página).
  // requestAnimationFrame no corre en una pestaña oculta: el temporizador de 100 ms asegura que nunca se queda esperando.
  PAG.cede = function (valor) {
    return new Promise(function (ok) {
      var hecho = false;
      function va() {
        if (!hecho) {
          hecho = true;
          ok(valor);
        }
      }
      requestAnimationFrame(function () {
        setTimeout(va, 0);
      });
      setTimeout(va, 100);
    });
  };

  // MR-01 · Mientras se lee un Excel: la zona se apaga, el puntero del contenedor pasa a «ocupado» y salen un texto de estado y tres barras de esqueleto.
  // `centro` = el contenedor .centro-carga; `hacer` devuelve una Promise. La espera se quita SIEMPRE al acabar, también si la lectura falla.
  // Devuelve null SOLO si ya hay una lectura en marcha (así el segundo archivo no entra). Sin contenedor no hay espera que pintar, pero el archivo se lee
  // igual: si aquí se devolviera null, PAG.zona lo tomaría por «ya hay una lectura en marcha» y se comería el archivo del usuario sin decir nada.
  PAG.conEspera = function (centro, hacer) {
    if (!centro) return PAG.cede().then(hacer);
    if (centro.classList.contains('ocupada')) return null;
    var zona = centro.querySelector('.drop'),
      cuerpo = centro.querySelector('.tarjeta__cuerpo') || centro;
    var esq = BR.el(
      'div',
      { class: 'esqueleto-carga' },
      BR.el('p', { class: 'mut', role: 'status', text: 'Llegint el fitxer…' }),
      BR.el('div', { class: 'esqueleto esqueleto--titulo' }),
      BR.el('div', { class: 'esqueleto esqueleto--linea' }),
      BR.el('div', { class: 'esqueleto esqueleto--linea' }),
      BR.el('div', { class: 'esqueleto esqueleto--linea' }),
    );
    centro.classList.add('ocupada');
    centro.setAttribute('aria-busy', 'true');
    if (zona) zona.setAttribute('aria-disabled', 'true');
    cuerpo.appendChild(esq);
    function fin() {
      centro.classList.remove('ocupada');
      centro.removeAttribute('aria-busy');
      if (zona) zona.removeAttribute('aria-disabled');
      esq.remove();
    }
    return PAG.cede()
      .then(hacer)
      .then(
        function (v) {
          fin();
          return v;
        },
        function (e) {
          fin();
          throw e;
        },
      );
  };
  // Con la zona apagada (pointer-events: none) un archivo soltado encima caería en la página y el navegador lo abriría: mientras se lee, se ignora.
  ['dragover', 'drop'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (document.querySelector('.centro-carga.ocupada')) e.preventDefault();
    });
  });

  // Zona para soltar archivos. procesa({buf, nombre}) devuelve una Promise; los ExcelError y demás se muestran en `error`.
  PAG.zona = function (zona, error, extensiones, procesa) {
    var centro = zona.closest('.centro-carga');
    BR.zonaArchivos(zona, extensiones, function (files) {
      var f = files[0];
      if (!f) return;
      var tarea = PAG.conEspera(centro, function () {
        return PAG.leer(f).then(PAG.cede).then(procesa);
      });
      if (!tarea) return; // ya hay un archivo leyéndose
      PAG.muestraError(error, '');
      tarea.catch(function (e) {
        PAG.muestraError(
          error,
          e && e.name === 'ExcelError'
            ? e.message
            : 'Error inesperat en processar el fitxer.\n\n' + (e && e.message),
        );
      });
    });
  };
  PAG.muestraError = function (el, msg) {
    el.textContent = msg || '';
    el.classList.toggle('oculto', !msg);
  };

  PAG.descarga = function (bytes, nombre, tipo) {
    BR.descargar(new Blob([bytes], { type: tipo || XLSX_MIME }), nombre);
  };

  // MR-07.1 · El «⋯» ya no es un carácter (se veía distinto según la fuente del PC): es un icono SVG como los demás. iconos.js (motor, compartido) no trae uno de
  // tres puntos, así que se registra aquí, en la tabla pública BR.ICONOS, con el mismo trazo y la misma rejilla de 24. Hereda el color del botón (currentColor).
  BR.ICONOS.puntos = [
    'M4.5 12 a1.25 1.25 0 1 0 2.5 0 a1.25 1.25 0 1 0 -2.5 0',
    'M10.75 12 a1.25 1.25 0 1 0 2.5 0 a1.25 1.25 0 1 0 -2.5 0',
    'M17 12 a1.25 1.25 0 1 0 2.5 0 a1.25 1.25 0 1 0 -2.5 0',
  ];

  // Menú «···» con opciones [{texto, clic}] o '-' para separar.
  // MR-04 · Teclado de un menú de verdad: se abre con Enter, Espacio o ↓/↑; las flechas (y Inicio/Fin) recorren las opciones con UNA sola parada de Tab (tabindex -1);
  // Escape lo cierra y devuelve el foco al botón; Tab lo cierra y sigue. El listener del documento (clic fuera) existe SOLO mientras el menú está abierto.
  PAG.menu = function (opciones) {
    var cont = BR.el('div', { class: 'menu-opciones' }),
      btn = BR.el('button', {
        type: 'button',
        class: 'br-btn',
        'aria-label': 'Més opcions',
        'aria-haspopup': 'true',
        'aria-expanded': 'false',
      });
    var lista = BR.el('div', { class: 'menu-opciones__lista oculto', role: 'menu' }),
      items = [];
    function abierto() {
      return !lista.classList.contains('oculto');
    }
    function fuera(ev) {
      if (!cont.contains(ev.target)) cierra(false);
    }
    function cierra(devuelveFoco) {
      if (!abierto()) return;
      lista.classList.add('oculto');
      btn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('click', fuera);
      if (devuelveFoco) btn.focus();
    }
    function abre(ultimo) {
      lista.classList.remove('oculto');
      btn.setAttribute('aria-expanded', 'true');
      document.addEventListener('click', fuera);
      var i = ultimo ? items.length - 1 : 0;
      if (items[i]) items[i].focus();
    }
    opciones.forEach(function (o) {
      if (o === '-') {
        lista.appendChild(BR.el('hr'));
        return;
      }
      var b = BR.el('button', { type: 'button', role: 'menuitem', tabindex: '-1', text: o.texto });
      b.addEventListener('click', function () {
        cierra(true);
        o.clic();
      });
      items.push(b);
      lista.appendChild(b);
    });
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (abierto()) cierra(true);
      else abre(false);
    });
    cont.addEventListener('keydown', function (ev) {
      var k = ev.key,
        i = items.indexOf(document.activeElement);
      if (!abierto()) {
        if (k === 'ArrowDown' || k === 'ArrowUp') {
          ev.preventDefault();
          abre(k === 'ArrowUp');
        }
        return;
      }
      if (k === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        cierra(true);
      } else if (k === 'ArrowDown') {
        ev.preventDefault();
        items[(i + 1) % items.length].focus();
      } else if (k === 'ArrowUp') {
        ev.preventDefault();
        items[(i <= 0 ? items.length : i) - 1].focus();
      } else if (k === 'Home') {
        ev.preventDefault();
        items[0].focus();
      } else if (k === 'End') {
        ev.preventDefault();
        items[items.length - 1].focus();
      } else if (k === 'Tab') cierra(false);
    });
    cont.addEventListener('focusout', function (ev) {
      if (abierto() && !cont.contains(ev.relatedTarget)) cierra(false);
    });
    btn.appendChild(BR.icono('puntos')); // (el aria-label «Més opcions» ya nombra el botón: el icono es aria-hidden)
    cont.appendChild(btn);
    cont.appendChild(lista);
    return cont;
  };

  PAG.boto = function (texto, clase, clic) {
    var b = BR.el('button', { type: 'button', class: 'br-btn ' + (clase || ''), text: texto });
    b.addEventListener('click', clic);
    return b;
  };
  PAG.pintaAvisos = function (cont, lista) {
    // lista = [{gravedad: 'alerta'|'supuesto'|'info'|'ok', texto}]
    BR.vaciar(cont);
    lista.forEach(function (a) {
      cont.appendChild(
        BR.el(
          'div',
          Object.assign(
            { class: 'br-aviso br-aviso--' + a.gravedad + ' tarea-pre', text: a.texto },
            a.gravedad === 'alerta' ? { role: 'alert' } : {},
          ),
        ),
      );
    }); // MR-02 · la alerta se anuncia ya (más urgente que el polite del contenedor)
  };
  PAG.nuevoFichero = function (alConfirmar) {
    DLG.confirmar(
      'Carregar un fitxer nou',
      'Segur que vols carregar un fitxer nou?\n\nEs perdran les dades actuals.',
      "Carrega'n un de nou",
      alConfirmar,
    );
  };

  // Archiva en el historial y avisa si no se ha podido (el informe ya está descargado: no se pierde)
  PAG.archiva = function (o) {
    return ALMACEN.hist
      .registra(o)
      .then(function (f) {
        BR.toast(
          'Informe desat' +
            (o.copia && !f.copia
              ? " (sense còpia a l'historial: el navegador no l'ha pogut guardar)"
              : " a l'historial") +
            '.',
        );
        return f;
      })
      .catch(function (e) {
        BR.toast("No s'ha pogut afegir a l'historial: " + e.message, 'alerta');
        return null;
      });
  };

  // Los avisos que lanza el motor al elegir o soltar un archivo (js/brigada.js, compartido: no se toca) salen en castellano.
  // Todos pasan por BR.toast: se envuelve aquí para que la persona los lea en catalán (LIM.traduce, limites-reglas.js). El resto de avisos pasa igual.
  var toastMotor = BR.toast;
  BR.toast = function (msg, tipo) {
    return toastMotor(typeof msg === 'string' ? LIM.traduce(msg) : msg, tipo);
  };

  window.PAG = PAG;
})();
