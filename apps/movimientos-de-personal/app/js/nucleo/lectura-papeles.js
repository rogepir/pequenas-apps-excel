/**
 * App.lecturaPapeles — los papeles que no son de identidad: el certificado o la captura de la app del banco
 * (IBAN, BIC y titular de la cuenta, L-11, L-14, L-15), el papel de la Seguridad Social (NUSS, L-15) y la nómina
 * (L-10, que solo sirve para cotejar y, si lo trae suelto y comprobado, da el NUSS). Cada dato solo cuenta si pasa su comprobación: el IBAN
 * (mod 97) solo se lee del banco, y el NUSS exige su palabra ancla cerca y su dígito de control. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { textoOcr, lecturaCampos, clasificador, buscadores } = raiz.App;
  const { poner, anotar, valorDe } = lecturaCampos;
  const { TIPO } = clasificador;

  // BIC: 4 letras de banco, 2 de país, 2 de plaza y, si hay, 3 de oficina. Solo se buscan los de un banco español.
  const BIC = /^[A-Z]{4}ES[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/;
  const LETRAS_DE_BANCO_Y_PAIS = 6;
  const SOBRAN_EN_BIC = /[^A-Z0-9]/g;
  const CERTIFICA_A = /certific\w*\s+que\s+([^,]+),/i;
  // «… titularidad de NOMBRE APELLIDOS, con NIF X…»: otra forma de decir quién es el titular.
  const TITULARIDAD_DE =
    /titularidad\s+de\s+((?:(?!titularidad\s+de).){4,70}?)\s*[,.]?\s*con\s*(?:nif|nie|dni|n\.?i\.?f\.?)\s*:?\s*[xyz]?\d{7,8}[a-z]/i;
  const MIN_LETRAS_DE_TITULAR = 5;
  const MAX_LINEAS_DE_PAGINA_CORTA = 20;

  /** Un BIC bien escrito: las seis primeras posiciones son letras (el OCR pone 0 por O…), el resto, letras o cifras. */
  function comoBic(texto) {
    const compacto = texto.toUpperCase().replace(SOBRAN_EN_BIC, '');
    const arreglado =
      textoOcr.comoLetras(compacto.slice(0, LETRAS_DE_BANCO_Y_PAIS)) + compacto.slice(LETRAS_DE_BANCO_Y_PAIS);
    return BIC.test(arreglado) ? arreglado : '';
  }

  /** El BIC tras su etiqueta (BIC o SWIFT) o, si no, una palabra de la página que tenga exactamente su forma. */
  function buscarBic(lineas) {
    const etiquetado = comoBic(valorDe(lineas, 'bic'));
    if (etiquetado) return etiquetado;
    const palabras = lineas.flatMap((linea) => linea.palabras);
    return palabras.map((palabra) => palabra.toUpperCase()).find((palabra) => BIC.test(palabra)) ?? '';
  }

  /** El nombre que dice «titularidad de … con NIF …», si trae al menos 5 letras. */
  function titularDeLaTitularidad(texto) {
    const nombre = TITULARIDAD_DE.exec(texto)?.[1] ?? '';
    const limpio = nombre
      .replace(/[^\p{L} ]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return limpio.length >= MIN_LETRAS_DE_TITULAR ? limpio : '';
  }

  /** El titular de la cuenta: tras «Titular» en la captura de la app; tras «certifica que» o «titularidad de» en el certificado. */
  function buscarTitular(lineas, tipo) {
    const texto = lineas.map((linea) => linea.texto).join(' ');
    const certificado = CERTIFICA_A.exec(texto)?.[1] ?? titularDeLaTitularidad(texto);
    const etiquetado = valorDe(lineas, 'titular');
    return tipo === TIPO.BANCO_APP ? etiquetado || certificado : certificado || etiquetado;
  }

  /** Apunta el documento que cita el papel (el banco, la Seguridad Social o la nómina), para saber de quién es. */
  function leerReferencia(resultado, lineas, sinEtiqueta = false) {
    const { leido, valor } = lecturaCampos.documentoCitado(lineas);
    poner(resultado, 'referencia', leido, valor);
    // Sin etiqueta, el DNI de cualquier línea: no en una nómina, donde el CIF de la empresa también cuadra con su letra.
    if (sinEtiqueta && !valor) {
      const suelto = buscadores.dniEnTexto(lineas);
      poner(resultado, 'referencia', suelto, suelto);
    }
  }

  /** Certificado del banco o captura de su app: IBAN, BIC, titular y el documento que cita. */
  function leerBanco(resultado, lineas, tipo) {
    const iban = buscadores.iban(lineas);
    anotar(resultado, 'iban', iban.leido, iban.valor);
    if (iban.valor && iban.dudoso) resultado.notas.iban = iban.dudoso;
    const bic = buscarBic(lineas);
    poner(resultado, 'bic', bic, bic);
    const titular = buscarTitular(lineas, tipo);
    poner(resultado, 'titular', titular, titular);
    leerReferencia(resultado, lineas, true);
  }

  function leerSeguridadSocial(resultado, lineas) {
    const nuss = buscadores.nussEtiquetado(lineas);
    anotar(resultado, 'nuss', nuss.leido, nuss.valor);
    if (nuss.valor && nuss.dudoso) resultado.notas.nuss = nuss.dudoso;
    leerReferencia(resultado, lineas, true);
  }

  /**
   * Una página corta que no se ha reconocido (una tarjeta sin título) puede traer el NUSS tras su etiqueta;
   * se lee igual, con su control. La tarjeta sanitaria no cuenta: su número no es el de afiliación.
   */
  function leerNussDePaginaCorta(resultado, lineas) {
    if (lineas.length > MAX_LINEAS_DE_PAGINA_CORTA) return;
    const nuss = buscadores.nussEtiquetado(lineas);
    poner(resultado, 'nuss', nuss.leido, nuss.valor);
    if (nuss.valor && nuss.dudoso) resultado.notas.nuss = nuss.dudoso;
  }

  /**
   * La nómina cita a quién pertenece y su número de afiliación si el papel habla de la Seguridad Social y
   * lleva uno solo con sus dos controles bien: etiqueta y número van a veces en líneas distintas. Ni el DNI
   * ni la empresa se rellenan: el CIF de una empresa tiene forma de DNI y también cuadra con su letra.
   */
  function leerNomina(resultado, lineas) {
    leerReferencia(resultado, lineas);
    const nuss = buscadores.nussSuelto(lineas);
    poner(resultado, 'nuss', nuss, nuss);
  }

  raiz.App.lecturaPapeles = {
    leerBanco,
    leerSeguridadSocial,
    leerNomina,
    leerNussDePaginaCorta,
  };
})(typeof window !== 'undefined' ? window : globalThis);
