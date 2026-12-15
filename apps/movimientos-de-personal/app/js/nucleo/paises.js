/**
 * App.paises — los códigos de país de tres letras de los documentos de viaje (ISO 3166-1 alfa-3 y los especiales
 * de la MRZ). El código de nacionalidad de la MRZ no lleva dígito de control: un carácter mal leído («C0L»,
 * «SP», «R0U») pasaba sin avisar. `reparar` lo arregla solo si hay una única solución razonable y dice siempre
 * que tocó el código, para dejarlo en ámbar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { distancia } = raiz.App.textoOcr;

  const CODIGOS = new Set(
    (
      'AFG ALB DZA ASM AND AGO AIA ATA ATG ARG ARM ABW AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BMU BTN BOL BIH BWA BVT BRA IOT BRN ' +
      'BGR BFA BDI KHM CMR CAN CPV CYM CAF TCD CHL CHN CXR CCK COL COM COG COD COK CRI CIV HRV CUB CYP CZE DNK DJI DMA DOM ECU EGY SLV ' +
      'GNQ ERI EST ETH FLK FRO FJI FIN FRA GUF PYF ATF GAB GMB GEO DEU GHA GIB GRC GRL GRD GLP GUM GTM GGY GIN GNB GUY HTI HMD VAT HND ' +
      'HKG HUN ISL IND IDN IRN IRQ IRL IMN ISR ITA JAM JPN JEY JOR KAZ KEN KIR PRK KOR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX MAC ' +
      'MKD MDG MWI MYS MDV MLI MLT MHL MTQ MRT MUS MYT MEX FSM MDA MCO MNG MNE MSR MAR MOZ MMR NAM NRU NPL NLD ANT NCL NZL NIC NER NGA ' +
      'NIU NFK MNP NOR OMN PAK PLW PSE PAN PNG PRY PER PHL PCN POL PRT PRI QAT REU ROU RUS RWA SHN KNA LCA SPM VCT WSM SMR STP SAU SEN ' +
      'SRB SYC SLE SGP SVK SVN SLB SOM ZAF SGS SSD ESP LKA SDN SUR SJM SWZ SWE CHE SYR TWN TJK TZA THA TLS TGO TKL TON TTO TUN TUR TKM ' +
      'TCA TUV UGA UKR ARE GBR USA UMI URY UZB VUT VEN VNM VGB VIR WLF ESH YEM ZMB ZWE XKX XXA XXB XXX UNO UNA UNK GBD GBN GBO GBP GBS ' +
      'EUE D'
    ).split(' '),
  );
  // Lo que el OCR lee en lugar de una letra de un código de país.
  const CIFRA_A_LETRA = { 0: 'O', 1: 'I', 5: 'S', 8: 'B', 2: 'Z', 6: 'G', 4: 'A' };
  const LARGO_CODIGO = 3;
  const LARGO_SIN_UNA_LETRA = 2;

  /** ¿Las letras de `corta` están, en orden, dentro de `larga`? («SP» está en «ESP»). */
  function esSubsecuencia(corta, larga) {
    let siguiente = 0;
    for (const letra of larga) if (siguiente < corta.length && corta[siguiente] === letra) siguiente++;
    return siguiente === corta.length;
  }

  /** Un código de tres letras a distancia 1 de lo leído (si falta una letra, que lo leído esté dentro). */
  const sePareceA = (leido) => (codigo) =>
    codigo.length === LARGO_CODIGO &&
    (leido.length === LARGO_SIN_UNA_LETRA
      ? distancia(leido, codigo) === 1 && esSubsecuencia(leido, codigo)
      : leido.length === LARGO_CODIGO && distancia(leido, codigo) === 1);

  /**
   * El código corregido y qué se hizo: { codigo, reparado, conocido }. Si no hay una única solución razonable
   * devuelve lo leído con `conocido: false` y sin tocar.
   */
  function reparar(leido) {
    const letras = String(leido ?? '')
      .toUpperCase()
      .replace(/[^\p{L}\p{N}]/gu, '');
    if (CODIGOS.has(letras)) return { codigo: letras, reparado: false, conocido: true };
    const comoLetras = [...letras].map((caracter) => CIFRA_A_LETRA[caracter] ?? caracter).join('');
    if (CODIGOS.has(comoLetras)) return { codigo: comoLetras, reparado: true, conocido: true };
    const parecidos = [...CODIGOS].filter(sePareceA(comoLetras));
    if (parecidos.length === 1) return { codigo: parecidos[0], reparado: true, conocido: true };
    return { codigo: letras, reparado: false, conocido: false };
  }

  raiz.App.paises = { reparar };
})(typeof window !== 'undefined' ? window : globalThis);
