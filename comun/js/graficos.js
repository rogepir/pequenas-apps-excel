/**
 * Kit.graficos — gráficos de barras en SVG sin librerías.
 * La geometría (calcularBarras) es pura y se prueba en Node; barras() solo la dibuja.
 * Los colores salen de css/graficos.css, no de este archivo.
 */
(function (raiz) {
  'use strict';

  const NS_SVG = 'http://www.w3.org/2000/svg';
  const MARGEN = { arriba: 12, derecha: 8, abajo: 30, izquierda: 48 };
  const ANCHO_POR_DEFECTO = 720;
  const ALTO_POR_DEFECTO = 240;
  const MARCAS_DEL_EJE = 4;
  const PROPORCION_BARRA = 0.7;
  const ANCHO_ETIQUETA = 34; // píxeles que ocupa una etiqueta del eje X (para saltarse las que no caben)
  const PASOS_REDONDOS = [1, 2, 5, 10];

  /** Tope «redondo» del eje Y: 1, 2, 5 o 10 por una potencia de diez que no deje fuera el máximo. */
  function topeRedondo(maximo) {
    if (!(maximo > 0)) return 1;
    const potencia = 10 ** Math.floor(Math.log10(maximo));
    return PASOS_REDONDOS.find((paso) => paso * potencia >= maximo) * potencia;
  }

  /** Posición de cada barra y de las marcas del eje Y dentro de un lienzo de ancho × alto. */
  function calcularBarras(valores, { ancho, alto, margen = MARGEN }) {
    const tope = topeRedondo(Math.max(0, ...valores));
    const areaAncho = ancho - margen.izquierda - margen.derecha;
    const areaAlto = alto - margen.arriba - margen.abajo;
    const base = margen.arriba + areaAlto;
    const hueco = areaAncho / Math.max(1, valores.length);
    const grosor = hueco * PROPORCION_BARRA;
    const barras = valores.map((valor, i) => {
      const altura = (Math.max(0, valor) / tope) * areaAlto;
      return {
        x: margen.izquierda + i * hueco + (hueco - grosor) / 2,
        y: base - altura,
        ancho: grosor,
        alto: altura,
        centro: margen.izquierda + (i + 0.5) * hueco,
      };
    });
    const marcas = Array.from({ length: MARCAS_DEL_EJE + 1 }, (_, i) => ({
      valor: (tope * i) / MARCAS_DEL_EJE,
      y: base - (areaAlto * i) / MARCAS_DEL_EJE,
    }));
    return { tope, base, barras, marcas, hueco, margen };
  }

  function svg(nombre, atributos = {}, texto) {
    const elemento = document.createElementNS(NS_SVG, nombre);
    for (const [clave, valor] of Object.entries(atributos)) elemento.setAttribute(clave, String(valor));
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  function dibujarEje(lienzo, geometria, formato, ancho) {
    for (const marca of geometria.marcas) {
      const { izquierda, derecha } = geometria.margen;
      lienzo.append(
        svg('line', { class: 'eje', x1: izquierda, x2: ancho - derecha, y1: marca.y, y2: marca.y }),
        svg(
          'text',
          { class: 'marca', x: izquierda - 6, y: marca.y + 4, 'text-anchor': 'end' },
          formato(marca.valor),
        ),
      );
    }
  }

  function dibujarBarras(lienzo, datos, geometria, formato) {
    const cada = Math.max(1, Math.ceil(ANCHO_ETIQUETA / geometria.hueco));
    datos.forEach((dato, i) => {
      const barra = geometria.barras[i];
      const rect = svg('rect', {
        class: dato.resaltada ? 'barra resaltada' : 'barra',
        x: barra.x,
        y: barra.y,
        width: barra.ancho,
        height: barra.alto,
      });
      rect.append(svg('title', {}, `${dato.etiqueta}: ${formato(dato.valor)}`));
      lienzo.append(rect);
      if (i % cada === 0) {
        const texto = svg('text', {
          class: 'marca',
          x: barra.centro,
          y: geometria.base + 16,
          'text-anchor': 'middle',
        });
        texto.textContent = dato.corta ?? dato.etiqueta;
        lienzo.append(texto);
      }
    });
  }

  /**
   * Gráfico de barras verticales.
   * @param {{etiqueta: string, valor: number, corta?: string, resaltada?: boolean}[]} datos
   *   etiqueta sale al pasar el ratón; corta (si hay) es la que se escribe bajo la barra.
   * @param {{titulo: string, formato?: (n: number) => string, ancho?: number, alto?: number}} opciones
   * @returns {SVGElement} listo para insertar; lleva título accesible y una descripción por barra.
   */
  function barras(datos, { titulo, formato = String, ancho = ANCHO_POR_DEFECTO, alto = ALTO_POR_DEFECTO }) {
    const geometria = calcularBarras(
      datos.map((dato) => dato.valor),
      { ancho, alto },
    );
    const lienzo = svg('svg', {
      class: 'grafico-svg',
      viewBox: `0 0 ${ancho} ${alto}`,
      role: 'img',
      'aria-label': titulo,
    });
    lienzo.append(svg('title', {}, titulo));
    dibujarEje(lienzo, geometria, formato, ancho);
    dibujarBarras(lienzo, datos, geometria, formato);
    return lienzo;
  }

  raiz.Kit = raiz.Kit || {};
  raiz.Kit.graficos = { topeRedondo, calcularBarras, barras };
})(typeof window !== 'undefined' ? window : globalThis);
