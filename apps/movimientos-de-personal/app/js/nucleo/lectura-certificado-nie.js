/**
 * App.lecturaCertificadoNie — el «Certificado de asignación de número de identidad de extranjero»: dos columnas, los
 * rótulos («Apellidos:», «Nombre:», «N.I.E.:») a la izquierda y cada valor a su derecha. Leído por líneas salen
 * primero los rótulos y luego los valores, y se pierde cuál es cuál; por posición no. Nada lleva dígito de control
 * (salvo la letra del NIE), así que todo va a revisar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { rotuloValor, lecturaCampos, lecturaNombres, pasaporteRotulos, parecido } = raiz.App;
  const { TIPO } = raiz.App.clasificadorTipos;

  const PARECIDO_DE_ROTULO = 0.8;
  const MIN_ROTULOS = 2;
  // Con su título no es ningún documento de identidad, aunque el clasificador lo tome por un anverso por sus rótulos.
  const TIPOS_POSIBLES = [TIPO.OTRO, TIPO.EXTRANJERIA, TIPO.ANVERSO, TIPO.REVERSO];
  const NOTA =
    'Leído por sus rótulos en el certificado de asignación de NIE, sin dígito de control (salvo la letra del NIE): revísalo.';

  const plano = rotuloValor.plano;
  const esApellidos = (texto) =>
    plano(texto).length >= 7 && parecido.ratio(plano(texto), 'APELLIDOS') >= PARECIDO_DE_ROTULO;
  const esNombre = (texto) => parecido.ratio(plano(texto), 'NOMBRE') >= PARECIDO_DE_ROTULO;
  const esNie = (texto) => ['NIE', 'NLE', 'N1E'].includes(plano(texto).replace(/[^A-Z0-9]/g, ''));
  const esOtroRotulo = (caja) =>
    esApellidos(caja.texto) ||
    esNombre(caja.texto) ||
    esNie(caja.texto) ||
    caja.texto.trim().endsWith(':') ||
    ['NACIONALIDAD', 'PASAPORTE', 'FECHA'].includes(plano(caja.texto)) ||
    pasaporteRotulos.esRotulo(caja.texto);

  /** El título y al menos dos de sus rótulos. */
  function esCertificado(cajas) {
    const titulo = cajas.some(
      (caja) => /ASIGNACION/.test(plano(caja.texto)) && /EXTRANJERO/.test(plano(caja.texto)),
    );
    const rotulos = [esApellidos, esNombre, esNie].filter((es) => cajas.some((caja) => es(caja.texto)));
    return titulo && rotulos.length >= MIN_ROTULOS;
  }

  /** «Z-9131487-X» o «2-…» por «Z-…»: el NIE con su letra comprobada, o ''. */
  function leerNie(texto) {
    const limpio = String(texto)
      .toUpperCase()
      .replace(/[\s\-.]/g, '');
    const conZ = /^2\d{7}[A-Z0-9]$/.test(limpio) ? `Z${limpio.slice(1)}` : limpio;
    return /^[XYZ]\d{7}[A-Z0-9]$/.test(conZ) ? lecturaCampos.documento(conZ) : '';
  }

  const valorDe = (cajas, esRotulo, lee) =>
    rotuloValor.valorADerecha(cajas, (c) => esRotulo(c.texto), lee, esOtroRotulo);

  /** Si la página es ese certificado, la lee por sus rótulos y la da por un papel de extranjería (todo a revisar). */
  function completar(resultado, texto, origen) {
    if (!TIPOS_POSIBLES.includes(resultado.tipo)) return;
    const cajas = rotuloValor.cajasDe(texto, origen.palabras);
    if (!esCertificado(cajas)) return;
    const nombre = (leido) => (/[A-Za-z]{2}/.test(leido) ? leido : null);
    const apellidos = valorDe(cajas, esApellidos, nombre);
    const nombres = valorDe(cajas, esNombre, nombre);
    const nie = valorDe(cajas, esNie, (leido) => leerNie(leido) || null);
    const datos = [
      ['apellidos', apellidos, lecturaNombres.palabrasDeNombre(apellidos ?? '')],
      ['nombre', nombres, lecturaNombres.palabrasDeNombre(nombres ?? '')],
      ['dni', nie, nie ?? ''],
    ];
    resultado.tipo = TIPO.EXTRANJERIA;
    for (const dato of ['visual', 'crudos', 'descartados', 'notas']) resultado[dato] = {};
    delete resultado.sinConfirmar;
    resultado.mrz = null;
    for (const [dato, leido, valor] of datos) {
      if (!leido) continue;
      lecturaCampos.poner(resultado, dato, leido, valor);
      resultado.notas[dato] = NOTA;
    }
  }

  raiz.App.lecturaCertificadoNie = { completar, leerNie };
})(typeof window !== 'undefined' ? window : globalThis);
