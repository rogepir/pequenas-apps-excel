/* =====================================================================
   REGLAS · Unidades de compra: millar -> centenas / unidades (R-11)
   El importe total de la línea no cambia por elegir una u otra unidad:
   solo cambia el número que escribe el usuario (el precio de tarifa se divide, sin redondear).
   ===================================================================== */
(function () {
  'use strict';

  var UNI = {};
  UNI.OPCIONES_MILLAR = [
    { etiqueta: 'Milers', divisor: 1, um: 'MILLAR' },
    { etiqueta: 'Centenes', divisor: 10, um: 'CENTENA' },
    { etiqueta: 'Unitats', divisor: 1000, um: 'UNITAT' },
  ];
  UNI.PREDETERMINADA = 'Centenes';

  // R-11 · el precio de tarifa (por millar) se divide sin redondear; el total de la línea no cambia
  UNI.precio = function (opcion, precioTarifa) {
    return precioTarifa / opcion.divisor;
  };

  function norm(t) {
    return String(t || '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .trim()
      .toUpperCase();
  }

  // Opciones para una UM de la tarifa; [] si no se fracciona (kilos, litros, unidades sueltas…)
  UNI.opcionesPara = function (um) {
    return norm(um).indexOf('MILLAR') === 0 ? UNI.OPCIONES_MILLAR : [];
  };
  UNI.porEtiqueta = function (um, etiqueta) {
    return (
      UNI.opcionesPara(um).filter(function (o) {
        return o.etiqueta === etiqueta;
      })[0] || null
    );
  };
  UNI.predeterminadaPara = function (um) {
    var ops = UNI.opcionesPara(um);
    if (!ops.length) return null;
    return (
      ops.filter(function (o) {
        return o.etiqueta === UNI.PREDETERMINADA;
      })[0] || ops[0]
    );
  };

  window.UNI = UNI;
})();
