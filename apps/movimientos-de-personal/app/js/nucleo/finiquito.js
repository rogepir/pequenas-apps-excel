/**
 * App.finiquito — las líneas de importes del finiquito: comprobarlas y sumarlas.
 * Cada línea es { concepto, cantidad, importe } escrita como texto. El concepto fija si la línea suma
 * («Devengo») o resta («Descuento»); el importe se escribe siempre en positivo.
 */
(function (raiz) {
  'use strict';

  const { ESTADO, IMPORTE_MAXIMO, CANTIDAD_MAXIMA, TIPO_DESCUENTO } = raiz.App.constantes;
  const { validacion } = raiz.App;
  const { numero: aNumero } = raiz.Kit.texto;
  const DEFINICION_CONCEPTO = { tipo: 'lista', lista: 'conceptos' };
  const CENTIMOS = 100;

  /** Tipo de línea («Devengo» o «Descuento») de un concepto de la lista, o '' si no existe. */
  function tipoDeConcepto(concepto) {
    const encontrado = raiz.App.datos.conceptos.find((elemento) => elemento.nombre === concepto);
    return encontrado ? encontrado.tipo : '';
  }

  /**
   * Comprueba una línea. `usada`: tiene algún dato; `completa`: concepto e importe válidos y cantidad vacía
   * o válida (las líneas completas son las únicas que suman).
   */
  function evaluarLinea(linea) {
    const concepto = validacion.evaluar(DEFINICION_CONCEPTO, linea.concepto);
    const cantidad = validacion.numero(linea.cantidad, 0, CANTIDAD_MAXIMA, 'unidades');
    const importe = validacion.numero(linea.importe, 0, IMPORTE_MAXIMO, '€');
    const usada = [concepto, cantidad, importe].some((evaluado) => evaluado.estado !== ESTADO.VACIO);
    const cantidadCorrecta = [ESTADO.VACIO, ESTADO.VALIDO].includes(cantidad.estado);
    const completa =
      concepto.estado === ESTADO.VALIDO && importe.estado === ESTADO.VALIDO && cantidadCorrecta;
    return { concepto, cantidad, importe, usada, completa };
  }

  /** Lo que hay que corregir en las líneas usadas, una frase por línea. */
  function avisos(lineas) {
    const frases = [];
    lineas.forEach((linea, posicion) => {
      const evaluada = evaluarLinea(linea);
      if (!evaluada.usada || evaluada.completa) return;
      const falta = evaluada.concepto.estado === ESTADO.VALIDO ? 'el importe' : 'el concepto y el importe';
      frases.push(`Línea ${posicion + 1}: revisa ${falta}.`);
    });
    return frases;
  }

  /** Líneas completas con sus números ya leídos: lo que se escribe en el Excel. */
  function lineasCompletas(lineas) {
    return lineas
      .map(evaluarLinea)
      .filter((evaluada) => evaluada.completa)
      .map((evaluada) => ({
        concepto: evaluada.concepto.valor,
        tipo: tipoDeConcepto(evaluada.concepto.valor),
        cantidad: evaluada.cantidad.valor === '' ? null : aNumero(evaluada.cantidad.valor),
        importe: aNumero(evaluada.importe.valor),
      }));
  }

  const redondear = (numero) => Math.round(numero * CENTIMOS) / CENTIMOS;

  /** Devengos, descuentos y líquido a percibir (devengos − descuentos) de las líneas completas. */
  function totales(lineas) {
    let devengos = 0;
    let descuentos = 0;
    for (const linea of lineasCompletas(lineas)) {
      if (linea.tipo === TIPO_DESCUENTO) descuentos += linea.importe;
      else devengos += linea.importe;
    }
    return {
      devengos: redondear(devengos),
      descuentos: redondear(descuentos),
      liquido: redondear(devengos - descuentos),
    };
  }

  raiz.App.finiquito = { tipoDeConcepto, evaluarLinea, avisos, lineasCompletas, totales };
})(typeof window !== 'undefined' ? window : globalThis);
