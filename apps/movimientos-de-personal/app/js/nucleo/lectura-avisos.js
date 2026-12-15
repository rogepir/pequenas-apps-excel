/**
 * App.lecturaAvisos — lo que la lectura de varios papeles le dice a la persona además de los datos: avisos
 * (en rojo, ámbar o como información) y los papeles que se echan en falta (O-06, L-14). Cada aviso
 * es { nivel, texto }; cada faltante, { clave, texto }: «falta» es que el expediente no trae el papel e «ilegible»,
 * que lo trae y no se ha podido leer su dato. Funciones puras: las usa App.lecturaCombinada.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const { clasificador, campos } = raiz.App;
  const { TIPO, TIPOS_DE_BANCO } = clasificador;

  const NIVEL = Object.freeze({ ROJO: 'rojo', AMBAR: 'ambar', INFO: 'info' });
  // Qué datos se esperan de cada tipo de página: si falta alguno, se avisa.
  const ESPERADOS = {
    [TIPO.ANVERSO]: ['apellidos', 'nombre', 'dni', 'nacimiento', 'caducidad'],
    [TIPO.PASAPORTE]: ['apellidos', 'nombre', 'dni', 'nacimiento', 'caducidad'],
    [TIPO.PERMISO]: ['apellidos', 'nombre', 'dni', 'nacimiento'],
    [TIPO.EXTRANJERIA]: ['apellidos', 'nombre', 'dni'],
    [TIPO.CERTIFICADO_UE]: ['apellidos', 'nombre', 'dni'],
    [TIPO.REVERSO]: ['domicilio', 'cp', 'poblacion', 'provincia'],
    [TIPO.BANCO]: ['iban'],
    [TIPO.BANCO_APP]: ['iban'],
    [TIPO.SEGURIDAD_SOCIAL]: ['nuss'],
  };
  // Papeles de identidad que no dan el domicilio (lo da solo el reverso del documento de identidad), con cómo decirlo.
  const SIN_DOMICILIO = {
    [TIPO.PASAPORTE]: 'del pasaporte',
    [TIPO.PERMISO]: 'del permiso de conducción',
    [TIPO.EXTRANJERIA]: 'del resguardo de extranjería',
    [TIPO.CERTIFICADO_UE]: 'del certificado de la UE',
  };

  const frasesDe = (nombre) => campos.CAMPOS[nombre].etiqueta;
  const aviso = (nivel, texto) => ({ nivel, texto });

  /** Avisos de lo que se esperaba leer y no se pudo, con lo que se leyó si no pasaba su comprobación. */
  function avisosDeFaltas(paginas, valores, descartados) {
    const esperados = new Set(paginas.flatMap((pagina) => ESPERADOS[pagina.tipo] ?? []));
    return [...esperados]
      .filter((dato) => !valores[dato])
      .map((dato) => {
        const leido = descartados[dato] ? ` («${descartados[dato]}» no pasa su comprobación)` : '';
        return aviso(NIVEL.AMBAR, `No se ha podido leer «${frasesDe(dato)}»${leido}.`);
      });
  }

  /**
   * Aviso rojo si el documento está caducado; ámbar si caduca en 30 días o menos o si la fecha leída no es la de un
   * documento normal (M-05, O-06, L-16).
   */
  function avisoDeCaducidad(caducidad, hoy) {
    if (!caducidad) return [];
    const { estado, mensaje } = raiz.App.caducidad.evaluar(caducidad, hoy);
    if (estado === ESTADO.CADUCADO) return [aviso(NIVEL.ROJO, `Documento caducado: ${mensaje}`)];
    if (estado === ESTADO.PRONTO) return [aviso(NIVEL.AMBAR, `Documento a punto de caducar: ${mensaje}`)];
    return estado === ESTADO.REVISAR ? [aviso(NIVEL.AMBAR, `Fecha de validez a revisar: ${mensaje}`)] : [];
  }

  const avisoDeMezcla = (documentos) =>
    aviso(
      NIVEL.ROJO,
      `Hay documentos de identidad de personas distintas (${documentos.map((d) => `«${d}»`).join(' y ')}): no se ha rellenado nada para no mezclarlos. Quita las fotos y lee los papeles de cada persona por separado.`,
    );

  /** El banco, la Seguridad Social o la nómina citan un documento distinto del de identidad: puede ser otra persona. */
  function avisosDeReferencias(paginas, dni) {
    const referencias = paginas.map((pagina) => pagina.visual.referencia).filter(Boolean);
    const otros = [...new Set(referencias.filter((referencia) => dni && referencia !== dni))];
    return otros.map((otro) =>
      aviso(
        NIVEL.AMBAR,
        `Un papel del banco, de la Seguridad Social o una nómina cita el documento «${otro}», no «${dni}»: ¿es la misma persona?`,
      ),
    );
  }

  /** Si la identidad viene de un papel que no da el domicilio y no hay reverso del documento de identidad, se dice. */
  function avisoDeDomicilio(paginas) {
    if (paginas.some((pagina) => pagina.tipo === TIPO.REVERSO)) return [];
    const sin = paginas.find((pagina) => pagina.tipo in SIN_DOMICILIO);
    if (!sin) return [];
    return [
      aviso(
        NIVEL.INFO,
        `El domicilio no se lee ${SIN_DOMICILIO[sin.tipo]}: escríbelo o añade el reverso del documento de identidad.`,
      ),
    ];
  }

  function avisosDeTitular(titulares, nombre) {
    return titulares
      .filter(({ coincide }) => coincide === false)
      .map(({ titular }) =>
        aviso(
          NIVEL.AMBAR,
          `El titular de la cuenta («${titular}») no coincide con «${nombre}»: ¿es una cuenta suya?`,
        ),
      );
  }

  // Qué papeles se echan en falta en el expediente. Solo documento de identidad, pasaporte o tarjeta, cuenta
  // y Seguridad Social: el permiso y el resguardo dan nombre y nacimiento, pero no son el documento de un alta.
  const TIPOS_DE_IDENTIDAD = [TIPO.ANVERSO, TIPO.REVERSO, TIPO.PASAPORTE];
  const FALTANTE = Object.freeze({
    identidad: 'documento_identidad',
    reverso: 'dni_reverso',
    nuss: 'numero_ss',
    nussIlegible: 'numero_ss_ilegible',
    iban: 'certificado_bancario',
    ibanIlegible: 'iban_ilegible',
  });
  // Cada texto sigue a «Falta: » al enseñarse.
  const TEXTO_FALTANTE = Object.freeze({
    [FALTANTE.identidad]:
      'el documento de identidad (DNI, NIE o pasaporte); el permiso de conducción y el resguardo de extranjería no lo sustituyen',
    [FALTANTE.reverso]: 'el reverso del documento de identidad (domicilio y zona de lectura)',
    [FALTANTE.nuss]: 'el papel de la Seguridad Social con el número de afiliación',
    [FALTANTE.nussIlegible]:
      'el número de afiliación (hay un papel de la Seguridad Social, pero no se ha podido leer)',
    [FALTANTE.iban]: 'el certificado del banco con el IBAN',
    [FALTANTE.ibanIlegible]: 'el IBAN (hay un papel del banco, pero no se ha podido leer)',
  });

  /**
   * Lo que falta en el expediente: [{ clave, texto }] (vacío si no se ha reconocido ningún papel). «Falta» es que el
   * expediente no trae el papel; «ilegible», que lo trae y no se ha podido leer su dato (hay que escribirlo).
   */
  function faltantesDe(paginas, valores) {
    const tipos = new Set(paginas.map((pagina) => pagina.tipo));
    if (paginas.every((pagina) => pagina.tipo === TIPO.OTRO)) return [];
    const hay = (...lista) => lista.some((tipo) => tipos.has(tipo));
    const claves = [];
    if (!hay(...TIPOS_DE_IDENTIDAD)) claves.push(FALTANTE.identidad);
    else if (hay(TIPO.ANVERSO) && !hay(TIPO.REVERSO)) claves.push(FALTANTE.reverso);
    if (!valores.nuss) claves.push(hay(TIPO.SEGURIDAD_SOCIAL) ? FALTANTE.nussIlegible : FALTANTE.nuss);
    if (!valores.iban) claves.push(hay(...TIPOS_DE_BANCO) ? FALTANTE.ibanIlegible : FALTANTE.iban);
    return claves.map((clave) => ({ clave, texto: TEXTO_FALTANTE[clave] }));
  }

  raiz.App.lecturaAvisos = {
    NIVEL,
    aviso,
    avisosDeFaltas,
    avisoDeCaducidad,
    avisoDeMezcla,
    avisosDeReferencias,
    avisoDeDomicilio,
    avisosDeTitular,
    faltantesDe,
  };
})(typeof window !== 'undefined' ? window : globalThis);
