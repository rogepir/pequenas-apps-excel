/**
 * App.pantalla.formulario — un grupo de campos con semáforo junto a cada uno (M-01).
 * Se le da una especificación (App.especificacion) y pinta solo esos campos, en ese orden. Cada vez que se
 * escribe, vuelve a comprobar todos con App.armado.evaluar: la comprobación vive en el núcleo, aquí solo se pinta
 * (cada campo, con App.pantalla.formularioCampo).
 * Para el lector de pantalla, cada campo apunta a su frase de estado (aria-describedby) y, al terminar de
 * escribir en uno, un aviso con role="status" dice cómo ha quedado; mientras se escribe no se anuncia nada.
 * Un campo rellenado por la lectura de un documento (`leer`) lleva la marca «leído del documento» hasta que la
 * persona lo cambia, y puede llevar una nota que lo deja en ámbar aunque su valor pase la comprobación, y el
 * origen del dato: el recorte de la foto de donde salió y una frase que dice de qué documento (`ponerOrigenes`).
 */
(function (raiz) {
  'use strict';

  const { crear } = raiz.Kit.pantalla;
  const { ESTADO } = raiz.App.constantes;
  const { especificacion, armado, campos } = raiz.App;
  const { formularioCampo } = raiz.App.pantalla;

  /** Deja en `rejilla` exactamente estos nodos y en este orden, sin tocar (ni quitar el foco a) los que ya están bien. */
  function sincronizar(rejilla, deseados) {
    for (const nodo of [...rejilla.children]) if (!deseados.includes(nodo)) nodo.remove();
    deseados.forEach((nodo, posicion) => {
      if (rejilla.children[posicion] !== nodo) rejilla.insertBefore(nodo, rejilla.children[posicion] ?? null);
    });
  }

  class Formulario {
    /**
     * @param {{prefijo: string, destino: HTMLElement, agrupar?: boolean, hoy: () => Date, alCambiar?: Function}} opciones
     *   destino: dónde se pintan los campos; agrupar: separarlos en «Datos del trabajador» y «Contrato».
     */
    constructor({ prefijo, destino, agrupar = false, hoy, alCambiar = () => {} }) {
      this.prefijo = prefijo;
      this.destino = destino;
      this.agrupar = agrupar;
      this.hoy = hoy;
      this.alCambiar = alCambiar;
      this.porClave = new Map();
      this.cajas = {};
      // Datos para campos que aún no se han pintado (p. ej. el NUSS de un trabajador guardado en un «cambio de centro»).
      this.pendientes = {};
      this.mostrados = [];
      // Verdadero si algún dato vino de un trabajador guardado: hay que vaciarlo al cerrar la sesión.
      this.deGuardado = false;
      // Aviso para el lector de pantalla: está siempre en la página y solo se rellena al terminar un campo.
      this.anuncio = crear('p', 'solo-lector');
      this.anuncio.setAttribute('role', 'status');
      destino.append(this.anuncio);
    }

    /** La rejilla (y su <fieldset>, si se agrupa) donde van los campos de un grupo; se crea al necesitarla. */
    caja(grupo) {
      const clave = this.agrupar ? grupo : 'unica';
      if (!this.cajas[clave]) {
        const rejilla = crear('div', 'rejilla-campos');
        const grupoDom = this.agrupar ? crear('fieldset', 'grupo-campos') : null;
        if (grupoDom) grupoDom.append(crear('legend', '', campos.GRUPOS[grupo]), rejilla);
        this.destino.append(grupoDom ?? rejilla);
        this.cajas[clave] = { grupoDom, rejilla };
      }
      return this.cajas[clave];
    }

    valores() {
      const pares = this.mostrados.map((elemento) => [
        elemento.clave,
        this.porClave.get(elemento.clave).control.value,
      ]);
      return Object.fromEntries(pares);
    }

    evaluar() {
      return armado.evaluar(this.mostrados, this.valores(), this.hoy());
    }

    /** Vuelve a comprobar y pintar todos los campos mostrados. */
    refrescar() {
      for (const evaluado of this.evaluar())
        formularioCampo.pintar(this.porClave.get(evaluado.clave), evaluado);
    }

    /** Al terminar de escribir, el valor se deja normalizado (DNI en mayúsculas, fecha con ceros, IBAN en grupos). */
    normalizar(campo) {
      if (campo.definicion.multilinea || campo.definicion.tipo === 'lista') return;
      const { evaluado } = this.evaluar().find((e) => e.clave === campo.clave);
      if (evaluado.estado !== ESTADO.VACIO) campo.control.value = evaluado.valor;
    }

    /** Dice en voz alta (a quien use lector de pantalla) cómo ha quedado un campo: «DNI / NIE: Correcto». */
    anunciar(campo) {
      this.anuncio.textContent = `${campo.definicion.etiqueta}: ${campo.estado.textContent}`;
    }

    /** `alTerminar`: el valor se da por bueno (salir del campo o elegir en una lista), no se sigue escribiendo. */
    alEscribir(campo, alTerminar) {
      campo.tocado = true;
      campo.leido = null; // lo escrito a mano ya no es «lo que decía el documento»
      if (alTerminar) this.normalizar(campo);
      this.refrescar();
      if (alTerminar) this.anunciar(campo);
      this.alCambiar(campo.clave);
    }

    /** El campo de esa clave; se crea la primera vez que hace falta. */
    obtener(elemento) {
      if (!this.porClave.has(elemento.clave)) {
        const campo = formularioCampo.nuevo(this.prefijo, elemento);
        campo.control.addEventListener('input', () => this.alEscribir(campo, false));
        campo.control.addEventListener('change', () => this.alEscribir(campo, true));
        if (elemento.clave in this.pendientes) {
          campo.control.value = this.pendientes[elemento.clave];
          campo.tocado = true;
        }
        this.porClave.set(elemento.clave, campo);
      }
      return this.porClave.get(elemento.clave);
    }

    /** Pinta solo los campos de la especificación, en su orden; los demás se quitan (conservan su valor). */
    mostrar(especificada) {
      this.mostrados = especificada;
      const deseados = new Map();
      for (const elemento of especificada) {
        const campo = this.obtener(elemento);
        campo.texto.textContent = especificacion.definicion(elemento).etiqueta;
        const { rejilla } = this.caja(campo.definicion.grupo);
        deseados.set(rejilla, [...(deseados.get(rejilla) ?? []), campo.envoltura]);
      }
      for (const { grupoDom, rejilla } of Object.values(this.cajas)) {
        sincronizar(rejilla, deseados.get(rejilla) ?? []);
        if (grupoDom) grupoDom.classList.toggle('oculto', !deseados.has(rejilla));
      }
      this.refrescar();
    }

    /**
     * Rellena campos con un objeto { clave: texto }; los que aún no se muestran se rellenan al aparecer.
     * `deGuardado` avisa de que los datos salen de un trabajador guardado (ver `olvidarSiDeGuardado`).
     */
    poner(nuevos, deGuardado = false) {
      if (deGuardado) this.deGuardado = true;
      for (const [clave, valor] of Object.entries(nuevos)) {
        const texto = valor ?? '';
        if (this.porClave.has(clave)) this.porClave.get(clave).control.value = texto;
        else this.pendientes[clave] = texto;
      }
      for (const campo of this.porClave.values()) campo.tocado = campo.tocado || campo.control.value !== '';
      this.refrescar();
    }

    /**
     * Rellena campos con lo leído de unos documentos: `valores` { clave: texto } y `notas` { clave: por qué revisarlo }.
     * No pisa lo que la persona escribió a mano, pero sí lo que puso una lectura anterior.
     * Devuelve { rellenados, respetados }: las claves que se escribieron y las que se dejaron como estaban.
     */
    leer(valores, notas = {}) {
      const resultado = { rellenados: [], respetados: [] };
      for (const [clave, valor] of Object.entries(valores)) {
        const campo = this.porClave.get(clave);
        if (!campo) continue;
        if (campo.control.value !== '' && !campo.leido && campo.control.value !== valor) {
          resultado.respetados.push(clave);
          continue;
        }
        const origen = campo.control.value === valor ? (campo.leido?.origen ?? null) : null;
        campo.control.value = valor;
        campo.tocado = true;
        campo.leido = { nota: notas[clave] ?? '', origen };
        resultado.rellenados.push(clave);
      }
      this.refrescar();
      return resultado;
    }

    /**
     * Pone junto a los campos leídos de qué documento salieron: `origenes` { clave: { texto, recorte } }, con el
     * recorte (un lienzo) o null. Los campos que ya no son «leídos» (los cambió la persona) se ignoran.
     */
    ponerOrigenes(origenes) {
      for (const [clave, origen] of Object.entries(origenes)) {
        const campo = this.porClave.get(clave);
        if (campo?.leido) campo.leido.origen = origen;
      }
      this.refrescar();
    }

    /** Quita los recortes y los orígenes (al quitar las fotos): los datos y su marca «leído» se quedan. */
    quitarOrigenes() {
      for (const campo of this.porClave.values()) {
        if (campo.leido) campo.leido.origen = null;
      }
      this.refrescar();
    }

    /** Vacía los campos que rellenó una lectura (lo escrito a mano se queda). */
    vaciarLeidos() {
      for (const campo of this.porClave.values()) {
        if (!campo.leido) continue;
        campo.control.value = '';
        campo.leido = null;
      }
      this.refrescar();
    }

    /** Quita las marcas «leído del documento» (y sus notas) sin tocar los valores. */
    olvidarLecturas() {
      for (const campo of this.porClave.values()) campo.leido = null;
      this.refrescar();
    }

    vaciar() {
      this.deGuardado = false;
      for (const clave of Object.keys(this.pendientes)) delete this.pendientes[clave];
      for (const campo of this.porClave.values()) {
        campo.control.value = '';
        campo.tocado = false;
        campo.leido = null;
      }
      this.refrescar();
    }

    /** Al cerrar la sesión: vacía el formulario solo si muestra datos de un guardado. Devuelve si lo vació. */
    olvidarSiDeGuardado() {
      if (!this.deGuardado) return false;
      this.vaciar();
      return true;
    }

    /** Enseña ya el estado real de todos los campos (también los obligatorios sin tocar). */
    revisarTodo() {
      for (const campo of this.porClave.values()) campo.tocado = true;
      this.refrescar();
    }
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.formulario = { crear: (opciones) => new Formulario(opciones) };
})(typeof window !== 'undefined' ? window : globalThis);
