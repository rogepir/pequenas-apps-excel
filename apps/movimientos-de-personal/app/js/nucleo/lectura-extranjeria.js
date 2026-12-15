/**
 * App.lecturaExtranjeria — los papeles de extranjería: el resguardo o la resolución de una solicitud de tarjeta
 * (L-08) y el certificado de registro de ciudadano de la UE (L-09). Ambos traen el NIE; el certificado de la UE
 * tiene los campos etiquetados y el resguardo escribe «nombre y apellidos» de izquierda a derecha en una sola
 * frase. Con las partículas (de, del, la, van…) pegadas al apellido se reparte en nombre y apellidos, y eso es
 * una conjetura: siempre se deja «a revisar». Ninguno de los dos aporta el domicilio (O-05) ni la caducidad.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { textoOcr, lecturaCampos, lecturaNombres } = raiz.App;
  const { valorDe, poner, anotar } = lecturaCampos;
  const { palabrasDeNombre } = lecturaNombres;

  const SOLO_MAYUSCULAS = /^[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ'’ -]*$/;
  const MAX_LINEAS_DE_NOMBRE = 3; // el nombre de una sola frase puede partirse en dos o tres líneas

  const NOTA_REPARTO =
    'El resguardo escribe el nombre en una sola frase: se ha repartido de izquierda a derecha, revísalo.';
  const AVISO_UNA_PALABRA =
    'El nombre del resguardo trae una sola palabra: no se ha repartido entre nombre y apellidos, escríbelos.';

  /** Lo que sigue a «Nombre y apellidos», y las líneas que lo continúan si se partió (solo mayúsculas, sin etiqueta). */
  function nombreCompleto(lineas) {
    const etiqueta = textoOcr.buscar(lineas, lecturaCampos.ETIQUETAS.nombreCompleto);
    if (!etiqueta) return '';
    const partes = [etiqueta.resto];
    for (const linea of lineas.slice(etiqueta.indice + 1, etiqueta.indice + MAX_LINEAS_DE_NOMBRE)) {
      if (!SOLO_MAYUSCULAS.test(linea.texto)) break;
      partes.push(linea.texto);
    }
    return partes.filter(Boolean).join(' ');
  }

  /** Nombre y apellidos repartidos; con una sola palabra no se reparte y se avisa. */
  function leerNombre(resultado, lineas) {
    const leido = nombreCompleto(lineas);
    const palabras = palabrasDeNombre(leido);
    const reparto = lecturaNombres.repartirNombre(palabras);
    if (!reparto) {
      if (palabras.length > 0) resultado.avisos.push(AVISO_UNA_PALABRA);
      return;
    }
    poner(resultado, 'apellidos', leido, reparto.apellidos);
    poner(resultado, 'nombre', leido, reparto.nombre);
    resultado.notas.apellidos = NOTA_REPARTO;
    resultado.notas.nombre = NOTA_REPARTO;
  }

  /** El resguardo: nombre repartido, NIE, nacionalidad y nacimiento. */
  function leerResguardo(resultado, lineas) {
    leerNombre(resultado, lineas);
    const nie = lecturaCampos.documentoCitado(lineas);
    anotar(resultado, 'dni', nie.leido, nie.valor);
    const nacionalidad = valorDe(lineas, 'nacionalidad');
    poner(resultado, 'nacionalidad', nacionalidad, nacionalidad);
    const nacimiento = valorDe(lineas, 'nacimiento');
    anotar(resultado, 'nacimiento', nacimiento, lecturaCampos.fecha(nacimiento));
  }

  /** El certificado de la UE: apellidos, nombre, NIE, nacionalidad y nacimiento, cada uno tras su etiqueta. */
  const leerCertificadoUe = (resultado, lineas) =>
    lecturaCampos.leerIdentidad(resultado, lineas, 'documento');

  raiz.App.lecturaExtranjeria = { leerResguardo, leerCertificadoUe };
})(typeof window !== 'undefined' ? window : globalThis);
