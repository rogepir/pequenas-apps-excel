/**
 * App.direccion — código postal y provincia (M-06), teléfono y correo.
 * Misma forma de respuesta que App.identificadores: { estado, valor, mensaje }.
 * La provincia se reconoce escrita de cualquier forma (L-16): sin tildes ni mayúsculas, en otra lengua
 * («Gipuzkoa», «Gerona»), con algo más alrededor («MADRID ESP») o con alguna errata del OCR.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const CODIGO_POSTAL = /^\d{5}$/;
  const PROVINCIA_MIN = 1;
  const PROVINCIA_MAX = 52;
  const TELEFONO = /^(\+?34)?[6-9]\d{8}$/;
  const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const SEPARADORES_TELEFONO = /[\s.\-()]/g;
  // Parecido mínimo para dar una provincia por buena con una errata (L-16).
  const PARECIDO_PROVINCIA = 0.84;
  const MIN_LETRAS = 4; // con menos letras no se busca un nombre dentro de un texto ni se admite una errata
  // Otras formas de escribir una provincia (sin tildes ni mayúsculas) y su código.
  const OTROS_NOMBRES = {
    guipuzcoa: '20',
    vizcaya: '48',
    araba: '01',
    'araba alava': '01',
    alacant: '03',
    castello: '12',
    baleares: '07',
    'islas baleares': '07',
    'la coruna': '15',
    coruna: '15',
    gerona: '17',
    lerida: '25',
    orense: '32',
  };

  const resultado = (estado, valor, mensaje = '') => ({ estado, valor, mensaje });

  function provincias() {
    return raiz.App.datos.provincias;
  }

  const porCodigo = (codigo) => provincias().find((provincia) => provincia.codigo === codigo);

  /** La provincia con ese nombre exacto o ese otro nombre (sin importar tildes ni mayúsculas), o undefined. */
  function provinciaExacta(clave) {
    const propia = provincias().find((provincia) => raiz.Kit.texto.clave(provincia.nombre) === clave);
    return propia ?? porCodigo(OTROS_NOMBRES[clave]);
  }

  /** La provincia cuyo nombre (o su otro nombre) aparece dentro de un texto más largo: «madrid esp». */
  function provinciaEnTexto(clave) {
    const nombres = provincias().map((provincia) => [raiz.Kit.texto.clave(provincia.nombre), provincia]);
    const alias = Object.entries(OTROS_NOMBRES).map(([otro, codigo]) => [otro, porCodigo(codigo)]);
    const encontrada = [...nombres, ...alias].find(
      ([nombre]) => nombre.length >= MIN_LETRAS && ` ${clave} `.includes(` ${nombre} `),
    );
    return encontrada?.[1];
  }

  /** La provincia que más se parece a un texto con alguna errata. */
  function provinciaParecida(clave) {
    if (clave.length < MIN_LETRAS) return undefined;
    const nombres = provincias().map((provincia) => raiz.Kit.texto.clave(provincia.nombre));
    const parecida = raiz.App.parecido.mejorParecida(clave, nombres, PARECIDO_PROVINCIA);
    return parecida ? provinciaExacta(parecida) : undefined;
  }

  /**
   * La provincia ({ codigo, nombre }) que se llama así, o undefined: primero por su nombre o su otro nombre,
   * luego dentro de un texto más largo y, si no, la más parecida (con un parecido alto).
   */
  function buscarProvincia(nombre) {
    const clave = raiz.Kit.texto
      .clave(nombre)
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clave) return undefined;
    return provinciaExacta(clave) ?? provinciaEnTexto(clave) ?? provinciaParecida(clave);
  }

  /** Código de provincia (01–52) de una provincia por su nombre, o '' si no se reconoce. */
  const codigoDeProvincia = (nombre) => buscarProvincia(nombre)?.codigo ?? '';

  /** El nombre oficial de una provincia escrita de cualquier forma («SEVILLA», «sevilla»), o '' si no se reconoce. */
  const nombreDeProvincia = (nombre) => buscarProvincia(nombre)?.nombre ?? '';

  const esCodigoPostal = (texto) => CODIGO_POSTAL.test(String(texto));

  /** Nombre de la provincia con ese código de dos cifras (01–52), o ''. */
  const nombreDeCodigo = (codigo) => porCodigo(codigo)?.nombre ?? '';

  /** Nombre de la provincia a la que corresponde un código postal válido, o ''. */
  const provinciaDeCp = (cp) => (esCodigoPostal(cp) ? nombreDeCodigo(String(cp).slice(0, 2)) : '');

  /** Código postal de 5 cifras, provincia 01–52 y, si ya se eligió provincia, que coincida con ella. */
  function codigoPostal(texto, provincia = '') {
    const valor = raiz.Kit.texto.limpiar(texto);
    if (valor === '') return resultado(ESTADO.VACIO, valor);
    if (!esCodigoPostal(valor)) return resultado(ESTADO.REVISAR, valor, 'Son 5 cifras.');
    const codigo = Number(valor.slice(0, 2));
    if (codigo < PROVINCIA_MIN || codigo > PROVINCIA_MAX) {
      return resultado(ESTADO.REVISAR, valor, 'Las dos primeras cifras deben ser de 01 a 52.');
    }
    const elegida = codigoDeProvincia(provincia);
    if (elegida && elegida !== valor.slice(0, 2)) {
      return resultado(
        ESTADO.REVISAR,
        valor,
        `Ese código postal es de ${provinciaDeCp(valor)}, no de ${provincia}.`,
      );
    }
    return resultado(ESTADO.VALIDO, valor);
  }

  /** Teléfono español de 9 cifras (con o sin +34). */
  function telefono(texto) {
    const valor = raiz.Kit.texto.limpiar(texto);
    if (valor === '') return resultado(ESTADO.VACIO, valor);
    const compacto = valor.replace(SEPARADORES_TELEFONO, '');
    if (!TELEFONO.test(compacto)) {
      return resultado(ESTADO.REVISAR, valor, 'Son 9 cifras y empieza por 6, 7, 8 o 9.');
    }
    return resultado(ESTADO.VALIDO, valor);
  }

  function correo(texto) {
    const valor = raiz.Kit.texto.limpiar(texto).toLowerCase();
    if (valor === '') return resultado(ESTADO.VACIO, valor);
    if (!CORREO.test(valor)) return resultado(ESTADO.REVISAR, valor, 'Debe parecerse a nombre@dominio.es.');
    return resultado(ESTADO.VALIDO, valor);
  }

  raiz.App.direccion = {
    esCodigoPostal,
    codigoPostal,
    provinciaDeCp,
    nombreDeCodigo,
    codigoDeProvincia,
    nombreDeProvincia,
    telefono,
    correo,
  };
})(typeof window !== 'undefined' ? window : globalThis);
