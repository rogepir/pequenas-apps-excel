/**
 * App.buscadoresBanco — el IBAN y el NUSS dentro del texto de una página, y cuándo se pueden dar por buenos.
 * El control (mod 97) solo no basta: de cada 97 rachas cualesquiera una cuadra por azar, y «ENTIDAD 24…» seguido
 * de otro renglón de cifras es un «IBAN de Andorra» perfecto. Por eso el código de país no puede ser el final
 * de otra palabra, un IBAN de otro país va en un solo renglón y a revisar, y con dos cuentas distintas en el
 * papel no se sabe cuál es: también a revisar. Igual con el NUSS: una fecha pegada no cuenta y solo una racha de
 * exactamente 12 cifras, única y de una provincia que existe, queda sin duda. Funciones puras; las líneas son
 * las de App.textoOcr.preparar. Cada buscador devuelve `dudoso` (una frase) cuando el dato debe revisarse.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const { identificadores, textoOcr } = raiz.App;
  const { clave } = raiz.Kit.texto;

  // Largo del IBAN de cada país (una pista por país: sin ella un IBAN con basura detrás no se corta bien).
  const LARGO_IBAN = Object.freeze({
    ES: 24, PT: 25, FR: 27, IT: 27, DE: 22, GB: 22, NL: 18, BE: 16, AD: 24, AT: 20, CH: 21, IE: 22, LU: 20,
    MC: 27, PL: 28, RO: 24, BG: 22, GR: 27, MA: 28, SA: 24, DK: 18, SE: 24, NO: 15, FI: 18, CZ: 24, SK: 24,
    HU: 28, HR: 21, SI: 19, LT: 20, LV: 21, EE: 20, MT: 31, CY: 28, UA: 29, BR: 29, DO: 28,
  }); // prettier-ignore
  const INICIO_IBAN = /[A-Z]{2}\d{2}/g;
  const LARGO_PAIS = 2;
  const SOBRAN_EN_IBAN = /[\s-]/;
  const PALABRA_IBAN = 'IBAN';

  const AVISO_IBAN = Object.freeze({
    extranjero: 'IBAN de otro país: comprueba que es la cuenta del trabajador.',
    varios: 'Hay más de una cuenta en el mismo papel: comprueba que es la del trabajador.',
    sConCinco: 'La «S» de «ES» se ha leído como un 5: comprueba el IBAN contra el papel.',
  });

  const esLetra = (caracter) => /\p{L}/u.test(caracter ?? '');
  const sinSeparadores = (texto) => [...texto].map((c, i) => [c, i]).filter(([c]) => !SOBRAN_EN_IBAN.test(c));

  /** ¿El IBAN es válido (mod 97 y largo de su país)? Devuelve su valor agrupado o ''. */
  function ibanValido(candidato) {
    const comprobado = identificadores.iban(candidato);
    return comprobado.estado === ESTADO.VALIDO ? comprobado.valor : '';
  }

  /**
   * Los IBAN de otro país del texto: país conocido, mod 97 correcto, todo en un renglón y con el código de país
   * al principio de una palabra (o justo tras la palabra «IBAN»): «ENTIDAD 24 …» no es un IBAN de Andorra.
   */
  function ibanesExtranjeros(texto) {
    const mayus = texto.toUpperCase();
    const piezas = sinSeparadores(mayus);
    const compacto = piezas.map(([c]) => c).join('');
    const hallados = [];
    for (const inicio of compacto.matchAll(INICIO_IBAN)) {
      const pais = inicio[0].slice(0, LARGO_PAIS);
      const largo = LARGO_IBAN[pais];
      if (!largo || pais === 'ES' || inicio.index + largo > compacto.length) continue;
      const candidato = compacto.slice(inicio.index, inicio.index + largo);
      if (!/^[A-Z0-9]+$/.test(candidato) || !ibanValido(candidato)) continue;
      const desde = piezas[inicio.index][1];
      const hasta = piezas[inicio.index + largo - 1][1];
      const enUnRenglon = !mayus.slice(desde, hasta).includes('\n');
      const finDeOtraPalabra =
        esLetra(mayus[desde - 1]) && !compacto.slice(0, inicio.index).endsWith(PALABRA_IBAN);
      if (enUnRenglon && !finDeOtraPalabra) hallados.push(ibanValido(candidato));
    }
    return hallados;
  }

  // ---- IBAN español con erratas de OCR ------------------------------------------------------------
  const CARACTER_NUMERICO = '[0-9OQDILSBZG|]'; // letras que el OCR confunde con cifras
  const LARGO_IBAN_CIFRAS = 22;
  const espanolConErratas = (prefijo) => new RegExp(`${prefijo}(?=(${CARACTER_NUMERICO}{22}))`, 'g');
  const IBAN_ES = espanolConErratas('ES');
  const IBAN_E5 = espanolConErratas('E5');
  const IBAN_ESPANOL = new RegExp(`E[S5]${CARACTER_NUMERICO}{22}`);

  const compactas = (lineas) => lineas.map((linea) => linea.texto.toUpperCase().replace(/[^A-Z0-9|!]/g, ''));
  /** Cada renglón solo y pegado al siguiente: un IBAN puede partirse en dos renglones. */
  const juntas = (lineas) => {
    const solas = compactas(lineas);
    return [...solas, ...solas.slice(1).map((linea, i) => solas[i] + linea)];
  };

  /** Los IBAN españoles que cuadran (con las letras de cifra corregidas) con el prefijo dado. */
  function espanoles(lineas, patron) {
    const hallados = [];
    for (const compacta of juntas(lineas)) {
      for (const hallado of compacta.matchAll(patron)) {
        const cifras = textoOcr.comoCifras(hallado[1].slice(0, LARGO_IBAN_CIFRAS));
        const valido = ibanValido(`ES${cifras}`);
        if (valido) hallados.push({ valor: valido, leido: `ES${hallado[1]}` });
      }
    }
    return hallados;
  }

  const unicos = (valores) => [...new Set(valores)];

  /**
   * El IBAN de la página del banco, en grupos de 4: el español con sus erratas corregidas y, si no, el de otro
   * país (siempre `dudoso`). Con más de una cuenta distinta se da la primera, `dudoso`; con «E5» por «ES» (solo
   * si no hay otro) también. Si ninguno cuadra, `leido` trae lo que parecía un IBAN, para avisar.
   * @returns {{valor: string, leido: string, dudoso: string}}
   */
  function iban(lineas) {
    const texto = lineas.map((linea) => linea.texto).join('\n');
    const propios = espanoles(lineas, IBAN_ES);
    const ajenos = ibanesExtranjeros(texto);
    const distintos = unicos([...propios.map((p) => p.valor), ...ajenos]);
    if (distintos.length > 0) {
      const primero = propios[0] ?? { valor: ajenos[0], leido: ajenos[0] };
      const dudoso =
        distintos.length > 1 ? AVISO_IBAN.varios : propios.length === 0 ? AVISO_IBAN.extranjero : '';
      return { valor: primero.valor, leido: primero.leido, dudoso };
    }
    const conCinco = espanoles(lineas, IBAN_E5);
    if (unicos(conCinco.map((c) => c.valor)).length === 1) {
      return { valor: conCinco[0].valor, leido: conCinco[0].leido, dudoso: AVISO_IBAN.sConCinco };
    }
    return { valor: '', leido: juntas(lineas).find((c) => IBAN_ESPANOL.test(c)) ?? '', dudoso: '' };
  }

  // ---- NUSS -----------------------------------------------------------------------------------------
  // Palabras con las que un papel habla de la Seguridad Social: sin ellas no se da por bueno un número suelto.
  const CONTEXTO_SS = [
    'seguridad social',
    'afiliacion',
    'n a f',
    'naf',
    'n u s s',
    'nuss',
    'tesoreria',
    'tgss',
    'vida laboral',
  ];
  const NUSS_SUELTO = /(?<!\d)\d{2}[\s/\-.]?\d{8}[\s/\-.]?\d{2}(?!\d)/g;
  const PROVINCIA_MAXIMA = 53; // 01-53; el 66 (Seguridad Social del exterior) no cuenta como número seguro
  const SOLO_CIFRAS = /\D/g;
  // Una fecha pegada al número («09/05/1969 087886431179») aporta ventanas de 12 cifras que cuadran por azar.
  const FECHA_SUELTA = /(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?!\d)/g;
  // Palabras que anuncian el NUSS: el número va en su línea o en la siguiente.
  const ANCLAS_NUSS = [...CONTEXTO_SS, 'siguiente'];
  const TARJETA_SANITARIA = ['tarjeta sanitaria', 'sanitaria'];
  const SEPARADOR_DE_NUMERO = '[\\s/.\\-]?'; // un NUSS se escribe con espacios, barras, guiones o puntos
  const NUMERO_LARGO = new RegExp(
    `${CARACTER_NUMERICO}(?:${SEPARADOR_DE_NUMERO}${CARACTER_NUMERICO}){11,}`,
    'g',
  );
  const LARGO_NUSS = 12;
  const AVISO_NUSS =
    'Nº Seguridad Social: el dígito de control cuadra, pero hay más cifras alrededor, otro número válido o la provincia no existe: compruébalo.';

  const textoPlano = (lineas) => lineas.map((linea) => linea.texto).join(' ');
  const sinSignos = (texto) => clave(texto).replace(/[^a-z0-9]+/g, ' ');

  /** ¿El texto habla de la Seguridad Social? (por sus palabras, con las siglas separadas por puntos o no). */
  function hayContextoSs(lineas) {
    const texto = ` ${sinSignos(textoPlano(lineas))} `;
    return CONTEXTO_SS.some(
      (palabra) => texto.includes(` ${palabra} `) || texto.includes(palabra.replace(/ /g, '')),
    );
  }

  /** Los NUSS de 12 cifras con su control y su provincia 01-53 que hay en el texto, sin etiqueta ni contexto. */
  function nussValidosDeTexto(lineas) {
    const validos = new Set();
    for (const hallado of textoPlano(lineas).matchAll(NUSS_SUELTO)) {
      const cifras = hallado[0].replace(SOLO_CIFRAS, '');
      const comprobado = identificadores.nuss(cifras);
      if (comprobado.estado === ESTADO.VALIDO && Number(cifras.slice(0, 2)) <= PROVINCIA_MAXIMA) {
        validos.add(cifras);
      }
    }
    return validos;
  }

  /**
   * El NUSS de una página que habla de la Seguridad Social aunque la etiqueta y el número estén lejos
   * (recorte de nómina). Solo se da si hay uno, y uno solo, con 12 cifras, provincia 01-53 y control correcto.
   */
  function nussSuelto(lineas) {
    if (!hayContextoSs(lineas)) return '';
    const validos = nussValidosDeTexto(lineas);
    return validos.size === 1 ? [...validos][0] : '';
  }

  const esTarjetaSanitaria = (linea) => textoOcr.contiene([linea], TARJETA_SANITARIA);

  const TROZOS_DE_NUMERO = /[\s/.-]+/;
  const TIENE_CIFRA = /\d/;

  /** El número sin los trozos de los extremos que no llevan ninguna cifra («l» de «Social», «O» suelta): no son parte de él. */
  function sinLetrasSueltas(trozo) {
    const partes = trozo.split(TROZOS_DE_NUMERO);
    while (partes.length > 0 && !TIENE_CIFRA.test(partes[0])) partes.shift();
    while (partes.length > 0 && !TIENE_CIFRA.test(partes[partes.length - 1])) partes.pop();
    return partes.join('');
  }

  /** Los dígitos de cada número largo de una línea, sin fechas, con los separadores quitados y las letras vueltas cifras. */
  function numerosLargos(texto) {
    const sinFechas = texto.toUpperCase().replace(FECHA_SUELTA, ' ');
    return (sinFechas.match(NUMERO_LARGO) ?? [])
      .map((trozo) => textoOcr.comoCifras(sinLetrasSueltas(trozo)))
      .filter((cifras) => cifras.length >= LARGO_NUSS);
  }

  /** Las ventanas de 12 dígitos de un número: él mismo si mide 12; si no, la primera, la última y las de en medio. */
  function ventanasDeNuss(cifras) {
    const ultima = cifras.length - LARGO_NUSS;
    const inicios = [0, ultima, ...Array.from({ length: Math.max(ultima - 1, 0) }, (_, i) => i + 1)];
    return [...new Set(inicios)].map((inicio) => cifras.slice(inicio, inicio + LARGO_NUSS));
  }

  /** Los números largos de la línea de una palabra ancla y de la siguiente, sin tarjeta sanitaria. */
  function candidatosDeNuss(lineas) {
    return lineas.flatMap((linea, i) => {
      if (!textoOcr.contiene([linea], ANCLAS_NUSS) || esTarjetaSanitaria(linea)) return [];
      const cerca = [linea, lineas[i + 1]].filter((l) => l && !esTarjetaSanitaria(l));
      return cerca.flatMap((l) => numerosLargos(l.texto));
    });
  }

  const nussDeVentana = (cifras) =>
    ventanasDeNuss(cifras)
      .map((ventana) => identificadores.nuss(ventana))
      .find((nuss) => nuss.estado === ESTADO.VALIDO);

  /**
   * El primer NUSS (de la mejor ventana de 12 dígitos) con su control y su provincia correctos; si no, lo leído
   * para avisar. `dudoso` si la racha no mide exactamente 12 cifras, si hay otro NUSS válido distinto o si la
   * provincia no es 01-53: con más cifras de las debidas una ventana puede cuadrar por azar.
   * @returns {{valor: string, leido: string, dudoso: string}}
   */
  function nussEtiquetado(lineas) {
    const candidatos = candidatosDeNuss(lineas);
    const validos = candidatos
      .map((cifras) => ({ cifras, nuss: nussDeVentana(cifras) }))
      .filter((c) => c.nuss);
    if (validos.length === 0) {
      return { valor: '', leido: candidatos[0]?.slice(0, LARGO_NUSS) ?? '', dudoso: '' };
    }
    const [{ cifras, nuss }] = validos;
    const otros = validos.some((otro) => otro.nuss.valor !== nuss.valor);
    const exacto = cifras.length === LARGO_NUSS;
    const provincia = Number(nuss.valor.slice(0, LARGO_PAIS)) <= PROVINCIA_MAXIMA;
    const seguro = exacto && !otros && provincia;
    return { valor: nuss.valor, leido: cifras, dudoso: seguro ? '' : AVISO_NUSS };
  }

  raiz.App.buscadoresBanco = {
    LARGO_IBAN,
    iban,
    formaDeIban: (texto) =>
      IBAN_ESPANOL.test(
        String(texto)
          .toUpperCase()
          .replace(/[^A-Z0-9|!]/g, ''),
      ),
    nussSuelto,
    nussEtiquetado,
    nussValidosDeTexto,
  };
})(typeof window !== 'undefined' ? window : globalThis);
