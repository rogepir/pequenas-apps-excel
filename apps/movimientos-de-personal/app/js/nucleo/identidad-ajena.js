/**
 * App.identidadAjena — un pasaporte (o un segundo documento) de otra persona junto al DNI. El primer documento de
 * identidad manda; otro con otra fecha de nacimiento y otros apellidos es de otra persona y no se mezcla con él. Si
 * solo difiere una de las dos cosas, no se descarta pero todo lo que da va a revisar. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { clave } = raiz.Kit.texto;
  const { TIPO } = raiz.App.clasificadorTipos;
  const { ratio } = raiz.App.parecido;

  const PARECIDO_DE_APELLIDO = 0.75;
  const MIN_LETRAS_DE_APELLIDO = 3;

  /** Fecha de nacimiento y palabras de los apellidos de una página: del texto o, si no, de su MRZ. */
  function filiacion(pagina) {
    const apellidos = pagina.visual.apellidos?.length
      ? pagina.visual.apellidos
      : String(pagina.mrz?.apellidos ?? '').split(' ');
    return {
      nacimiento: pagina.visual.nacimiento || pagina.mrz?.nacimiento?.fecha || '',
      apellidos: apellidos.map(clave).filter((palabra) => palabra.length >= MIN_LETRAS_DE_APELLIDO),
    };
  }

  const sePareceAlguno = (a, b) => a.some((x) => b.some((y) => ratio(x, y) >= PARECIDO_DE_APELLIDO));

  /** 'igual', 'dudoso' (solo difiere la fecha o los apellidos) u 'otra' (difieren las dos cosas). */
  function veredicto(propia, otra) {
    const a = filiacion(propia);
    const b = filiacion(otra);
    const fechaDistinta = Boolean(a.nacimiento && b.nacimiento && a.nacimiento !== b.nacimiento);
    const nombresDistintos =
      a.apellidos.length > 0 && b.apellidos.length > 0 && !sePareceAlguno(a.apellidos, b.apellidos);
    if (fechaDistinta && nombresDistintos) return 'otra';
    return fechaDistinta || nombresDistintos ? 'dudoso' : 'igual';
  }

  /** El documento que manda: el primer anverso o reverso; si no hay, el primero. */
  function propietario(paginas, posiciones) {
    const delDni = posiciones.find((i) => [TIPO.ANVERSO, TIPO.REVERSO].includes(paginas[i].tipo));
    return delDni ?? posiciones[0];
  }

  /** Reparte las posiciones: { propias, dudosas } (las de otra persona se dejan fuera). */
  function separar(paginas, posiciones) {
    const manda = propietario(paginas, posiciones);
    const propias = [];
    let dudosas = false;
    for (const posicion of posiciones) {
      const juicio = posicion === manda ? 'igual' : veredicto(paginas[manda], paginas[posicion]);
      if (juicio !== 'otra') propias.push(posicion);
      dudosas ||= juicio === 'dudoso';
    }
    return { propias, dudosas };
  }

  raiz.App.identidadAjena = { separar, veredicto };
})(typeof window !== 'undefined' ? window : globalThis);
