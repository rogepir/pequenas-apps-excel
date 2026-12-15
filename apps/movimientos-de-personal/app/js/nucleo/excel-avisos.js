/**
 * App.excelAvisos — colores de aviso de las celdas calculadas (formato condicional): rojo para lo que hay
 * que corregir, ámbar para lo que conviene mirar, verde para «OK». Comparten ronda, alta y finiquito.
 */
(function (raiz) {
  'use strict';

  const relleno = (argb) => ({ type: 'pattern', pattern: 'solid', bgColor: { argb } });
  const ESTILOS = {
    alerta: { font: { bold: true, color: { argb: 'FF9B2C20' } }, fill: relleno('FFFBE4E1') },
    ambar: { font: { bold: true, color: { argb: 'FFB07A12' } }, fill: relleno('FFFFF4D6') },
    ok: { font: { bold: true, color: { argb: 'FF2E7D4F' } } },
  };

  /**
   * Colorea las celdas de `rango` cuando se cumple `condicion`, escrita para la primera celda del rango
   * (Excel la adapta al resto, como cualquier fórmula de formato condicional).
   * @param {'alerta'|'ambar'|'ok'} tipo
   */
  function avisar(hoja, rango, condicion, tipo) {
    hoja.addConditionalFormatting({
      ref: rango,
      rules: [{ type: 'expression', formulae: [condicion], style: ESTILOS[tipo] }],
    });
  }

  raiz.App.excelAvisos = { avisar };
})(typeof window !== 'undefined' ? window : globalThis);
