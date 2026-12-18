/**
 * App.identidadDocumento — lo que dice de la persona el documento de identidad (anverso, reverso o pasaporte):
 * cada dato leído en su texto se contrasta con el de su zona de lectura mecánica (MRZ). Si coinciden, queda sin
 * nota; si no, gana la MRZ cuando su dígito de control cuadra y, si no cuadra, se deja el texto con una nota para
 * revisarlo; lo que solo trae la MRZ queda en ámbar. Los nombres se escriben con las tildes del texto. Cada dato sale
 * como { valor, nota, via, coincide }. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { lecturaCampos, lecturaNombres, nacionalidades, repartoNombres } = raiz.App;
  const { clave } = raiz.Kit.texto;

  const VIA = Object.freeze({ TEXTO: 'texto', MRZ: 'mrz', CITA: 'referencia' });
  const FECHAS = ['nacimiento', 'caducidad'];
  const NOTA = Object.freeze({
    soloMrz: 'Leído de la zona de lectura (MRZ), y su dígito de control no cuadra: revísalo.',
    noCoincide: 'No coincide con la zona de lectura (MRZ) del documento: revísalo.',
    nombreMrz:
      'Leído de la zona de lectura (MRZ), que no lleva tildes ni control para los nombres: revísalo.',
    sinControl: 'Leído de la zona de lectura (MRZ), donde este dato no tiene dígito de control: revísalo.',
    sinControlTexto:
      'Leído solo del texto del documento, sin zona de lectura (MRZ) que lo compruebe: revísalo.',
  });

  const SIN_DATO = Object.freeze({ valor: '', nota: '', via: VIA.TEXTO, coincide: false });
  const delTexto = (valor, coincide = false) => ({ valor, nota: '', via: VIA.TEXTO, coincide });

  /** El texto y la MRZ dicen cosas distintas: gana la MRZ si su dígito de control cuadra; si no, se deja el texto con nota. */
  function resolverDiscrepancia(visual, mrz, mrzComprobada) {
    if (!mrzComprobada) return { valor: visual, nota: NOTA.noCoincide, via: VIA.TEXTO, coincide: false };
    const nota = `El texto decía «${visual}»; se usa el de la MRZ, que cuadra con su dígito de control.`;
    return { valor: mrz, nota, via: VIA.MRZ, coincide: false };
  }

  /**
   * Elige entre lo leído en el texto del documento (`visual`) y en su MRZ (`mrz`, comprobada o no).
   * Devuelve { valor, nota, via, coincide }: sin nota si no hay duda. `notaSoloMrz`: qué decir si solo se leyó de la
   * MRZ sin poder comprobarlo.
   */
  function elegir(visual, mrz, mrzComprobada, notaSoloMrz = NOTA.soloMrz) {
    if (visual && mrz && visual !== mrz) return resolverDiscrepancia(visual, mrz, mrzComprobada);
    if (visual) return delTexto(visual, Boolean(mrz));
    if (mrz) return { valor: mrz, nota: mrzComprobada ? '' : notaSoloMrz, via: VIA.MRZ, coincide: false };
    return SIN_DATO;
  }

  /** La parte de las palabras del texto que coincide, sin tildes, con las palabras de la MRZ (o null). */
  function alinear(visuales, deMrz) {
    const buscadas = deMrz.map(clave);
    for (let desde = 0; desde + buscadas.length <= visuales.length; desde++) {
      const ventana = visuales.slice(desde, desde + buscadas.length);
      if (ventana.every((palabra, i) => clave(palabra) === buscadas[i])) return ventana;
    }
    return null;
  }

  /** Apellidos o nombre: el del texto (con sus tildes) si cuadra con la MRZ; si no, se avisa. */
  function elegirNombre(visuales, textoMrz) {
    const deMrz = textoMrz ? textoMrz.split(' ') : [];
    if (deMrz.length === 0) return delTexto(lecturaNombres.nombrePropio(visuales));
    const alineadas = alinear(visuales, deMrz);
    if (alineadas) return delTexto(lecturaNombres.nombrePropio(alineadas), true);
    if (visuales.length === 0) {
      return {
        valor: lecturaNombres.nombrePropio(deMrz),
        nota: NOTA.nombreMrz,
        via: VIA.MRZ,
        coincide: false,
      };
    }
    return { ...delTexto(lecturaNombres.nombrePropio(visuales)), nota: NOTA.noCoincide };
  }

  /**
   * DNI/NIE de la MRZ: el de su campo opcional (en una tarjeta, comprobado por su letra) o, si no, el número del
   * documento (una tarjeta) o el número personal (un pasaporte); ver App.mrzDatos.
   */
  function documentoDeMrz(zona) {
    const documento = zona?.documento;
    return documento?.valor ? { valor: documento.valor, comprobado: documento.comprobado } : { valor: '' };
  }

  const SIN_FECHA = Object.freeze({ fecha: null, control: false });
  const SIN_MRZ = Object.freeze({
    apellidos: '',
    nombre: '',
    sexo: '',
    nacionalidad: '',
    nacimiento: SIN_FECHA,
    caducidad: SIN_FECHA,
  });

  /** El DNI/NIE: el del texto; la MRZ solo lo contradice si su número está comprobado (si no, solo vale cuando el texto no trae ninguno). */
  function elegirDocumento(visual, zona) {
    const documento = documentoDeMrz(zona);
    const deMrz = documento.comprobado || !visual.dni ? documento.valor : '';
    return { ...elegir(visual.dni, deMrz, documento.comprobado), comprobada: Boolean(documento.comprobado) };
  }

  /** Cada dato que puede salir del texto del documento de identidad y de su MRZ: { valor, nota, via, coincide }. */
  function elegirDatos(visual, zonaLeida) {
    const zona = zonaLeida ?? SIN_MRZ;
    const reparto = repartoNombres.deLaBanda(visual, zona);
    const datos = {
      apellidos: reparto?.apellidos ?? elegirNombre(visual.apellidos ?? [], zona.apellidos),
      nombre: reparto?.nombre ?? elegirNombre(visual.nombre ?? [], zona.nombre),
      dni: elegirDocumento(visual, zonaLeida),
      sexo: elegir(lecturaCampos.sexo(visual.sexo ?? ''), zona.sexo, false, NOTA.sinControl),
      nacionalidad: elegir(
        nacionalidades.deTexto(visual.nacionalidad ?? ''),
        nacionalidades.deCodigo(zona.nacionalidad),
        false,
        NOTA.sinControl,
      ),
    };
    for (const dato of FECHAS) datos[dato] = elegir(visual[dato], zona[dato].fecha, zona[dato].control);
    return datos;
  }

  raiz.App.identidadDocumento = { VIA, NOTA, delTexto, documentoDeMrz, elegirDatos };
})(typeof window !== 'undefined' ? window : globalThis);
