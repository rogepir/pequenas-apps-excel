/**
 * App.clasificadorSenalesPapeles — las señales de los demás papeles del clasificador por puntos (O-04, L-08 a
 * L-11): banco (IBAN válido, rótulos, título), Seguridad Social (NUSS con sus dos controles, sanitaria), nómina,
 * empadronamiento, extranjería, certificado de la UE, papeles que no hacen falta y SMS, más la geometría de la
 * tarjeta y los vetos que dejan a la vista las exclusiones entre tipos. Funciones puras; los pesos siguen la
 * escala de App.clasificadorSenales. Sin lista de marcas de bancos: lo que no dice «banco» lo dice su IBAN.
 */
(function (raiz) {
  'use strict';

  const { clasificadorTexto, clasificadorTipos, clasificadorSenales, clasificadorRotulos, buscadores } =
    raiz.App;
  const { TIPO } = clasificadorTipos;
  const { familia } = clasificadorTexto;
  const { frase, CUERPO_SOBRE_CABECERA } = clasificadorSenales;

  const LINEAS_SMS = 25;
  const PESO = Object.freeze({
    iban: 5,
    ibanSinValidar: 2,
    nussEtiquetado: 8,
    nussSuelto: 4,
    nomina: 5,
    sms: 4,
    tituloDeBanco: 6,
    padronEnCatalan: 6,
  });

  const BANCO_DURO = familia(
    'banco', 'bank', 'caja', 'titularidad', 'swift', 'bic', 'iban',
  ); // prettier-ignore
  const TITULO_BANCO = familia(
    'certificado de titularidad', 'certificat de titularitat', 'certificado bancario', 'certificat bancari',
    'titularidad de la cuenta',
  ); // prettier-ignore
  const APP_BANCO = familia('saldo', 'movimientos', 'copiar');
  const PISTAS_APP = familia(
    'mis cuentas', 'cuenta corriente', 'saldo', 'saldo disponible', 'movimientos', 'copiar iban', 'titular',
  ); // prettier-ignore
  const PISTAS_SS = familia(
    'seguridad social', 'afiliaci*', 'tesoreria', 'tgss', 'vida laboral', 'n a f', 'nuss', 'n u s s',
  ); // prettier-ignore
  const AFILIACION = familia('afiliaci*', 'nuss', 'n u s s');
  const TITULO_SS = familia(
    'seguridad social',
    'resolucion de afiliacion',
    'tesoreria general',
    'vida laboral',
  );
  const SANITARIA = familia(
    'tarjeta sanitaria', 'targeta sanitaria', 'sistema nacional de salud', 'sanitaria', 'sanitari', 'salut',
  ); // prettier-ignore
  const PISTAS_NOMINA = familia(
    'periodo de liquidacion', 'recibo de salarios', 'devengos', 'deducciones', 'c c c', 'cotizacion',
    'liquido a percibir', 'antiguedad', 'nomina', 'total devengado', 'salario base',
  ); // prettier-ignore
  const EMPADRONAMIENTO = familia('empadron*', 'padron municipal');
  const EXTRANJERIA = familia(
    'unidad de tramitacion', 'expedientes de extranjeria', 'oficina de extranjeria', 'extranjeria',
    'secretaria de estado de migraciones', 'gestion migratoria',
  ); // prettier-ignore
  const TITULO_EXTRANJERIA = familia('resguardo de extranjeria', 'resolucion de extranjeria');
  const PISTAS_EXTRANJERIA = familia('resguardo', 'extranjero!', 'autorizacion de residencia', 'expediente');
  const TITULO_UE = familia('registro de ciudadano', 'certificado de registro');
  const PISTAS_UE = familia('ciudadano de la ue', 'union europea', 'ciudadano');
  const NO_UTIL = familia(
    'solvencia', 'antecedentes penales', 'delitos de naturaleza sexual', 'delitos sexuales',
    'justificante de registro', 'solicitud de tramite', 'expone', 'solicita!',
  ); // prettier-ignore

  const SOLICITANTE = /\bsolicitante\b/;
  const CODIGO = /\bcodigo\b(?! postal)/;
  const NIE_ETIQUETADO = /\bn\.?\s?i\.?\s?e\.?\s*:?\s*([xyz]\d{7}[a-z])/i;

  // ---- banco (E30-E34) ------------------------------------------------------------------------------
  function senalesBanco(contexto, acumulador) {
    const textoPlano = contexto.lineas.join(' ');
    if (buscadores.iban(contexto.todo.preparadas).valor) acumulador.suma('E30', TIPO.BANCO, PESO.iban, true);
    else if (buscadores.formaDeIban(textoPlano)) acumulador.suma('E31', TIPO.BANCO, PESO.ibanSinValidar);
    acumulador.suma('E32', TIPO.BANCO, BANCO_DURO.grado(contexto.todo, 3));
    const titulo = 4;
    frase(contexto, acumulador, 'E33', TIPO.BANCO, TITULO_BANCO, titulo / CUERPO_SOBRE_CABECERA, titulo);
    if (contexto.esVertical && APP_BANCO.hay(contexto.todo)) acumulador.suma('E34', TIPO.BANCO, 1);
    // «Extracto de cuenta» o «titularidad de cuenta» delatan el papel aunque el IBAN salga roto.
    if (clasificadorRotulos.esDelBanco(textoPlano)) acumulador.suma('E35', TIPO.BANCO, PESO.tituloDeBanco);
  }

  /** ¿Es la captura de la app del banco y no su certificado? Varias palabras de la app y ningún título de certificado. */
  function esCapturaDeApp(contexto, acumulador) {
    const sinTitulo = !acumulador.hay('E33');
    return acumulador.hay('E34') || (sinTitulo && PISTAS_APP.cuenta(contexto.todo) >= 2);
  }

  // ---- Seguridad Social (E40-E43) -------------------------------------------------------------------
  function senalesSeguridadSocial(contexto, acumulador) {
    acumulador.suma('E40', TIPO.SEGURIDAD_SOCIAL, PISTAS_SS.grado(contexto.todo, 4));
    if (buscadores.nussEtiquetado(contexto.todo.preparadas).valor) {
      acumulador.suma('E41', TIPO.SEGURIDAD_SOCIAL, PESO.nussEtiquetado, true);
    } else if (buscadores.nussValidosDeTexto(contexto.todo.preparadas).size > 0) {
      acumulador.suma('E42', TIPO.SEGURIDAD_SOCIAL, PESO.nussSuelto, true);
    }
    frase(contexto, acumulador, 'E43', TIPO.SEGURIDAD_SOCIAL, SANITARIA, 3, 3);
    frase(contexto, acumulador, 'E44', TIPO.SEGURIDAD_SOCIAL, TITULO_SS, 0, 4); // el título solo cuenta arriba
  }

  // ---- nómina (E50) ---------------------------------------------------------------------------------
  function senalesNomina(contexto, acumulador) {
    const n = PISTAS_NOMINA.cuenta(contexto.todo);
    if (n === 0) return;
    acumulador.suma('E50', TIPO.NOMINA, n >= 2 ? PESO.nomina + (n - 2) : 1); // una sola pista no es nada
  }

  // ---- el resto (E60, E70-E72, E80-E82, E90-E91) ----------------------------------------------------
  function senalesExtranjeria(contexto, acumulador) {
    const titulo = 4;
    frase(
      contexto,
      acumulador,
      'E71',
      TIPO.EXTRANJERIA,
      TITULO_EXTRANJERIA,
      titulo,
      titulo * CUERPO_SOBRE_CABECERA,
    );
    acumulador.suma('E72', TIPO.EXTRANJERIA, PISTAS_EXTRANJERIA.grado(contexto.todo, 3));
    if (!EXTRANJERIA.hay(contexto.todo)) return;
    acumulador.suma('E70', TIPO.EXTRANJERIA, 3);
    const nie = NIE_ETIQUETADO.exec(contexto.lineas.join(' '));
    if (SOLICITANTE.test(contexto.todo.espaciado) || nie) acumulador.suma('E70b', TIPO.EXTRANJERIA, 3);
    if (nie && buscadores.documentoValido(nie[1])) acumulador.suma('E70c', TIPO.EXTRANJERIA, 2);
  }

  /** E80: pista de «no útil»: en cabecera 5; en el cuerpo 3 y +1 por cada otra pista distinta (tope 5). */
  function senalNoUtil(contexto, acumulador) {
    if (NO_UTIL.hay(contexto.cabecera)) return acumulador.suma('E80', TIPO.DESCARTABLE, 5, false, true);
    const n = NO_UTIL.cuenta(contexto.todo);
    if (n > 0) acumulador.suma('E80', TIPO.DESCARTABLE, Math.min(5, 3 + (n - 1)));
    return undefined;
  }

  /** SMS con un código de la Seguridad Social: corto, dice «código» (no «código postal») y no habla de afiliación. */
  function senalSms(contexto, acumulador) {
    const { todo } = contexto;
    if (contexto.lineas.length > LINEAS_SMS || !CODIGO.test(todo.espaciado)) return;
    if (todo.plano.includes('afili') || !PISTAS_SS.hay(todo)) return;
    acumulador.suma('E81', TIPO.DESCARTABLE, PESO.sms);
    if (contexto.esVertical) acumulador.suma('E82', TIPO.DESCARTABLE, 1);
  }

  function senalesOtros(contexto, acumulador) {
    const titulo = 3;
    frase(
      contexto,
      acumulador,
      'E60',
      TIPO.EMPADRONAMIENTO,
      EMPADRONAMIENTO,
      titulo,
      titulo * CUERPO_SOBRE_CABECERA,
    );
    // El volante en catalán («Padró Municipal»): el acento rompe la frase «padron municipal».
    if (clasificadorRotulos.esPadron(contexto.lineas.join(' '))) {
      acumulador.suma('E61', TIPO.EMPADRONAMIENTO, PESO.padronEnCatalan);
    }
    senalesExtranjeria(contexto, acumulador);
    frase(contexto, acumulador, 'E90', TIPO.CERTIFICADO_UE, TITULO_UE, 4, 4 * CUERPO_SOBRE_CABECERA);
    acumulador.suma('E91', TIPO.CERTIFICADO_UE, PISTAS_UE.grado(contexto.todo, 3));
    senalNoUtil(contexto, acumulador);
    senalSms(contexto, acumulador);
  }

  /** Aspecto de tarjeta: 1 punto a los tipos que son tarjeta y ya tienen otra evidencia; nunca decide solo. */
  function aspectoDeTarjeta(contexto, acumulador) {
    if (!contexto.esTarjeta) return;
    for (const tipo of [TIPO.ANVERSO, TIPO.REVERSO, TIPO.PERMISO, TIPO.SEGURIDAD_SOCIAL]) {
      if (acumulador.total(tipo) > 0) acumulador.suma('E09', tipo, 1);
    }
  }

  /**
   * Los vetos: lo que antes decidía el orden de una cascada de «si», escrito a la vista. Cada uno devuelve su
   * identificador solo si quitó algo.
   */
  function aplicarVetos(acumulador, contexto) {
    const vetos = [];
    const veto = (id, aplica, quita) => {
      if (aplica && quita()) vetos.push(id);
    };
    veto('V1', acumulador.hay('E50', 5), () => acumulador.quita(TIPO.BANCO, 'E30', 'E31', 'E34', 'E35')); // el IBAN de una nómina no hace un certificado
    veto('V2', acumulador.hay('E60') || acumulador.hay('E61'), () =>
      acumulador.quita(TIPO.BANCO, 'E30', 'E31', 'E35'),
    ); // ni el de un volante de empadronamiento
    veto('V3', acumulador.hay('E30'), () =>
      acumulador.quita(TIPO.DESCARTABLE, (e) => e.id !== 'E80' || !e.enCabecera),
    );
    veto('V5', acumulador.hay('E03'), () => acumulador.quita(TIPO.PASAPORTE)); // un visado pasa por la 2.ª línea de un pasaporte
    veto('V6', acumulador.hay('E81'), () => acumulador.quita(TIPO.SEGURIDAD_SOCIAL, 'E40', 'E44')); // un SMS no es un papel de la SS
    veto(
      'V4',
      ['E01', 'E02', 'E03'].some((id) => acumulador.hay(id)),
      () => acumulador.quita(TIPO.DESCARTABLE),
    );
    // Con el título «pasaporte» los rótulos de apellidos, nombre o sexo son del pasaporte, no de un DNI.
    veto('V7', acumulador.hay('E15'), () => acumulador.quita(TIPO.ANVERSO, 'E05', 'E07', 'E08'));
    // La tarjeta sanitaria cita la Seguridad Social pero no lleva un NUSS: sin «afiliación» ni «NUSS» no es un papel de afiliación.
    veto('V8', acumulador.hay('E43') && !AFILIACION.hay(contexto.todo), () =>
      acumulador.quita(TIPO.SEGURIDAD_SOCIAL),
    );
    return vetos;
  }

  /** Las señales de papeles de una página. */
  function senalesDePapeles(contexto, acumulador) {
    senalesBanco(contexto, acumulador);
    senalesSeguridadSocial(contexto, acumulador);
    senalesNomina(contexto, acumulador);
    senalesOtros(contexto, acumulador);
  }

  raiz.App.clasificadorSenalesPapeles = { senalesDePapeles, aplicarVetos, aspectoDeTarjeta, esCapturaDeApp };
})(typeof window !== 'undefined' ? window : globalThis);
