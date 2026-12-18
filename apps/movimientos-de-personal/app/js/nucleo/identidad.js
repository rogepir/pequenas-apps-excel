/**
 * App.identidad — quién es la persona de los papeles (O-03, L-12, L-13): junta lo que dicen sobre ella los
 * documentos de identidad (el texto contrastado con su zona de lectura mecánica, MRZ: App.identidadDocumento), el permiso de conducción, el resguardo
 * de extranjería y el certificado de la UE, y lo confirma con el resto de papeles. Para cada dato de identidad
 * devuelve { valor, nota, fija, fuentes, confirmadoPor, confirmado }:
 *  - `fuentes`: los papeles de los que sale ({ pagina, via }, `pagina` es la posición en la lista de páginas).
 *  - `confirmadoPor`: los otros papeles que lo confirman (mismo DNI/NIE y todas las piezas del nombre, L-13).
 *  - `nota`: por qué revisarlo ('' si no hay duda; `fija` si es una duda que ningún cotejo quita).
 *  - `confirmado`: lo dicen al menos dos documentos distintos (entonces la duda de uno solo deja de importar).
 * Prioridad del DNI/NIE (L-12): MRZ con sus controles > permiso > resguardo > certificado de la UE > texto del
 * documento de identidad > MRZ sin comprobar > el que citan el banco o la Seguridad Social. Para el resto de datos
 * manda el documento de identidad (texto contrastado con su MRZ) y, si falta, los demás por ese orden.
 * Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { clasificador, lecturaNombres, nacionalidades, cotejo, nombresMrz, identidadDocumento } = raiz.App;
  const { identidadDni, identidadAjena } = raiz.App;
  const { VIA, NOTA, elegirDatos } = identidadDocumento;
  const { TIPO, TIPOS_DE_BANCO, ROTULO } = clasificador;
  const { clave } = raiz.Kit.texto;

  const TIPOS_BASE = [TIPO.ANVERSO, TIPO.REVERSO, TIPO.PASAPORTE];
  const TIPOS_ALTERNATIVOS = [TIPO.PERMISO, TIPO.EXTRANJERIA, TIPO.CERTIFICADO_UE]; // por orden de prioridad
  const TIPOS_QUE_CITAN = [...TIPOS_DE_BANCO, TIPO.SEGURIDAD_SOCIAL]; // la nómina solo cotejar
  const DATOS_ALTERNATIVOS = ['apellidos', 'nombre', 'dni', 'nacimiento', 'nacionalidad'];
  const NOMBRES = ['apellidos', 'nombre'];
  const DATOS_A_COTEJAR = ['dni', 'apellidos', 'nombre'];
  // Prioridad de cada fuente del DNI/NIE (menor = antes). Para los demás datos, el documento de identidad va primero.
  const RANGO_DNI = { mrzComprobada: 0, texto: 4, mrzSinComprobar: 5, cita: 6 };
  const RANGO_TITULAR = 7; // el titular de una cuenta solo da el nombre si nadie más lo da
  const MIN_PALABRAS_DE_TITULAR = 3; // con menos no se sabe dónde acaba el nombre y empiezan los apellidos
  const APELLIDOS_DEL_TITULAR = 2; // por costumbre, los dos últimos términos
  const RANGO_BASE = 0;
  const PRIMER_RANGO_ALTERNATIVO = 1;

  const NOTA_DE_RESPALDO = Object.freeze({
    soloCitado: 'Solo aparece citado en otro papel, sin documento de identidad que lo muestre: revísalo.',
    deTitular:
      'Tomado del titular del certificado del banco, sin documento de identidad: revisa el reparto entre nombre y apellidos.',
  });
  const notaDeOtroPapel = (rotulo, valor) => `El papel «${rotulo}» dice «${valor}»: revísalo.`;

  const sinEspacios = (texto) => clave(texto).replace(/\s/g, '');
  const igual = (a, b) => sinEspacios(a) === sinEspacios(b);
  // --- De dónde sale cada dato ---------------------------------------------------------------------

  const grupoDe = (pagina) => (pagina.tipo === TIPO.REVERSO ? TIPO.ANVERSO : pagina.tipo);
  const rotuloDe = (pagina) => ROTULO[pagina.tipo];

  /** La primera página (en orden) de la lista que trae cada dato: { visual, donde } con la posición de cada una. */
  function primerosVisuales(paginas, posiciones) {
    const visual = {};
    const donde = {};
    for (const posicion of posiciones) {
      for (const [dato, valor] of Object.entries(paginas[posicion].visual)) {
        if (dato in visual || (Array.isArray(valor) && valor.length === 0)) continue;
        visual[dato] = valor;
        donde[dato] = posicion;
      }
    }
    return { visual, donde };
  }

  /** La MRZ que mejor cuadra (la que pasa su control global; si ninguna, la primera) y la posición de su página. */
  function elegirMrz(paginas, posiciones) {
    const conMrz = posiciones.filter((posicion) => paginas[posicion].mrz);
    const mejor = conMrz.find((posicion) => paginas[posicion].mrz.controlGlobal) ?? conMrz[0];
    return { zona: paginas[mejor]?.mrz ?? null, posicion: mejor };
  }

  /** El rango del DNI/NIE del documento de identidad: lo manda la MRZ si sus controles cuadran; si no, el texto. */
  function rangoDelDni({ via, comprobada }) {
    if (comprobada) return RANGO_DNI.mrzComprobada;
    return via === VIA.TEXTO ? RANGO_DNI.texto : RANGO_DNI.mrzSinComprobar;
  }

  /** Las palabras visibles de todos los papeles (fuera de las líneas de su MRZ), para contrastar los nombres de la MRZ. */
  const palabrasVisibles = (paginas) => [
    ...new Set(paginas.flatMap((pagina) => pagina.cotejo?.palabras ?? [])),
  ];

  /** De qué páginas sale un dato del documento de identidad: su texto y/o su MRZ (la MRZ comprobada, la primera). */
  function fuentesBase(dato, elegido, { pagina, posicionMrz }) {
    const fuentes = [];
    if (elegido.via === VIA.TEXTO) fuentes.push({ pagina, via: VIA.TEXTO });
    if (elegido.via === VIA.MRZ || elegido.coincide) fuentes.push({ pagina: posicionMrz, via: VIA.MRZ });
    return dato === 'dni' && elegido.comprobada ? fuentes.reverse() : fuentes;
  }

  /** ¿Se cambió este dato de la MRZ para que cuadrara con el texto? Sin separar, la corrección vale para apellidos y nombre. */
  function seCorrigio(dato, zona) {
    if (!zona?.corregidos) return false;
    return zona.nombresJuntos
      ? NOMBRES.includes(dato) && zona.corregidos.length > 0
      : zona.corregidos.includes(dato);
  }

  /**
   * Por qué un dato del documento de identidad queda en ámbar aunque no lo contradiga nada: un nombre de la MRZ
   * cambiado para que cuadre con el texto visible, o lo leído solo por su rótulo sin que la MRZ diga lo mismo.
   */
  function notaDeBase(dato, elegido, zona, pagina) {
    if (seCorrigio(dato, zona)) return NOTA.noCoincide;
    const sinControl = pagina?.sinConfirmar?.[dato] && elegido.via === VIA.TEXTO && !elegido.coincide;
    return sinControl ? NOTA.sinControlTexto : '';
  }

  /** Los candidatos que da el documento de identidad (texto + MRZ): uno por dato. */
  function candidatosBase(paginas) {
    const delTipo = paginas.map((_, i) => i).filter((i) => TIPOS_BASE.includes(paginas[i].tipo));
    const { propias: posiciones, dudosas } = identidadAjena.separar(paginas, delTipo);
    const { visual, donde } = primerosVisuales(paginas, posiciones);
    const mrzLeida = elegirMrz(paginas, posiciones);
    const { posicion } = mrzLeida;
    const zona = nombresMrz.depurar(mrzLeida.zona, palabrasVisibles(paginas));
    const candidatos = {};
    for (const [dato, elegido] of Object.entries(elegirDatos(visual, zona))) {
      if (!elegido.valor) continue;
      const fuentes = fuentesBase(dato, elegido, { pagina: donde[dato], posicionMrz: posicion });
      const rango = dato === 'dni' ? rangoDelDni(elegido) : RANGO_BASE;
      elegido.nota ||= notaDeBase(dato, elegido, zona, paginas[donde[dato]]);
      if (dudosas) elegido.nota ||= NOTA.noCoincide;
      candidatos[dato] = { ...elegido, rango, fuentes };
    }
    return candidatos;
  }

  /** Lo que dice de un dato un papel que no es documento de identidad (permiso, resguardo, certificado de la UE). */
  function valorAlternativo(pagina, dato) {
    const valor = pagina.visual[dato];
    if (!valor) return '';
    if (Array.isArray(valor)) return lecturaNombres.nombrePropio(valor);
    return dato === 'nacionalidad' ? nacionalidades.deTexto(valor) : valor;
  }

  function candidatosAlternativos(paginas, dato) {
    const candidatos = [];
    for (const [orden, tipo] of TIPOS_ALTERNATIVOS.entries()) {
      paginas.forEach((pagina, posicion) => {
        const valor = pagina.tipo === tipo ? valorAlternativo(pagina, dato) : '';
        if (!valor) return;
        const nota = pagina.notas[dato] ?? '';
        const rango = PRIMER_RANGO_ALTERNATIVO + orden;
        candidatos.push({
          valor,
          nota,
          fija: Boolean(nota),
          rango,
          fuentes: [{ pagina: posicion, via: VIA.TEXTO }],
        });
      });
    }
    return candidatos;
  }

  /** El DNI/NIE que citan el banco o la Seguridad Social: solo vale cuando ningún documento da el suyo. */
  function candidatosCitados(paginas) {
    return paginas.flatMap((pagina, posicion) =>
      TIPOS_QUE_CITAN.includes(pagina.tipo) && pagina.visual.referencia
        ? [
            {
              valor: pagina.visual.referencia,
              nota: NOTA_DE_RESPALDO.soloCitado,
              rango: RANGO_DNI.cita,
              fuentes: [{ pagina: posicion, via: VIA.CITA }],
            },
          ]
        : [],
    );
  }

  /**
   * El nombre que da el titular de una cuenta («nombre y dos apellidos») cuando ningún otro papel lo da: los dos
   * últimos términos son los apellidos. Solo si el papel no cita el documento de otra persona. Siempre en ámbar.
   */
  function candidatosDelTitular(paginas, dato, dni) {
    return paginas.flatMap((pagina, posicion) => {
      const palabras = String(pagina.visual.titular ?? '')
        .split(/\s+/)
        .filter(Boolean);
      const citado = pagina.visual.referencia;
      const esBanco = TIPOS_DE_BANCO.includes(pagina.tipo);
      if (!esBanco || palabras.length < MIN_PALABRAS_DE_TITULAR || (citado && dni && citado !== dni))
        return [];
      const corte = palabras.length - APELLIDOS_DEL_TITULAR;
      const valor = dato === 'nombre' ? palabras.slice(0, corte) : palabras.slice(corte);
      const fuentes = [{ pagina: posicion, via: VIA.TEXTO }];
      return [
        {
          valor: lecturaNombres.nombrePropio(valor),
          nota: NOTA_DE_RESPALDO.deTitular,
          fija: true,
          rango: RANGO_TITULAR,
          fuentes,
        },
      ];
    });
  }

  /** Lo que se usa cuando ningún documento da el dato: el DNI/NIE que cita otro papel y el nombre que da el titular de la cuenta. */
  function candidatosDeRespaldo(paginas, dato, dni) {
    if (dato === 'dni') return candidatosCitados(paginas);
    return ['nombre', 'apellidos'].includes(dato) ? candidatosDelTitular(paginas, dato, dni) : [];
  }

  /** Une los candidatos de un dato: gana el de mejor rango y se apunta quién más dice lo mismo y quién discrepa. */
  function resolver(candidatos, paginas) {
    const [ganador, ...resto] = [...candidatos].sort((a, b) => a.rango - b.rango);
    if (!ganador) return null;
    const iguales = resto.filter((candidato) => igual(candidato.valor, ganador.valor));
    const discrepa = resto.find((candidato) => !igual(candidato.valor, ganador.valor) && !candidato.fija);
    const deOtroPapel = discrepa
      ? notaDeOtroPapel(rotuloDe(paginas[discrepa.fuentes[0].pagina]), discrepa.valor)
      : '';
    // Que otro papel diga otra cosa no lo arregla ningún cotejo: la nota se queda aunque otros papeles confirmen.
    return {
      valor: ganador.valor,
      nota: ganador.nota || deOtroPapel,
      fija: Boolean(ganador.fija || (!ganador.nota && deOtroPapel)),
      fuentes: [ganador, ...iguales].flatMap((candidato) => candidato.fuentes),
    };
  }

  /** Cuántos documentos distintos (no páginas: el anverso y el reverso son uno) hay en estas páginas. */
  const documentosDistintos = (paginas, posiciones) =>
    new Set(posiciones.map((posicion) => grupoDe(paginas[posicion]))).size;

  /** Los papeles que confirman un dato de identidad: otro documento con el mismo DNI/NIE y todo el nombre (L-13). */
  function confirmadores(paginas, identidad, fuentes) {
    const piezas = cotejo.piezasDeNombre(identidad.apellidos?.valor, identidad.nombre?.valor);
    const ordenes = cotejo.ordenesDeNombre(identidad.apellidos?.valor, identidad.nombre?.valor);
    const usados = new Set(fuentes.map(({ pagina }) => grupoDe(paginas[pagina])));
    return paginas
      .map((pagina, posicion) => ({ pagina, posicion }))
      .filter(({ pagina }) => !usados.has(grupoDe(pagina)))
      .filter(
        ({ pagina }) =>
          pagina.cotejo && cotejo.confirma(pagina.cotejo, identidad.dni?.valor, piezas, ordenes),
      )
      .map(({ posicion }) => posicion);
  }

  /**
   * Los datos de identidad de la persona (apellidos, nombre, DNI/NIE, nacimiento, sexo, nacionalidad y caducidad)
   * con su origen y su cotejo: { dato: { valor, nota, fija, fuentes, confirmadoPor, confirmado } }.
   */
  function elegirIdentidad(paginas) {
    const base = candidatosBase(paginas);
    const datos = {};
    const alternativos = Object.fromEntries(
      DATOS_ALTERNATIVOS.map((d) => [d, candidatosAlternativos(paginas, d)]),
    );
    const orden = [
      'dni',
      ...[...new Set([...Object.keys(base), ...DATOS_ALTERNATIVOS])].filter((d) => d !== 'dni'),
    ];
    for (const dato of orden) {
      const candidatos = [base[dato], ...(alternativos[dato] ?? [])].filter(Boolean);
      if (candidatos.length === 0) candidatos.push(...candidatosDeRespaldo(paginas, dato, datos.dni?.valor));
      const resuelto = resolver(candidatos, paginas);
      if (resuelto) datos[dato] = { ...resuelto, confirmadoPor: [] };
    }
    identidadDni.aplicar(datos, paginas);
    for (const dato of DATOS_A_COTEJAR.filter((d) => datos[d])) {
      datos[dato].confirmadoPor = confirmadores(paginas, datos, datos[dato].fuentes);
    }
    for (const resuelto of Object.values(datos)) {
      const posiciones = [...resuelto.fuentes, ...resuelto.confirmadoPor.map((pagina) => ({ pagina }))];
      resuelto.confirmado =
        documentosDistintos(
          paginas,
          posiciones.map(({ pagina }) => pagina),
        ) >= 2;
      if (resuelto.confirmado && !resuelto.fija) resuelto.nota = '';
    }
    return datos;
  }

  raiz.App.identidad = { elegirIdentidad, grupoDe, resolver, documentosDistintos };
})(typeof window !== 'undefined' ? window : globalThis);
