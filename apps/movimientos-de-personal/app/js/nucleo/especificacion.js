/**
 * App.especificacion — qué campos pide cada pantalla y cuáles son obligatorios (M-08).
 * Una «especificación» es una lista ordenada de { clave, requerido, etiqueta?, lista? }; la etiqueta y la lista
 * solo aparecen cuando la pantalla las cambia respecto a App.campos (p. ej. «Fecha de efecto»).
 */
(function (raiz) {
  'use strict';

  const { CAMPOS, MOTIVOS_ALTA } = raiz.App.campos;
  const ORDEN = Object.keys(CAMPOS);
  const IDENTIDAD = ['apellidos', 'nombre', 'dni'];
  const MOTIVO_CON_FIN = 'Alta y baja';
  const MOTIVO_FINIQUITO = 'Finiquito';

  const PANTALLA_ALTA = {
    requeridos: [
      'caducidad',
      'nacimiento',
      'sexo',
      'nacionalidad',
      'domicilio',
      'cp',
      'poblacion',
      'provincia',
      'nuss',
      'iban',
      'centro',
      'puesto',
      'tipoContrato',
      'jornada',
      'inicio',
      'convenio',
      'certificado',
    ],
    opcionales: ['telefono', 'correo', 'estudios', 'estadoCivil', 'observaciones'],
  };

  const PANTALLA_FINIQUITO = {
    requeridos: ['fin', 'motivoBaja', 'enIT'],
    opcionales: ['centro', 'vacaciones', 'observaciones'],
    etiquetas: { fin: 'Fecha de baja' },
  };

  const CAMPOS_DEL_ALTA_EN_RONDA = [
    'caducidad',
    'nacimiento',
    'nuss',
    'iban',
    'centro',
    'puesto',
    'tipoContrato',
    'jornada',
    'inicio',
  ];

  /** M-08: para cada motivo, los campos que necesita. El certificado se añade solo si el motivo lo pregunta. */
  const MOVIMIENTOS = {
    'Alta y baja': { requeridos: [...CAMPOS_DEL_ALTA_EN_RONDA, 'fin'], opcionales: ['observaciones'] },
    'Alta sin fin': { requeridos: CAMPOS_DEL_ALTA_EN_RONDA, opcionales: ['observaciones'] },
    [MOTIVO_FINIQUITO]: {
      requeridos: ['centro', 'fin', 'motivoBaja'],
      opcionales: ['vacaciones', 'observaciones'],
      etiquetas: { fin: 'Fecha de baja' },
    },
    'Cambio de jornada': {
      requeridos: ['centro', 'jornada', 'inicio'],
      opcionales: ['observaciones'],
      etiquetas: { jornada: 'Nueva jornada (h/semana)', inicio: 'Fecha de efecto' },
    },
    'Cambio de categoría': {
      requeridos: ['centro', 'puesto', 'inicio'],
      opcionales: ['observaciones'],
      etiquetas: { puesto: 'Nueva categoría', inicio: 'Fecha de efecto' },
    },
    Prórroga: {
      requeridos: ['centro', 'inicio', 'fin'],
      opcionales: ['observaciones'],
      etiquetas: { inicio: 'Prórroga desde', fin: 'Nueva fecha de fin' },
    },
    'Transformación de contrato': {
      requeridos: ['centro', 'tipoContrato', 'inicio'],
      opcionales: ['jornada', 'fin', 'observaciones'],
      etiquetas: { tipoContrato: 'Nuevo tipo de contrato', inicio: 'Fecha de efecto' },
    },
    'Cambio de centro': {
      requeridos: ['centro', 'inicio'],
      opcionales: ['observaciones'],
      etiquetas: { centro: 'Centro nuevo', inicio: 'Fecha de efecto' },
    },
  };

  function pideCertificado(motivo) {
    const encontrado = raiz.App.datos.motivos.find((elemento) => elemento.nombre === motivo);
    return Boolean(encontrado && encontrado.pideCertificado);
  }

  /** Construye la lista ordenada según el orden de App.campos. `extra` cambia etiqueta o lista de una clave. */
  function construir(requeridos, opcionales, extra = {}) {
    const marcados = [
      ...requeridos.map((clave) => ({ clave, requerido: true })),
      ...opcionales.map((clave) => ({ clave, requerido: false })),
    ];
    return marcados
      .map((elemento) => ({ ...elemento, ...extra[elemento.clave] }))
      .sort((a, b) => ORDEN.indexOf(a.clave) - ORDEN.indexOf(b.clave));
  }

  const comoExtra = (etiquetas = {}) =>
    Object.fromEntries(Object.entries(etiquetas).map(([clave, etiqueta]) => [clave, { etiqueta }]));

  /** Pantalla «Alta»: todos los datos del trabajador y del contrato. «Alta y baja» exige fecha de fin. */
  function alta(motivo) {
    const requeridos = [...IDENTIDAD, 'motivo', ...PANTALLA_ALTA.requeridos];
    const opcionales = [...PANTALLA_ALTA.opcionales];
    if (motivo === MOTIVO_CON_FIN) requeridos.push('fin');
    else if (!MOTIVOS_ALTA.includes(motivo)) opcionales.push('fin');
    const extra = { motivo: { etiqueta: 'Motivo del alta', lista: 'motivosAlta' } };
    return construir(requeridos, opcionales, extra);
  }

  /** Pantalla «Finiquito»: el trabajador y los datos de la baja (las líneas de importes van aparte). */
  function finiquito() {
    return construir(
      [...IDENTIDAD, ...PANTALLA_FINIQUITO.requeridos],
      PANTALLA_FINIQUITO.opcionales,
      comoExtra(PANTALLA_FINIQUITO.etiquetas),
    );
  }

  /** Una persona de la ronda de movimientos: el motivo va primero y decide el resto de campos. */
  function movimiento(motivo) {
    const motivoElegido = MOVIMIENTOS[motivo];
    const base = [{ clave: 'motivo', requerido: true }];
    if (!motivoElegido) return [...base, ...construir(IDENTIDAD, [])];
    const requeridos = [...IDENTIDAD, ...motivoElegido.requeridos];
    if (pideCertificado(motivo)) requeridos.push('certificado');
    return [...base, ...construir(requeridos, motivoElegido.opcionales, comoExtra(motivoElegido.etiquetas))];
  }

  /** Definición completa de un elemento de la especificación (App.campos más los cambios de la pantalla). */
  function definicion(elemento) {
    return {
      ...CAMPOS[elemento.clave],
      ...(elemento.etiqueta && { etiqueta: elemento.etiqueta }),
      ...(elemento.lista && { lista: elemento.lista }),
    };
  }

  raiz.App.especificacion = {
    IDENTIDAD,
    MOTIVO_FINIQUITO,
    MOVIMIENTOS,
    alta,
    finiquito,
    movimiento,
    definicion,
  };
})(typeof window !== 'undefined' ? window : globalThis);
