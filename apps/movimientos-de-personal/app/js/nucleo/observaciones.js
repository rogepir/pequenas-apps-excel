/**
 * App.observaciones — arma el texto de la columna «Observaciones» del Excel (M-08).
 * La respuesta sobre el certificado de delitos de naturaleza sexual va DELANTE y no se duplica:
 * «CERT. DELITOS SEXUALES: Sí · Refuerzo de primavera».
 */
(function (raiz) {
  'use strict';

  const ETIQUETA_CERTIFICADO = 'CERT. DELITOS SEXUALES';
  const SEPARADOR = ' · ';
  // Un encabezado ya puesto (a mano o en una ronda anterior) con su «Sí/No» y, si lo hay, su separador.
  const CERTIFICADO_PREVIO = new RegExp(`^${ETIQUETA_CERTIFICADO}:\\s*(sí|si|no)\\s*(·\\s*)?`, 'i');

  const { limpiar } = raiz.Kit.texto;

  const unir = (partes) => partes.filter((parte) => parte !== '').join(SEPARADOR);

  function sinCertificado(observaciones) {
    return limpiar(observaciones).replace(CERTIFICADO_PREVIO, '');
  }

  /** Pone la respuesta del certificado delante de las observaciones; sin respuesta, las deja como están. */
  function conCertificado(certificado, observaciones) {
    const resto = sinCertificado(observaciones);
    const respuesta = limpiar(certificado);
    return respuesta === '' ? limpiar(observaciones) : unir([`${ETIQUETA_CERTIFICADO}: ${respuesta}`, resto]);
  }

  /** Observaciones de un finiquito dentro de la ronda: motivo de baja, vacaciones y lo que se escriba. */
  function deFiniquito({ motivoBaja = '', vacaciones = '', observaciones = '' }) {
    const dias = limpiar(vacaciones);
    return unir([
      limpiar(motivoBaja),
      dias === '' ? '' : `Vacaciones pendientes: ${dias} ${dias === '1' ? 'día' : 'días'}`,
      limpiar(observaciones),
    ]);
  }

  raiz.App.observaciones = { conCertificado, deFiniquito };
})(typeof window !== 'undefined' ? window : globalThis);
