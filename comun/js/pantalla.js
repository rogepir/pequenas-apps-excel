/**
 * Kit.pantalla — piezas de interfaz comunes: crear elementos sin innerHTML, formatear cifras,
 * descargar archivos, arrastrar y soltar, y recordar datos en el navegador.
 */
(function (raiz) {
  'use strict';

  const MAX_GUARDADO = 400000; // letras de JSON por app: suficiente para un presupuesto o una rotación

  const porId = (id) => document.getElementById(id);

  /** Crea un elemento con clase y texto. El texto siempre va como texto, nunca como HTML. */
  function crear(etiqueta, clase, texto) {
    const elemento = document.createElement(etiqueta);
    if (clase) elemento.className = clase;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  /** Vacía un contenedor y le pone los hijos dados. */
  function rellenar(contenedor, hijos) {
    contenedor.replaceChildren(...hijos);
  }

  const formato = {
    euros: new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }),
    euros3: new Intl.NumberFormat('es-ES', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
      useGrouping: 'always',
    }),
    numero: new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3, useGrouping: 'always' }),
  };

  /** Nombre de archivo seguro: sin caracteres prohibidos ni rutas, como mucho 80 letras más la extensión. */
  function nombreArchivo(base, extension) {
    const limpio = raiz.Kit.texto
      .limpiar(base)
      .replace(/[\\/:*?"<>|]+/g, '')
      .replace(/\.\.+/g, '.')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    return (limpio || 'archivo') + extension;
  }

  function descargar(blob, nombre) {
    const enlace = crear('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    setTimeout(() => {
      URL.revokeObjectURL(enlace.href);
      enlace.remove();
    }, 500);
  }

  /** Conecta un input de archivo y una zona de arrastrar a la misma función. */
  function alElegirArchivo({ input, zona }, alRecibir) {
    input.addEventListener('change', () => {
      if (input.files[0]) alRecibir(input.files[0]);
      input.value = '';
    });
    if (!zona) return;
    ['dragenter', 'dragover'].forEach((tipo) =>
      zona.addEventListener(tipo, (evento) => {
        evento.preventDefault();
        zona.classList.add('activa');
      }),
    );
    ['dragleave', 'drop'].forEach((tipo) =>
      zona.addEventListener(tipo, (evento) => {
        evento.preventDefault();
        zona.classList.remove('activa');
      }),
    );
    zona.addEventListener('drop', (evento) => {
      if (evento.dataTransfer.files[0]) alRecibir(evento.dataTransfer.files[0]);
    });
  }

  /** Lista de avisos: cada texto en un <li>. */
  function mostrarAvisos(lista, avisos) {
    rellenar(
      lista,
      avisos.map((texto) => crear('li', '', texto)),
    );
  }

  /** Guardado local con tope de tamaño. Si no cabe o el navegador no deja, no pasa nada grave. */
  const almacen = {
    guardar(clave, datos) {
      try {
        const json = JSON.stringify(datos);
        if (json.length > MAX_GUARDADO) return false;
        localStorage.setItem(clave, json);
        return true;
      } catch {
        return false;
      }
    },
    leer(clave) {
      try {
        return JSON.parse(localStorage.getItem(clave) || 'null');
      } catch {
        return null;
      }
    },
    borrar(clave) {
      try {
        localStorage.removeItem(clave);
      } catch {
        /* sin almacenamiento: nada que borrar */
      }
    },
    /** true si hay algo guardado en esa clave pero no se puede leer (JSON roto). */
    estaRoto(clave) {
      let bruto = null;
      try {
        bruto = localStorage.getItem(clave);
      } catch {
        return false; // sin almacenamiento no hay nada roto
      }
      try {
        if (bruto !== null) JSON.parse(bruto);
        return false;
      } catch {
        return true;
      }
    },
  };

  /** Frase para avisar de que unos datos guardados en el navegador no valían y se han ignorado ('' si todos valen). */
  function avisoDeDatosInvalidos(nombres) {
    return nombres.length === 0
      ? ''
      : `Los datos que este navegador tenía guardados (${nombres.join(' y ')}) estaban dañados o no eran válidos: se han ignorado.`;
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.pantalla = {
    porId,
    crear,
    rellenar,
    formato,
    nombreArchivo,
    descargar,
    alElegirArchivo,
    mostrarAvisos,
    almacen,
    avisoDeDatosInvalidos,
  };
})(typeof window !== 'undefined' ? window : globalThis);
