/**
 * Kit.tablas — construir una tabla accesible (con <thead>, <tbody> y texto siempre como texto).
 */
(function (raiz) {
  'use strict';

  const esNodo = (valor) => Boolean(valor && valor.nodeType);

  /** Una celda puede ser un texto/número, { texto, clase } si necesita una clase propia, o un elemento ya hecho. */
  function celda(etiqueta, valor, claseColumna) {
    const { crear: elemento } = raiz.Kit.pantalla;
    if (esNodo(valor)) {
      const contenedor = elemento(etiqueta, claseColumna);
      contenedor.append(valor);
      return contenedor;
    }
    const { texto, clase } = typeof valor === 'object' && valor !== null ? valor : { texto: valor };
    const clases = [claseColumna, clase].filter(Boolean).join(' ');
    return elemento(etiqueta, clases, texto === undefined || texto === null ? '' : String(texto));
  }

  /** Clase de las celdas de una columna: «num» si es numérica, más la que pida la columna. */
  const claseDeColumna = (columna) => [columna?.numerica && 'num', columna?.clase].filter(Boolean).join(' ');

  function fila(etiqueta, valores, columnas) {
    const tr = raiz.Kit.pantalla.crear('tr');
    valores.forEach((valor, i) => tr.append(celda(etiqueta, valor, claseDeColumna(columnas[i]))));
    return tr;
  }

  /**
   * @param {{columnas: {titulo: string, numerica?: boolean, clase?: string}[], filas: Array<Array<string|number|{texto, clase}|Node>>,
   *   descripcion?: string, clase?: string}} datos
   * @returns {HTMLElement} contenedor con scroll horizontal y la tabla dentro
   */
  function crear({ columnas, filas, descripcion = '', clase = '' }) {
    const { crear: elemento } = raiz.Kit.pantalla;
    const tabla = elemento('table', `tabla ${clase}`.trim());
    if (descripcion) tabla.append(elemento('caption', 'solo-lectores', descripcion));
    const cabecera = elemento('tr');
    columnas.forEach((columna) => cabecera.append(celda('th', columna.titulo, claseDeColumna(columna))));
    const encabezado = elemento('thead');
    encabezado.append(cabecera);
    const cuerpo = elemento('tbody');
    cuerpo.append(...filas.map((valores) => fila('td', valores, columnas)));
    tabla.append(encabezado, cuerpo);
    const contenedor = elemento('div', 'tabla-contenedor');
    contenedor.append(tabla);
    return contenedor;
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.tablas = { crear };
})(typeof window !== 'undefined' ? window : globalThis);
