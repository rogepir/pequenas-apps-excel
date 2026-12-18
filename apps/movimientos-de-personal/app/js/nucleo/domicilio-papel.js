/**
 * App.domicilioPapel — de qué papel salen las líneas de un domicilio. Un papel que habla del «domicilio social» de
 * una empresa o entidad no da el de la persona (la población y el código postal de la sede saldrían como los del
 * trabajador); y el reverso de un documento de identidad lleva siempre la banda de lectura y el lugar de
 * nacimiento, mientras que un papel cualquiera que diga «domicilio» o «address» no. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { mrzLineas } = raiz.App;
  const { clave, limpiar } = raiz.Kit.texto;

  const DE_EMPRESA = [
    'domiciliosocial',
    'domicilisocial',
    'domiciliofiscal',
    'domicilifiscal',
    'domiciliodelaentidad',
    'domiciliodelaentitat',
    'sedesocial',
  ];
  const SENALES_DE_REVERSO = [
    'nacimiento',
    'naciwiento',
    'naixement',
    'placeofbirth',
    'hijoa',
    'filla',
    'idesp',
  ];

  const planoDe = (lineas) => clave(lineas.join(' ')).replace(/[^a-z0-9]/g, '');

  /** ¿Habla el papel del domicilio de una empresa o entidad? */
  const esDeEmpresa = (lineas) => DE_EMPRESA.some((frase) => planoDe(lineas).includes(frase));

  /** ¿Parece el reverso de un documento de identidad? Con una señal basta: no se pide que todo se haya leído. */
  function pareceReversoDeIdentidad(lineas) {
    if (lineas.some((linea) => mrzLineas.parecida(limpiar(linea)))) return true;
    const plano = planoDe(lineas);
    return SENALES_DE_REVERSO.some((senal) => plano.includes(senal));
  }

  raiz.App.domicilioPapel = { esDeEmpresa, pareceReversoDeIdentidad };
})(typeof window !== 'undefined' ? window : globalThis);
