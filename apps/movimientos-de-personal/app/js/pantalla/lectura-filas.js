/**
 * App.pantalla.lecturaFilas — lo que se ve de cada foto o página en la lista de la lectura (miniatura, nombre,
 * tipo detectado, frase de estado y barra de avance) y la barra de avance de toda la tanda con su botón de
 * cancelar. Solo pinta: lo que se lee y cuándo lo decide pantalla/lectura.js.
 */
(function (raiz) {
  'use strict';

  const { porId, crear } = raiz.Kit.pantalla;
  const { clasificador } = raiz.App;

  const ESTADO = Object.freeze({
    LEYENDO: 'leyendo',
    LISTO: 'listo',
    ERROR: 'error',
    CANCELADA: 'cancelada',
    OMITIDA: 'omitida',
  });
  const ROTULO_GENERICO = 'Documento';

  /** El nombre del tipo de documento para la persona. */
  const rotulo = (tipo) => clasificador.ROTULO[tipo] ?? ROTULO_GENERICO;

  /** Miniatura, nombre, tipo, frase de estado y barra de avance de una foto (`pagina.nombre`, `pagina.url`). */
  function crearFila(pagina) {
    const miniatura = crear('img', 'miniatura oculto');
    miniatura.alt = `Miniatura de ${pagina.nombre}`;
    const progreso = crear('progress', 'lectura-progreso');
    progreso.max = 1;
    progreso.value = 0;
    const elementos = {
      elemento: crear('li', 'lectura-pagina'),
      miniatura,
      nombre: crear('strong', 'lectura-nombre', pagina.nombre),
      tipo: crear('span', 'lectura-tipo'),
      mensaje: crear('span', 'tenue lectura-estado'),
      progreso,
    };
    const texto = crear('div', 'lectura-texto');
    texto.append(elementos.nombre, elementos.tipo, elementos.mensaje, progreso);
    elementos.elemento.append(miniatura, texto);
    return elementos;
  }

  /** Pone en la fila una foto lista para verse (cuando ya se tiene: un PDF se dibuja página a página). */
  function ponerMiniatura(pagina) {
    pagina.elementos.miniatura.src = pagina.url;
    pagina.elementos.miniatura.classList.remove('oculto');
  }

  /** Pone en la fila su estado: tipo detectado, frase y barra de avance. */
  function pintar(pagina) {
    const { elemento, tipo, mensaje, progreso } = pagina.elementos;
    elemento.dataset.estado = pagina.estado;
    tipo.textContent = pagina.tipo ? rotulo(pagina.tipo) : '';
    mensaje.textContent = pagina.mensaje;
    progreso.classList.toggle('oculto', pagina.estado !== ESTADO.LEYENDO);
  }

  /**
   * La barra de avance de toda la tanda y su botón de cancelar: se ven mientras queda algo por leer.
   * @param {{hechas: number, total: number, actual: number, texto: string}} tanda
   *   actual: cuánto lleva de la página que se está leyendo (0 a 1); texto: qué se está leyendo.
   */
  function pintarTanda({ hechas, total, actual, texto }) {
    const leyendo = hechas < total;
    porId('lectura-tanda').classList.toggle('oculto', !leyendo);
    porId('lectura-tanda-barra').value = total === 0 ? 0 : (hechas + actual) / total;
    porId('lectura-tanda-texto').textContent = leyendo ? `Leyendo ${hechas + 1} de ${total}: ${texto}` : '';
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.lecturaFilas = { ESTADO, rotulo, crearFila, ponerMiniatura, pintar, pintarTanda };
})(typeof window !== 'undefined' ? window : globalThis);
