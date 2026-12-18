/**
 * App.lecturaPasaporte — completa una página de pasaporte con lo que lleva impreso bajo sus rótulos (App.pasaporteDatos)
 * cuando la banda MRZ no se lee o no da un campo. Lo leído por rótulos no lleva dígito de control: queda en
 * `sinConfirmar` y solo sale en verde si la banda dice lo mismo (App.identidadDocumento lo contrasta). Nunca pisa
 * una lectura buena de la propia página, pero sustituye la basura de una lectura por etiquetas sin bilingüe
 * («/ Nationality»). Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { pasaporteDatos, rotuloValor, lecturaCampos, lecturaNombres, clasificador } = raiz.App;
  const { poner } = lecturaCampos;
  const { TIPO } = clasificador;

  const TIPOS_CON_DATOS = [TIPO.PASAPORTE, TIPO.REVERSO, TIPO.ANVERSO];

  /** Los datos del pasaporte con el nombre que tienen en una página leída: [dato, valor, texto de donde sale]. */
  function datosDe(lectura) {
    const palabras = (texto) => (texto ? lecturaNombres.palabrasDeNombre(texto) : []);
    return [
      ['apellidos', palabras(lectura.apellidos), lectura.apellidos],
      ['nombre', palabras(lectura.nombres), lectura.nombres],
      ['nacimiento', lectura.nacimiento, lectura.nacimiento],
      ['sexo', lectura.sexo, lectura.sexo],
      ['nacionalidad', lectura.nacionalidad, lectura.nacionalidad],
      ['caducidad', lectura.vencimiento, lectura.vencimiento],
    ];
  }

  /**
   * Pone en la página lo que el pasaporte lleva impreso. Devuelve la lectura (o null si la página no es un
   * pasaporte por sus rótulos) para quien quiera comparar con otros papeles.
   */
  function completar(resultado, texto, origen, hoy) {
    if (!TIPOS_CON_DATOS.includes(resultado.tipo)) return null;
    const cajas = rotuloValor.cajasDe(texto, origen.palabras);
    const lectura = pasaporteDatos.leer(cajas, hoy);
    if (!lectura) return null;
    resultado.sinConfirmar = resultado.sinConfirmar ?? {};
    for (const [dato, valor, leido] of datosDe(lectura)) {
      if (!valor || valor.length === 0) continue;
      delete resultado.visual[dato];
      delete resultado.descartados[dato];
      poner(resultado, dato, leido, valor);
      resultado.sinConfirmar[dato] = true;
    }
    resultado.impresoDelPasaporte = lectura;
    return lectura;
  }

  raiz.App.lecturaPasaporte = { completar };
})(typeof window !== 'undefined' ? window : globalThis);
