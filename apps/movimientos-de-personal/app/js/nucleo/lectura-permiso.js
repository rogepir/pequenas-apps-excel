/**
 * App.lecturaPermiso — el permiso de conducción (L-07): un documento con foto cuyos campos van numerados
 * («1.» apellidos, «2.» nombre, «3.» fecha y lugar de nacimiento, «4a.»/«4b.» fechas del permiso, «5.» número,
 * que es el DNI/NIE). Aporta la identidad: apellidos, nombre, nacimiento y DNI/NIE. No aporta la caducidad
 * (la «4b.» es la del permiso, no la del documento de identidad), ni sexo, ni nacionalidad, ni domicilio.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { clasificador, lecturaCampos, lecturaNombres } = raiz.App;
  const { poner, anotar } = lecturaCampos;
  const { palabrasDeNombre } = lecturaNombres;

  /** Los campos numerados de la página, con el valor que lleva cada uno: { 1: «ZAMBRANELO…», 4a: «17.10.2018», … }. */
  function camposNumerados(lineas) {
    const campos = {};
    lineas.forEach((linea) => {
      const campo = clasificador.campoNumerado(linea.texto);
      if (!campo || campo.numero in campos) return;
      campos[campo.numero] = campo.resto;
    });
    return campos;
  }

  /** Rellena la página con lo que dice un permiso de conducción. */
  function leer(resultado, lineas) {
    const campos = camposNumerados(lineas);
    for (const [numero, dato] of [
      ['1', 'apellidos'],
      ['2', 'nombre'],
    ]) {
      poner(resultado, dato, campos[numero], palabrasDeNombre(campos[numero] ?? ''));
    }
    anotar(resultado, 'nacimiento', campos['3'], lecturaCampos.fecha(campos['3'] ?? ''));
    anotar(resultado, 'dni', campos['5'], lecturaCampos.documento(campos['5'] ?? ''));
  }

  raiz.App.lecturaPermiso = { leer };
})(typeof window !== 'undefined' ? window : globalThis);
