/**
 * App.clasificadorSenales — las señales de identidad del clasificador por puntos (O-04): la zona de lectura
 * mecánica, los rótulos y títulos de un documento de identidad o un pasaporte, el DNI con su letra, el
 * permiso de conducción y su numeración. Cada señal suma a un tipo una evidencia con su peso: 10 es una
 * estructura con dígitos de control, 5-8 un dato con control propio, 3-4 una frase distintiva y 1-2 una
 * palabra suelta. Una frase en la cabecera pesa 1,5 veces lo que en el cuerpo. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const { clasificadorTexto: texto, clasificadorTipos, buscadores, identificadores, mrzLineas } = raiz.App;
  const { TIPO } = clasificadorTipos;
  const { familia } = texto;

  const CUERPO_SOBRE_CABECERA = 1.5;
  const LINEAS_PAGINA_CORTA = 35; // un DNI es corto; una solicitud con su DNI escrito no es un DNI
  const LONGITUD_MAX_TITULO = 60;
  const MARCADORES_PERMISO = 4;
  const MIN_CAMPOS_NUMERADOS = 3;
  const PESO = Object.freeze({ mrz: 10, mrzReparada: 8, mrzSinValidar: 4, dniValido: 2, permiso: 6 });

  const ROTULOS_ANVERSO = familia(
    'apellidos', 'surnames', 'cognoms', 'nombre', 'given name', 'forenames', 'sexo', 'nacionalidad',
    'nationality', 'fecha de nacimiento', 'date of birth', 'validez', 'validity', 'numero de soporte',
    'num soporte', 'support number', 'valido hasta',
  ); // prettier-ignore
  const ROTULOS_REVERSO = familia(
    'domicilio', 'domicili', 'lugar de nacimiento', 'lloc de naixement', 'hijo a de', 'fill a de', 'equipo',
    'equip', 'poblacion', 'provincia', 'codigo postal', 'reverso',
  ); // prettier-ignore
  const TITULO_DNI = familia(
    'documento nacional', 'identidad', 'identitat', 'reino de espana', 'identity card', 'permiso de residencia',
    'tarjeta de identidad', 'tarjeta de residencia', 'residence card', 'numero de identidad de extranjero',
    'personal number', 'surnames', 'forenames', 'tipo de permiso', 'type of permit', 'validez tarjeta',
    'card expiry',
  ); // prettier-ignore
  const TITULO_PASAPORTE = familia('pasaporte', 'passport', 'passeport');
  const ROTULOS_PASAPORTE = familia('numero personal', 'fecha de caducidad', 'date of expiry', 'tipo p');
  const TITULO_PERMISO = familia(
    'permiso de conduccion', 'permis de conduire', 'permis de conduccio', 'driving licence', 'driving license',
  ); // prettier-ignore
  const ROTULOS_PERMISO = familia('conducir', 'categorias');
  // La leyenda del reverso del permiso, que no lleva título.
  const LEYENDA_PERMISO = familia(
    'fecha y lugar de nacimiento', 'fecha de expedicion', 'fecha de expiracion', 'expedido por',
    'numero del permiso', 'valido hasta el',
  ); // prettier-ignore
  const CATEGORIAS_PERMISO = new Set(['AM', 'A1', 'A2', 'B1', 'C1', 'D1', 'BE', 'C1E', 'CE', 'D1E']); // sin A, B, C, D: son palabras corrientes
  const COLUMNA_DEL_REVERSO = /^\s*(9|1[0-2])\s*[.\-:]/;
  const MIN_CATEGORIAS = 3;
  const MIN_COLUMNAS = 3;

  // Un permiso numera sus campos («1.», «2.», «3.», «4a.», «5.») y los rellena en mayúsculas.
  const CAMPO_NUMERADO = /^\s*([1-9])\s*([a-c])?\s*([.)])?\s+([A-ZÁÉÍÓÚÜÑ0-9]\S*.*)$/i;
  const MAYUSCULA_AL_PRINCIPIO = /^[A-ZÁÉÍÓÚÜÑ0-9]{2}/; // dos seguidas: «Primero» no es un valor de permiso
  const MARCA_DE_CAMPO = /^\s*(\d{1,2}[a-e]?)\s*[.)\-:]\s*(.*)$/;
  const CAMPO_4 = /(?<![0-9A-Za-z])4\s?(?:([ab])\s*[.:]\s*\d{2}\s*[-/. ]\s*\d{2}|(c)\s*[.:]\s*\S{2})/gi;
  const MARCADORES_DEL_PERMISO = new Set(['1', '2', '3', '4a', '4b', '4c', '5', '9']);
  const CAMPOS_4 = ['4a', '4b', '4c'];

  /**
   * Una línea que empieza como un campo numerado de un permiso: { numero: '1' | '4a'…, resto } o null.
   * Con `estricto` hace falta el punto o el paréntesis tras el número y el valor en mayúsculas.
   */
  function campoNumerado(linea, estricto = false) {
    const partes = CAMPO_NUMERADO.exec(linea);
    if (!partes || (estricto && !(partes[3] && MAYUSCULA_AL_PRINCIPIO.test(partes[4])))) return null;
    return { numero: partes[1] + (partes[2] ?? '').toLowerCase(), resto: partes[4] };
  }

  /** Una frase que puede estar en la cabecera (pesa más) o en el cuerpo; devuelve si estaba. */
  function frase(contexto, acumulador, id, tipo, grupo, cuerpo, cabecera, dura = false) {
    if (grupo.hay(contexto.cabecera)) acumulador.suma(id, tipo, cabecera, dura, true);
    else if (grupo.hay(contexto.todo)) acumulador.suma(id, tipo, cuerpo, dura);
    else return false;
    return true;
  }

  // ---- zona de lectura mecánica (E01-E04) ----------------------------------------------------------
  function sinValidar(largos, acumulador) {
    if (largos.parecidas < 2) return;
    const tipo = largos.pasaporte >= 2 ? TIPO.PASAPORTE : largos.visado >= 2 ? TIPO.VISADO : TIPO.REVERSO;
    acumulador.suma('E04', tipo, PESO.mrzSinValidar);
  }

  function senalesMrz(estudio, acumulador) {
    if (estudio.largos.parecidas === 0) return;
    const tarjeta = estudio.td1 ?? estudio.reparada;
    if (estudio.largos.parecidas >= 2 && tarjeta) {
      acumulador.suma('E01', TIPO.REVERSO, estudio.td1 ? PESO.mrz : PESO.mrzReparada, true);
    }
    if (estudio.largos.parecidas >= 2 && estudio.visado) acumulador.suma('E03', TIPO.VISADO, PESO.mrz, true);
    if (estudio.td3) acumulador.suma('E02', TIPO.PASAPORTE, PESO.mrz, true);
    if (!tarjeta && !estudio.visado && !estudio.td3) sinValidar(estudio.largos, acumulador);
  }

  // ---- documento de identidad y pasaporte (E05-E08, E15-E16) ----------------------------------------
  function tieneDniValido(contexto) {
    const lineas = contexto.todo.preparadas.filter((linea) => !mrzLineas.parecida(linea.texto));
    return contexto.lineas.length <= LINEAS_PAGINA_CORTA && buscadores.dniEnTexto(lineas) !== '';
  }

  function senalesDni(contexto, acumulador) {
    acumulador.suma('E05', TIPO.ANVERSO, ROTULOS_ANVERSO.grado(contexto.todo, 4));
    acumulador.suma('E06', TIPO.REVERSO, ROTULOS_REVERSO.grado(contexto.todo, 3));
    const titulo = 3;
    frase(contexto, acumulador, 'E07', TIPO.ANVERSO, TITULO_DNI, titulo, titulo * CUERPO_SOBRE_CABECERA);
    frase(contexto, acumulador, 'E07', TIPO.REVERSO, TITULO_DNI, titulo, titulo * CUERPO_SOBRE_CABECERA);
    if (tieneDniValido(contexto)) acumulador.suma('E08', TIPO.ANVERSO, PESO.dniValido);
  }

  /** El título «pasaporte» y sus rótulos propios: el pasaporte comparte campos con el anverso, no el título. */
  function senalesPasaporte(contexto, acumulador) {
    const titulo = 4;
    frase(
      contexto,
      acumulador,
      'E15',
      TIPO.PASAPORTE,
      TITULO_PASAPORTE,
      titulo,
      titulo * CUERPO_SOBRE_CABECERA,
    );
    acumulador.suma('E16', TIPO.PASAPORTE, ROTULOS_PASAPORTE.grado(contexto.todo, 3));
  }

  // ---- permiso de conducción (E20-E23) --------------------------------------------------------------
  /** El título cuenta en una línea corta (la cabecera de la tarjeta), no en una frase larga que lo menciona. */
  function tituloDePermiso(contexto, acumulador) {
    const corta = contexto.lineas.some((linea) => {
      const normal = texto.normal(linea);
      return normal.plano.length <= LONGITUD_MAX_TITULO && TITULO_PERMISO.hay(normal);
    });
    if (corta) {
      const cabecera = TITULO_PERMISO.hay(contexto.cabecera);
      const peso = cabecera ? 5 : 5 / CUERPO_SOBRE_CABECERA;
      acumulador.suma('E20', TIPO.PERMISO, peso, false, cabecera);
    } else if (contexto.todo.plano.includes('conduccion')) acumulador.suma('E20', TIPO.PERMISO, 1);
  }

  /** Los campos numerados: { numero → líneas de su valor }, cada valor con las líneas sin número que le siguen. */
  function camposNumerados(lineas) {
    const campos = new Map();
    let actual = null;
    for (const linea of lineas) {
      const partes = MARCA_DE_CAMPO.exec(linea);
      if (partes) {
        actual = partes[1].toLowerCase();
        if (!campos.has(actual)) campos.set(actual, []);
        if (partes[2].trim()) campos.get(actual).push(partes[2].trim());
      } else if (actual) campos.get(actual).push(linea.trim());
    }
    return campos;
  }

  function marcasDePermiso(lineas, campos) {
    const marcas = new Set([...campos.keys()].filter((clave) => MARCADORES_DEL_PERMISO.has(clave)));
    for (const hallada of lineas.join(' ').matchAll(CAMPO_4))
      marcas.add(`4${(hallada[1] ?? hallada[2]).toLowerCase()}`);
    return marcas;
  }

  const esDocumentoValido = (valor) =>
    identificadores.documento(valor.toUpperCase().replace(/[^A-Z0-9]/g, '')).estado === ESTADO.VALIDO;

  /** El reverso del permiso: su leyenda, sus categorías (AM, A1, BE…) y las columnas 9 a 12. */
  function senalesReversoDePermiso(contexto, acumulador) {
    const leyenda = LEYENDA_PERMISO.cuenta(contexto.todo);
    if (leyenda >= 2) acumulador.suma('E25', TIPO.PERMISO, 4, true);
    else acumulador.suma('E25', TIPO.PERMISO, leyenda);
    const palabras = new Set(contexto.lineas.flatMap((linea) => linea.toUpperCase().split(/[^A-Z0-9]+/)));
    const categorias = [...palabras].filter((palabra) => CATEGORIAS_PERMISO.has(palabra)).length;
    acumulador.suma('E26', TIPO.PERMISO, categorias >= 5 ? 2 : categorias >= MIN_CATEGORIAS ? 1 : 0);
    const columnas = new Set(
      contexto.lineas.map((linea) => COLUMNA_DEL_REVERSO.exec(linea)?.[1]).filter(Boolean),
    );
    acumulador.suma('E27', TIPO.PERMISO, columnas.size >= MIN_COLUMNAS ? 1 : 0);
  }

  function senalesPermiso(contexto, acumulador) {
    tituloDePermiso(contexto, acumulador);
    senalesReversoDePermiso(contexto, acumulador);
    acumulador.suma('E24', TIPO.PERMISO, ROTULOS_PERMISO.grado(contexto.todo, 2));
    const campos = camposNumerados(contexto.lineas);
    const marcas = marcasDePermiso(contexto.lineas, campos);
    // Los campos 1, 2, 3, 5 y 9 los lleva cualquier lista numerada: solo valen junto a un 4a/4b/4c.
    const conCuatro = CAMPOS_4.some((clave) => marcas.has(clave)) && marcas.size >= MARCADORES_PERMISO;
    if (conCuatro) acumulador.suma('E21', TIPO.PERMISO, PESO.permiso, true);
    else numeradosSueltos(contexto.lineas, acumulador);
    if ((campos.get('5') ?? []).some(esDocumentoValido)) acumulador.suma('E22', TIPO.PERMISO, 2, true);
  }

  /** Varios campos numerados con valor en mayúsculas sin 4a/4b/4c (el OCR a veces pierde esa línea): pesan lo que cuenten. */
  function numeradosSueltos(lineas, acumulador) {
    const numeros = new Set(
      lineas.map((linea) => campoNumerado(linea, true)?.numero.charAt(0)).filter(Boolean),
    );
    if (numeros.size >= MIN_CAMPOS_NUMERADOS) acumulador.suma('E23', TIPO.PERMISO, numeros.size);
  }

  /** Las señales de identidad y permiso de una página. */
  function senalesDeIdentidad(contexto, acumulador, estudio) {
    senalesMrz(estudio, acumulador);
    senalesDni(contexto, acumulador);
    senalesPasaporte(contexto, acumulador);
    senalesPermiso(contexto, acumulador);
  }

  raiz.App.clasificadorSenales = { campoNumerado, senalesDeIdentidad, frase, CUERPO_SOBRE_CABECERA };
})(typeof window !== 'undefined' ? window : globalThis);
