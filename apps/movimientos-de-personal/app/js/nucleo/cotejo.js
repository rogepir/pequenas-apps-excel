/**
 * App.cotejo — comprobar la identidad contra otros papeles (L-13, L-14). Un documento confirma a la persona si
 * lleva el mismo DNI/NIE y todas las piezas de su nombre (de 4 letras o más y que no sean partículas), comparando
 * sin espacios ni acentos y sin que cuenten las confusiones del OCR. Un documento nunca se confirma a sí mismo (eso
 * lo decide quien llama: aquí solo se mira un papel y una identidad). Con el titular de una cuenta se hace lo mismo
 * solo con el nombre. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { comoLetras } = raiz.App.textoOcr;
  const { lecturaCampos, lecturaNombres, nombresMrz, mrzLineas } = raiz.App;
  const { clave } = raiz.Kit.texto;
  const { cotejoOrden, clasificadorTipos } = raiz.App;
  const { TIPO } = clasificadorTipos;

  const MIN_LETRAS_DE_PIEZA = 2;
  const MIN_LETRAS_DE_PIEZA_LARGA = 4;
  const SOLO_LETRAS = /[^A-Z]/g;

  /** Las letras de un texto, juntas, sin acentos y con las cifras que el OCR pone por letras vueltas letras. */
  const letras = (texto) => comoLetras(clave(texto)).replace(SOLO_LETRAS, '');

  /** Las piezas del nombre, en orden y con las repetidas: de 2 letras o más y que no son «de», «del», «van»… */
  function piezasSeguidas(...nombres) {
    return nombres
      .flatMap((nombre) => String(nombre ?? '').split(/\s+/))
      .filter((palabra) => !lecturaNombres.esParticula(palabra))
      .map(letras)
      .filter((pieza) => pieza.length >= MIN_LETRAS_DE_PIEZA);
  }

  const piezasDeNombre = (...nombres) => [...new Set(piezasSeguidas(...nombres))];

  /** Los dos órdenes del reparto: apellidos y luego nombre, o nombre y luego apellidos. */
  const ordenesDeNombre = (apellidos, nombre) => [
    piezasSeguidas(apellidos, nombre),
    piezasSeguidas(nombre, apellidos),
  ];

  /** Las de 2 o 3 letras («GIL», «PAZ») solo valen como palabra entera: dentro de otra no prueban nada. */
  const contieneTodas = (papel, piezas) =>
    piezas.length > 0 &&
    piezas.every((pieza) =>
      pieza.length >= MIN_LETRAS_DE_PIEZA_LARGA
        ? papel.letras.includes(pieza)
        : papel.palabrasEnteras.includes(pieza),
    );

  /**
   * Lo que un papel permite cotejar: los DNI/NIE que cita (el de su texto, el de su referencia o el de su MRZ) y
   * su texto reducido a letras. `pagina` es lo que ya se ha leído de ella.
   */
  function huella(texto, pagina) {
    const deMrz = [pagina.mrz?.numero?.valor, pagina.mrz?.personal?.valor].map((numero) =>
      lecturaCampos.documento(numero ?? ''),
    );
    const documentos = [pagina.visual.dni, pagina.visual.referencia, ...deMrz].filter(Boolean);
    const lineas = String(texto ?? '').split(/\r?\n/);
    const palabras = nombresMrz.palabrasVisibles(lineas, mrzLineas.parecida);
    const renglones = lineas.map(palabrasEnteras);
    return {
      documentos: [...new Set(documentos)],
      letras: letras(texto),
      palabras,
      palabrasEnteras: renglones.flat(),
      renglones,
      deIdentidad: [TIPO.ANVERSO, TIPO.REVERSO].includes(pagina.tipo),
    };
  }

  /** Las palabras enteras del texto, reducidas a letras (para saber si una pieza del nombre está entera o truncada). */
  const palabrasEnteras = (texto) =>
    clave(texto)
      .split(/[^a-z0-9]+/)
      .map(letras)
      .filter(Boolean);

  const MAX_LETRAS_DE_MAS = 2;

  /**
   * Una pieza del nombre que el otro papel solo trae como parte de una palabra más larga (la pieza y una o dos
   * letras más, y ninguna palabra igual) es una lectura truncada: «PIEZA» no queda confirmada por «PIEZAS».
   */
  function truncada(palabrasDelPapel, pieza) {
    const entera = palabrasDelPapel.some((palabra) => palabra === pieza || palabra.endsWith(pieza));
    const masLarga = palabrasDelPapel.some(
      (palabra) =>
        palabra.length > pieza.length &&
        palabra.length <= pieza.length + MAX_LETRAS_DE_MAS &&
        palabra.startsWith(pieza),
    );
    return !entera && masLarga;
  }

  /** ¿Está el nombre en el orden del reparto y, si el papel no es un documento de identidad, seguido? */
  function nombreEnSuSitio(papel, ordenes) {
    const validos = ordenes.filter((orden) => orden.length > 0);
    if (validos.length === 0) return true;
    const enOrden = validos.some((orden) =>
      cotejoOrden.enOrden(papel.palabrasEnteras, orden, MIN_LETRAS_DE_PIEZA_LARGA),
    );
    if (!enOrden || papel.deIdentidad) return enOrden;
    return cotejoOrden.estaSeguido(papel.renglones, validos, MIN_LETRAS_DE_PIEZA_LARGA);
  }

  /** ¿Este papel confirma a la persona con ese DNI/NIE y esas piezas de nombre (y su orden, si se da)? */
  const confirma = (huellaDelPapel, documento, piezas, ordenes = []) =>
    Boolean(documento) &&
    huellaDelPapel.documentos.some((citado) => raiz.App.dniONie.mismoNumero(citado, documento)) &&
    contieneTodas(huellaDelPapel, piezas) &&
    !piezas.some((pieza) => truncada(huellaDelPapel.palabrasEnteras ?? [], pieza)) &&
    nombreEnSuSitio(huellaDelPapel, ordenes);

  /** ¿Dice el titular de una cuenta el nombre de la persona (todas sus piezas)? Null si no se sabe quién es el titular. */
  function titularCoincide(titular, piezas) {
    if (!titular || piezas.length === 0) return null;
    return contieneTodas({ letras: letras(titular), palabrasEnteras: palabrasEnteras(titular) }, piezas);
  }

  raiz.App.cotejo = { piezasDeNombre, ordenesDeNombre, huella, confirma, titularCoincide };
})(typeof window !== 'undefined' ? window : globalThis);
