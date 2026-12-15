/**
 * App.buscadores — buscar un dato dentro de todo el texto de una página, sin depender de su etiqueta, y solo
 * darlo si pasa su comprobación: un IBAN de cualquier país (mod 97 y largo del país), un NUSS suelto (nómina o
 * recorte donde etiqueta y número van en líneas distintas), un DNI/NIE con letra válida (con guiones o puntos) y
 * la validez de un anverso si es plausible. Funciones puras; las líneas son las de App.textoOcr.preparar.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const { identificadores, mrzLineas, textoOcr } = raiz.App;
  const { clave } = raiz.Kit.texto;

  // Largo del IBAN de cada país (una pista por país: sin ella un IBAN con basura detrás no se corta bien).
  const LARGO_IBAN = Object.freeze({
    ES: 24, PT: 25, FR: 27, IT: 27, DE: 22, GB: 22, NL: 18, BE: 16, AD: 24, AT: 20, CH: 21, IE: 22, LU: 20,
    MC: 27, PL: 28, RO: 24, BG: 22, GR: 27, MA: 28, SA: 24, DK: 18, SE: 24, NO: 15, FI: 18, CZ: 24, SK: 24,
    HU: 28, HR: 21, SI: 19, LT: 20, LV: 21, EE: 20, MT: 31, CY: 28, UA: 29, BR: 29, DO: 28,
  }); // prettier-ignore
  const CANDIDATO_IBAN = /[A-Z]{2}\d{2}[A-Z0-9]{11,30}/g;
  const SOBRAN_EN_IBAN = /[\s-]/g;

  /** Candidatos de IBAN del texto: los españoles primero y, dentro de cada grupo, el más largo. */
  function candidatosDeIban(texto) {
    const compacto = String(texto).toUpperCase().replace(SOBRAN_EN_IBAN, '');
    const todos = compacto.match(CANDIDATO_IBAN) ?? [];
    const espanol = (c) => (c.startsWith('ES') ? 0 : 1);
    return todos.sort((a, b) => espanol(a) - espanol(b) || b.length - a.length);
  }

  /** El primer IBAN del texto (cortado al largo de su país) cuyo mod 97 cuadra, ya agrupado de 4 en 4; o ''. */
  function ibanDeCualquierPais(texto) {
    for (const candidato of candidatosDeIban(texto)) {
      const largo = LARGO_IBAN[candidato.slice(0, 2)];
      if (!largo || candidato.length < largo) continue;
      const comprobado = identificadores.iban(candidato.slice(0, largo));
      if (comprobado.estado === ESTADO.VALIDO) return comprobado.valor;
    }
    return '';
  }

  // ---- IBAN español con erratas de OCR ------------------------------------------------------------
  const CARACTER_NUMERICO = '[0-9OQDILSBZG|]'; // letras que el OCR confunde con cifras
  const IBAN_ESPANOL = new RegExp(`E[S5]${CARACTER_NUMERICO}{22}`);
  const LARGO_IBAN_CIFRAS = 22;

  /**
   * El IBAN de la página del banco (el texto trae letras por cifras y espacios), en grupos de 4: primero el
   * español con sus erratas corregidas y, si no, el de cualquier país. Si no cuadra, lo leído, para avisar.
   */
  function iban(lineas) {
    const compactas = lineas.map((linea) => linea.texto.toUpperCase().replace(/[^A-Z0-9|!]/g, ''));
    const juntas = [...compactas, ...compactas.slice(1).map((linea, i) => compactas[i] + linea)];
    for (const compacta of juntas) {
      const encontrado = IBAN_ESPANOL.exec(compacta);
      if (!encontrado) continue;
      const cifras = textoOcr.comoCifras(encontrado[0].slice(2, 2 + LARGO_IBAN_CIFRAS));
      const comprobado = identificadores.iban(`ES${cifras}`);
      if (comprobado.estado === ESTADO.VALIDO) return { valor: comprobado.valor, leido: encontrado[0] };
    }
    const deOtroPais = ibanDeCualquierPais(lineas.map((linea) => linea.texto).join(' '));
    if (deOtroPais) return { valor: deOtroPais, leido: deOtroPais };
    return { valor: '', leido: juntas.find((compacta) => IBAN_ESPANOL.test(compacta)) ?? '' };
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
  const PROVINCIA_MAXIMA = 53; // 01-53; el 66 (Seguridad Social del exterior) no cuenta como número suelto
  const SOLO_CIFRAS = /\D/g;
  // Palabras que anuncian el NUSS: el número va en su línea o en la siguiente.
  const ANCLAS_NUSS = [...CONTEXTO_SS, 'siguiente'];
  const TARJETA_SANITARIA = ['tarjeta sanitaria', 'sanitaria'];
  const SEPARADOR_DE_NUMERO = '[\\s/.\\-]?'; // un NUSS se escribe con espacios, barras, guiones o puntos
  const NUMERO_LARGO = new RegExp(
    `${CARACTER_NUMERICO}(?:${SEPARADOR_DE_NUMERO}${CARACTER_NUMERICO}){11,}`,
    'g',
  );
  const LARGO_NUSS = 12;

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

  /** Los 12 dígitos de cada número largo de una línea, con los separadores quitados y las letras vueltas cifras. */
  function numerosLargos(texto) {
    return (texto.toUpperCase().match(NUMERO_LARGO) ?? []).map((trozo) =>
      textoOcr.comoCifras(trozo.replace(/[\s/.-]/g, '')),
    );
  }

  /** Las ventanas de 12 dígitos de un número: él mismo si mide 12; si no, la primera, la última y las de en medio. */
  function ventanasDeNuss(cifras) {
    const ultima = cifras.length - LARGO_NUSS;
    const inicios = [0, ultima, ...Array.from({ length: Math.max(ultima - 1, 0) }, (_, i) => i + 1)];
    return [...new Set(inicios)].map((inicio) => cifras.slice(inicio, inicio + LARGO_NUSS));
  }

  /** Los NUSS posibles: números de 12 dígitos en la línea de una palabra ancla o en la siguiente, sin tarjeta sanitaria. */
  function candidatosDeNuss(lineas) {
    return lineas.flatMap((linea, i) => {
      if (!textoOcr.contiene([linea], ANCLAS_NUSS) || esTarjetaSanitaria(linea)) return [];
      const cerca = [linea, lineas[i + 1]].filter((l) => l && !esTarjetaSanitaria(l));
      return cerca.flatMap((l) => numerosLargos(l.texto));
    });
  }

  /** El primer NUSS (de la mejor ventana de 12 dígitos) con su control y su provincia correctos; si no, lo leído para avisar. */
  function nussEtiquetado(lineas) {
    const candidatos = candidatosDeNuss(lineas);
    for (const cifras of candidatos) {
      const valido = ventanasDeNuss(cifras)
        .map((ventana) => identificadores.nuss(ventana))
        .find((nuss) => nuss.estado === ESTADO.VALIDO);
      if (valido) return { valor: valido.valor, leido: cifras };
    }
    return { valor: '', leido: candidatos[0]?.slice(0, LARGO_NUSS) ?? '' };
  }

  // ---- DNI / NIE en el texto ------------------------------------------------------------------------
  const NIE_EN_TEXTO = /[XYZ]\d{7}[A-Z]/g;
  const DNI_EN_TEXTO = /\d{8}[A-Z]/g;
  const LETRA = /[A-Z]/;
  const SOBRAN_EN_DOCUMENTO = /[\s\-.]/g;

  /** Los DNI/NIE con letra válida de una línea (con espacios, guiones o puntos de por medio), en orden NIE y DNI. */
  function documentosDeLinea(texto) {
    const compacta = texto.toUpperCase().replace(SOBRAN_EN_DOCUMENTO, '');
    const hallados = [...compacta.matchAll(NIE_EN_TEXTO), ...compacta.matchAll(DNI_EN_TEXTO)];
    return hallados
      .filter((hallado) => !LETRA.test(compacta[hallado.index + hallado[0].length] ?? ''))
      .map((hallado) => identificadores.documento(hallado[0]))
      .filter((comprobado) => comprobado.estado === ESTADO.VALIDO)
      .map((comprobado) => comprobado.valor);
  }

  /** ¿Es un DNI/NIE con su letra bien? */
  const documentoValido = (valor) => identificadores.documento(valor).estado === ESTADO.VALIDO;

  /**
   * El primer DNI/NIE con su letra bien que aparece en cualquier línea (sin etiqueta), salvo en las líneas de la
   * MRZ: de ahí sale con su propia comprobación. Sirve de respaldo cuando el número no está donde se espera.
   */
  function dniEnTexto(lineas) {
    for (const linea of lineas) {
      if (mrzLineas.parecida(linea.texto)) continue;
      const [primero] = documentosDeLinea(linea.texto);
      if (primero) return primero;
    }
    return '';
  }

  // ---- validez del anverso --------------------------------------------------------------------
  const ANIOS_DE_VENTANA = 15; // una validez cae a ±15 años de hoy como mucho
  const ANIOS_TRAS_NACIMIENTO = 1; // y como pronto un año después del nacimiento

  const sumarAnios = (fecha, anios) =>
    new Date(Date.UTC(fecha.getUTCFullYear() + anios, fecha.getUTCMonth(), fecha.getUTCDate()));

  /**
   * ¿Puede ser esta la validez de un documento de identidad? Cae a menos de 15 años de hoy y al menos un año
   * después del nacimiento (una «validez» que roza el nacimiento es esa misma fecha mal asignada).
   */
  function validezPlausible(validez, nacimiento, hoy) {
    if (validez < sumarAnios(hoy, -ANIOS_DE_VENTANA) || validez > sumarAnios(hoy, ANIOS_DE_VENTANA))
      return false;
    return !nacimiento || validez >= sumarAnios(nacimiento, ANIOS_TRAS_NACIMIENTO);
  }

  raiz.App.buscadores = {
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
    dniEnTexto,
    documentoValido,
    validezPlausible,
  };
})(typeof window !== 'undefined' ? window : globalThis);
