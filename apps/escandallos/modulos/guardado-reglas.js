/* =====================================================================
   GUARDADO · cuándo hay algo sin guardar y qué se le dice a quien trabaja (lógica pura, sin DOM; la pantalla está en escandall.js).
   F-1: un presupuesto solo entra en el historial cuando se pulsa «Desa» o «Desa com a còpia». Generar el Excel,
   imprimir el tiquet o descargar el .json NO lo archivan (la versión anterior sí lo hacía: cambio intencionado, ver REGLAS_NEGOCIO.md).
   R-46 Guardar: «Desa» actualiza el presupuesto que ya está en el historial; «Desa com a còpia» crea otro. (HIST.guardar con id)
   R-47 Aviso: hay cambios sin guardar si se ha tocado algo y el presupuesto tiene líneas (sin líneas no se puede guardar, así que tampoco se avisa).
   ===================================================================== */
(function () {
  'use strict';

  var GUARD = {};

  // R-47 · `sucio` = se ha tocado algo desde la última vez que se guardó, se abrió o se vació la pantalla
  GUARD.hayPendiente = function (sucio, nLineas) {
    return !!sucio && nLineas > 0;
  };

  // R-47 · lo que dice el chip de la cabecera: 'pendiente' | 'desat' (está en el historial y no hay cambios) | '' (no hay nada que decir)
  GUARD.estado = function (sucio, nLineas, idGuardado) {
    if (GUARD.hayPendiente(sucio, nLineas)) return 'pendiente';
    return idGuardado && nLineas > 0 ? 'desat' : '';
  };

  // R-46 · mensaje tras guardar. item = lo que devolvió HIST.guardar; idPrevio = el id con el que se trabajaba (o null); comoCopia = se pidió «com a còpia»
  GUARD.mensajeDesar = function (item, idPrevio, comoCopia) {
    if (comoCopia) return "Desat com a còpia nova a l'historial.";
    if (!idPrevio) return "Desat a l'historial.";
    return item.id === idPrevio
      ? "Pressupost actualitzat a l'historial."
      : "El pressupost desat ja no era a l'historial: s'ha desat com a nou.";
  };

  // R-47 · coletilla para el aviso de «Excel generat» / «Imprimeix» cuando lo que se exporta no está guardado
  GUARD.avisoExportar = function (pendiente) {
    return pendiente ? " Compte: els canvis no estan desats a l'historial (prem «Desa»)." : '';
  };

  window.GUARD = GUARD;
})();
