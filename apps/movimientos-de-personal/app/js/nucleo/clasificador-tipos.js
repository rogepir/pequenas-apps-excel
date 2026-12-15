/**
 * App.clasificadorTipos — los tipos de página que distingue el clasificador (O-04, L-07 a L-11) y cómo se
 * llama cada uno ante la persona. Datos sin lógica.
 */
(function (raiz) {
  'use strict';

  const TIPO = Object.freeze({
    ANVERSO: 'identidad-anverso',
    REVERSO: 'identidad-reverso',
    PASAPORTE: 'pasaporte',
    VISADO: 'visado',
    PERMISO: 'permiso-conduccion',
    EXTRANJERIA: 'extranjeria',
    CERTIFICADO_UE: 'certificado-ue',
    BANCO: 'banco',
    BANCO_APP: 'banco-app',
    SEGURIDAD_SOCIAL: 'seguridad-social',
    NOMINA: 'nomina',
    EMPADRONAMIENTO: 'empadronamiento',
    DESCARTABLE: 'descartable',
    OTRO: 'otro',
  });

  /** Cómo se llama cada tipo de página ante la persona. */
  const ROTULO = Object.freeze({
    [TIPO.ANVERSO]: 'Documento de identidad (anverso)',
    [TIPO.REVERSO]: 'Documento de identidad (reverso)',
    [TIPO.PASAPORTE]: 'Pasaporte',
    [TIPO.VISADO]: 'Visado',
    [TIPO.PERMISO]: 'Permiso de conducción',
    [TIPO.EXTRANJERIA]: 'Resguardo de extranjería',
    [TIPO.CERTIFICADO_UE]: 'Certificado de la UE',
    [TIPO.BANCO]: 'Certificado del banco',
    [TIPO.BANCO_APP]: 'Captura de la app del banco',
    [TIPO.SEGURIDAD_SOCIAL]: 'Seguridad Social',
    [TIPO.NOMINA]: 'Nómina',
    [TIPO.EMPADRONAMIENTO]: 'Volante de empadronamiento',
    [TIPO.DESCARTABLE]: 'Papel que no hace falta',
    [TIPO.OTRO]: 'Documento no reconocido',
  });

  /** Los tipos que se puntúan, en el orden que deshace los empates (el de «otro» es lo que queda si nadie convence). */
  const PUNTUABLES = Object.freeze([
    TIPO.REVERSO,
    TIPO.ANVERSO,
    TIPO.PASAPORTE,
    TIPO.VISADO,
    TIPO.PERMISO,
    TIPO.EXTRANJERIA,
    TIPO.CERTIFICADO_UE,
    TIPO.BANCO,
    TIPO.SEGURIDAD_SOCIAL,
    TIPO.NOMINA,
    TIPO.EMPADRONAMIENTO,
    TIPO.DESCARTABLE,
  ]);

  /** Los papeles que dan una cuenta bancaria: el certificado y la captura de la app. */
  const TIPOS_DE_BANCO = Object.freeze([TIPO.BANCO, TIPO.BANCO_APP]);

  /** Anverso y reverso de un mismo documento no se estorban: pueden ir juntos en una página. */
  const sonCompatibles = (a, b) =>
    (a === TIPO.ANVERSO && b === TIPO.REVERSO) || (a === TIPO.REVERSO && b === TIPO.ANVERSO);

  raiz.App.clasificadorTipos = { TIPO, ROTULO, PUNTUABLES, TIPOS_DE_BANCO, sonCompatibles };
})(typeof window !== 'undefined' ? window : globalThis);
