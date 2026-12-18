/**
 * App.pasaporteRotulos — la página de datos de un pasaporte leída por sus rótulos bilingües («Apellidos/Surname»,
 * «Fecha de vencimiento/Date of expiry»…). La banda del pasaporte se lee a menudo mal (relleno comido, una letra por
 * otra), pero los datos van también impresos con su rótulo y el OCR los lee bien. Cada rótulo se empareja con el
 * valor de debajo por posición (App.rotuloValor). La página se reconoce por su contenido: al menos tres rótulos de
 * datos, uno en inglés (el DNI y el certificado de NIE los llevan solo en castellano) y la palabra «passport» (la
 * tarjeta de identidad de la UE lleva los mismos rótulos en inglés pero dice «identity card»). Un pasaporte nunca da
 * DNI/NIE ni domicilio. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { rotuloValor, parecido } = raiz.App;
  const { plano } = rotuloValor;
  const { clave } = raiz.Kit.texto;

  const TIPO = Object.freeze({
    NINGUNO: '',
    APELLIDOS: 'apellidos',
    NOMBRES: 'nombres',
    NACIONALIDAD: 'nacionalidad',
    NACIMIENTO: 'nacimiento',
    SEXO: 'sexo',
    VENCIMIENTO: 'vencimiento',
    EXPEDICION: 'expedicion',
    CODIGO: 'codigo',
    NUMERO: 'numero',
    LUGAR: 'lugar',
    OTRO: 'otro',
  });

  // «largos»: se admite una letra mal leída; «cortos»: solo iguales (una media palabra de tres letras casaría con todo).
  const ROTULOS = [
    [TIPO.APELLIDOS, ['APELLIDOS', 'SURNAME', 'SURNAMES'], ['NOM', 'APELLIDO']],
    [TIPO.LUGAR, ['LUGARDENACIMIENTO', 'PLACEOFBIRTH', 'LIEUDENAISSANCE', 'LUGARNACIMIENTO'], []],
    [
      TIPO.NACIMIENTO,
      ['FECHADENACIMIENTO', 'DATEOFBIRTH', 'DATEDENAISSANCE', 'FECHANACIMIENTO', 'NACIMIENTO', 'NAISSANCE'],
      [],
    ],
    [TIPO.NOMBRES, ['NOMBRES', 'NOMBRE', 'GIVENNAMES', 'GIVENNAME', 'FORENAMES', 'PRENOMS', 'PRENOM'], []],
    [TIPO.NACIONALIDAD, ['NACIONALIDAD', 'NATIONALITY', 'NATIONALITE', 'NACIONALIDADE'], []],
    [TIPO.SEXO, [], ['SEXO', 'SEX', 'SEXE']],
    [
      TIPO.VENCIMIENTO,
      [
        'FECHADEVENCIMIENTO',
        'DATEOFEXPIRY',
        'FECHADECADUCIDAD',
        'DATEOFEXPIRATION',
        'DATEDEXPIRATION',
        'VENCIMIENTO',
        'CADUCIDAD',
        'EXPIRY',
        'EXPIRATION',
        'EXPIRACION',
        'VALIDUNTIL',
        'VALIDTHROUGH',
        'SCADENZA',
      ],
      [],
    ],
    [
      TIPO.EXPEDICION,
      [
        'FECHADEEXPEDICION',
        'DATEOFISSUE',
        'DATEDELIVRANCE',
        'FECHADEEMISION',
        'EXPEDICION',
        'EMISION',
        'DELIVRANCE',
      ],
      ['ISSUE'],
    ],
    [TIPO.CODIGO, ['CODIGO'], ['CODE', 'COD']],
    [
      TIPO.NUMERO,
      [
        'PASAPORTENO',
        'PASSPORTNO',
        'PASAPORTEN',
        'PASSPORTNUMBER',
        'NUMERODEPASAPORTE',
        'PASSEPORTNO',
        'PASSEPORTN',
      ],
      [],
    ],
    [
      TIPO.OTRO,
      [
        'AUTORIDAD',
        'AUTHORITY',
        'AUTORITE',
        'SIGNATURE',
        'OBSERVACIONES',
        'TITULAR',
        'PASAPORTE',
        'PASSPORT',
      ],
      ['TIPO', 'TYPE', 'FIRMA', 'HOLDER'],
    ],
  ];

  const PARECIDO_MINIMO = 0.8; // parecido mínimo con un rótulo
  const MARGEN_ENTRE_FECHAS = 0.06; // «vencimiento» y «expedición» se parecen: tiene que haber esta diferencia
  const DIFERENCIA_DE_LARGO = 3;
  const MIN_LETRAS_DE_MITAD = 4;
  const MIN_ROTULOS_DE_DATOS = 3;
  const DE_DATOS = [
    TIPO.APELLIDOS,
    TIPO.NOMBRES,
    TIPO.NACIONALIDAD,
    TIPO.NACIMIENTO,
    TIPO.SEXO,
    TIPO.VENCIMIENTO,
    TIPO.EXPEDICION,
    TIPO.NUMERO,
    TIPO.LUGAR,
  ];
  const EN_INGLES = [
    'SURNAME',
    'GIVENNAME',
    'NATIONALITY',
    'DATEOFBIRTH',
    'DATEOFEXPIRY',
    'DATEOFISSUE',
    'PLACEOFBIRTH',
    'PASSPORTNO',
  ];
  const BILINGUE = /^[^/\d]*[A-Za-z]{4}[^/\d]*\/[^/\d]*[A-Za-z]{3}/;
  const mayusculas = (texto) => clave(texto).toUpperCase();

  /** Qué rótulo es un texto y con qué parecido: { tipo, puntos }. Un vencimiento nunca se toma por una expedición. */
  function rotulo(texto) {
    const llano = plano(texto);
    if (!llano) return { tipo: TIPO.NINGUNO, puntos: 0 };
    const mitades = mayusculas(texto).split(/[/|]/).map(plano).filter(Boolean);
    const puntos = ROTULOS.map(([tipo, largos, cortos]) => {
      let mejor = cortos.some((corto) => llano === corto || mitades.includes(corto)) ? 1 : 0;
      for (const largo of largos) {
        if (llano.includes(largo)) return { tipo, puntos: 1 };
        for (const mitad of mitades) {
          const cerca = Math.abs(mitad.length - largo.length) <= DIFERENCIA_DE_LARGO;
          if (cerca && mitad.length >= MIN_LETRAS_DE_MITAD)
            mejor = Math.max(mejor, parecido.ratio(mitad, largo));
        }
      }
      return { tipo, puntos: mejor };
    });
    const ordenados = puntos.filter((p) => p.puntos >= PARECIDO_MINIMO).sort((a, b) => b.puntos - a.puntos);
    if (ordenados.length === 0) return { tipo: TIPO.NINGUNO, puntos: 0 };
    const [primero] = ordenados;
    const esFecha = (t) => t === TIPO.VENCIMIENTO || t === TIPO.EXPEDICION;
    const confundible = ordenados.some(
      (o) => o.tipo !== primero.tipo && esFecha(o.tipo) && primero.puntos - o.puntos < MARGEN_ENTRE_FECHAS,
    );
    return esFecha(primero.tipo) && confundible ? { tipo: TIPO.OTRO, puntos: 0 } : primero;
  }

  const esRotulo = (texto) => rotulo(texto).tipo !== TIPO.NINGUNO || BILINGUE.test(clave(texto));

  /** ¿Es la página de datos de un pasaporte? Por su contenido, no por el tipo que le dé el clasificador. */
  function esPasaporte(cajas) {
    const tipos = new Set();
    let ingles = false;
    let pasaporte = false;
    for (const { texto } of cajas) {
      const llano = plano(texto);
      if (!llano) continue;
      const { tipo } = rotulo(texto);
      if (DE_DATOS.includes(tipo)) tipos.add(tipo);
      if (EN_INGLES.some((frase) => llano.includes(frase))) ingles = true;
      if (llano.includes('PASSPORT') || llano.includes('PASSEPORT')) pasaporte = true;
    }
    return tipos.size >= MIN_ROTULOS_DE_DATOS && ingles && pasaporte;
  }

  raiz.App.pasaporteRotulos = { TIPO, rotulo, esRotulo, esPasaporte };
})(typeof window !== 'undefined' ? window : globalThis);
