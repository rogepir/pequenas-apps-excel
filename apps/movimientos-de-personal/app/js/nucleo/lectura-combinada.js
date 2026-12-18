/**
 * App.lecturaCombinada — junta lo leído en varias páginas del mismo trabajador y decide qué se escribe en cada
 * campo del formulario de alta (O-01, O-03, O-06, L-12 a L-15). La identidad sale de App.identidad (documento de
 * identidad con su MRZ, permiso, resguardo, certificado de la UE, cotejados con el resto de papeles); el domicilio,
 * el IBAN y el NUSS, del texto de su página. Cuando un dato no se puede comprobar o los papeles discrepan se
 * rellena pero con una nota para dejarlo en ámbar. Solo se rellena lo que pasa su comprobación; lo demás queda
 * vacío y se avisa. Si los documentos de identidad son de personas distintas no se mezclan: no se rellena nada y
 * se avisa. Funciones puras: de las páginas leídas por App.lecturaPaginas a
 * { valores, notas, avisos, mezcla, origenes, extras, faltantes }.
 */
(function (raiz) {
  'use strict';

  const { clasificador, identidad, identidadDocumento, cotejo, lecturaAvisos, codigoPostalLeido } = raiz.App;
  const { padronContraste } = raiz.App;
  const { TIPOS_DE_BANCO, ROTULO } = clasificador;
  const { NIVEL, aviso } = lecturaAvisos;

  // Lo que solo se lee del texto de su página (no tiene MRZ con la que contrastarlo).
  const SOLO_DEL_TEXTO = ['domicilio', 'cp', 'poblacion', 'provincia', 'iban', 'nuss'];
  const SEXO = { F: 'Mujer', M: 'Hombre' };
  const FRASE_PADRON =
    'El volante de empadronamiento trae otro domicilio (otra población u otra calle) que el documento de identidad: revisa cuál es el vigente.';
  const FRASE_CP = {
    mismaCalle: 'leído en otro papel, con la misma calle que el documento de identidad',
    mismoMunicipio: 'leído en otro papel del mismo municipio, pero sin la misma dirección: revísalo',
  };

  /** El DNI/NIE con el que se identifica una página: el del texto o, si no lo trae, el de su MRZ comprobada. */
  function documentoDePagina(pagina) {
    const deMrz = identidadDocumento.documentoDeMrz(pagina.mrz);
    return pagina.visual.dni || (deMrz.comprobado ? deMrz.valor : '');
  }

  /** Los DNI/NIE distintos que identifican a las páginas; más de uno quiere decir que son varias personas. */
  function documentosDeIdentidad(paginas) {
    const distintos = [];
    for (const documento of paginas.map(documentoDePagina).filter(Boolean)) {
      if (!distintos.some((visto) => raiz.App.dniONie.mismoNumero(visto, documento)))
        distintos.push(documento);
    }
    return distintos;
  }

  /** ¿Coincide el titular de cada cuenta (certificado o app del banco) con la persona? Ámbar si no (L-14); `null` si no hay con qué compararlo. */
  function titularesDeCuentas(paginas, valores, nombreDelBanco) {
    const piezas = nombreDelBanco ? [] : cotejo.piezasDeNombre(valores.apellidos, valores.nombre);
    return paginas.map((pagina, posicion) => {
      const titular = TIPOS_DE_BANCO.includes(pagina.tipo) ? (pagina.visual.titular ?? '') : '';
      return { posicion, titular, coincide: cotejo.titularCoincide(titular, piezas) };
    });
  }

  // --- De dónde sale cada dato ---------------------------------------------------------------------

  function ubicacionDe(paginas, posicion) {
    return paginas[posicion].ubicacion ?? { archivo: posicion + 1, pagina: 1 };
  }

  /** Una fuente para la pantalla: de qué papel (tipo y rótulo), de qué archivo y página, y su caja en la foto. */
  function fuenteComoOrigen(paginas, dato, { pagina: posicion, via }) {
    const pagina = paginas[posicion];
    const caja = via === identidadDocumento.VIA.MRZ ? pagina.cajas.mrz : pagina.cajas[dato];
    return {
      tipo: pagina.tipo,
      rotulo: ROTULO[pagina.tipo],
      ...ubicacionDe(paginas, posicion),
      via,
      caja: caja ?? null,
    };
  }

  const dondeEstaEnLasFotos = ({ rotulo, archivo, pagina, trozo, via }) =>
    `${rotulo} (archivo ${archivo}${pagina > 1 ? `, página ${pagina}` : ''}${trozo ? `, parte ${trozo}` : ''})${via === identidadDocumento.VIA.MRZ ? ' · zona MRZ' : ''}`;

  /**
   * El origen de un dato para la pantalla: { fuentes, confirmadoPor, confirmado, texto }. `fuentes`, los papeles de
   * los que sale, y `confirmadoPor`, los otros que lo confirman, son listas de { tipo, rotulo, archivo, pagina, via,
   * caja } (`caja` solo si se dieron las palabras del motor). `texto` es una frase hecha para ponerla junto al campo.
   */
  function origenDe(paginas, dato, resuelto) {
    const fuentes = resuelto.fuentes.map((fuente) => fuenteComoOrigen(paginas, dato, fuente));
    const confirmadoPor = (resuelto.confirmadoPor ?? []).map((pagina) =>
      fuenteComoOrigen(paginas, dato, { pagina, via: identidadDocumento.VIA.TEXTO }),
    );
    const documentos = identidad.documentosDistintos(paginas, [
      ...resuelto.fuentes.map(({ pagina }) => pagina),
      ...(resuelto.confirmadoPor ?? []),
    ]);
    const confirmado = documentos >= 2;
    const comprobado = resuelto.comprobado ?? paginas[resuelto.fuentes[0].pagina].comprobado?.[dato];
    const texto = [
      dondeEstaEnLasFotos(fuentes[0]),
      comprobado,
      confirmado ? `confirmado por ${documentos} documentos` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return { fuentes, confirmadoPor, confirmado, texto };
  }

  /** Los datos que solo vienen del texto de su página: el primer papel que lo trae, con quien más diga lo mismo. */
  function datosDeTexto(paginas) {
    const datos = {};
    for (const dato of SOLO_DEL_TEXTO) {
      const candidatos = paginas.flatMap((pagina, posicion) =>
        pagina.visual[dato]
          ? [
              {
                valor: pagina.visual[dato],
                nota: pagina.notas[dato] ?? '',
                rango: posicion,
                fuentes: [{ pagina: posicion, via: identidadDocumento.VIA.TEXTO }],
              },
            ]
          : [],
      );
      const resuelto = identidad.resolver(candidatos, paginas);
      if (resuelto) datos[dato] = resuelto;
    }
    return datos;
  }

  /**
   * El código postal que el documento de identidad no imprime, escrito en otro papel del expediente (Seguridad
   * Social, banco) y del mismo municipio. En ámbar salvo que esa hoja traiga también la dirección de la persona.
   */
  function codigoPostalDeOtroPapel(paginas, elegidos) {
    if (elegidos.cp || !elegidos.poblacion) return null;
    const { poblacion, provincia, domicilio } = elegidos;
    const hallazgo = codigoPostalLeido.buscar(paginas, poblacion.valor, provincia?.valor, domicilio?.valor);
    if (!hallazgo) return null;
    return {
      valor: hallazgo.cp,
      nota: hallazgo.mismaDireccion ? '' : FRASE_CP.mismoMunicipio,
      comprobado: hallazgo.mismaDireccion ? FRASE_CP.mismaCalle : FRASE_CP.mismoMunicipio,
      fuentes: [{ pagina: hallazgo.pagina, via: identidadDocumento.VIA.TEXTO }],
    };
  }

  /** Si un volante de empadronamiento trae otro domicilio, el del documento de identidad va a revisar entero. */
  function avisarSiElPadronDifiere(paginas, valores, notas) {
    if (!valores.domicilio || notas.domicilio || !padronContraste.difiere(paginas, valores)) return;
    for (const dato of ['domicilio', 'poblacion', 'provincia', 'cp'])
      if (valores[dato]) notas[dato] = [notas[dato], FRASE_PADRON].filter(Boolean).join(' ');
  }

  /** El BIC del primer papel del banco que lo trae. */
  const bicDe = (paginas) => paginas.map((pagina) => pagina.visual.bic).find(Boolean) ?? '';

  /** Lo que se sabe del titular de la cuenta de la que sale el IBAN (`resuelto.fuentes[0].pagina` es su posición). */
  function titularDelIban(resuelto, titulares) {
    const fuente = resuelto.fuentes[0];
    const cuenta = fuente && titulares.find((titular) => titular.posicion === fuente.pagina);
    return cuenta?.titular ? { texto: cuenta.titular, coincide: cuenta.coincide } : null;
  }

  const textoDe = (valor, dato) => (dato === 'sexo' ? SEXO[valor] : valor);

  /**
   * Junta las páginas leídas de una persona.
   * @param {object[]} paginas  lo que devuelve App.lecturaPaginas.leer, una por foto o página de PDF
   * @param {Date} hoy
   * @returns {{valores: object, notas: object, avisos: {nivel: string, texto: string}[], mezcla: boolean,
   *   origenes: object, extras: object, faltantes: {clave: string, texto: string}[]}}
   *   valores: texto para cada campo del formulario que se puede rellenar; notas: por qué un valor queda en ámbar;
   *   mezcla: hay documentos de identidad de personas distintas (entonces `valores` va vacío); origenes: de qué
   *   papeles sale cada valor y quién lo confirma (ver `origenDe`; el del IBAN lleva además `titular` y `bic`);
   *   extras: datos leídos que el formulario no tiene (`bic`); faltantes: los papeles que se echan en falta.
   */
  function combinar(paginas, hoy) {
    const documentos = documentosDeIdentidad(paginas);
    if (documentos.length > 1) {
      return {
        valores: {},
        notas: {},
        avisos: [lecturaAvisos.avisoDeMezcla(documentos)],
        mezcla: true,
        origenes: {},
        extras: {},
        faltantes: [],
      };
    }
    const elegidos = { ...identidad.elegirIdentidad(paginas), ...datosDeTexto(paginas) };
    const cpDeOtro = codigoPostalDeOtroPapel(paginas, elegidos);
    if (cpDeOtro) elegidos.cp = cpDeOtro;
    const valores = {};
    const notas = {};
    const origenes = {};
    for (const [dato, resuelto] of Object.entries(elegidos)) {
      valores[dato] = textoDe(resuelto.valor, dato);
      if (resuelto.nota) notas[dato] = resuelto.nota;
      origenes[dato] = origenDe(paginas, dato, resuelto);
    }
    // Si el nombre de la persona sale del propio banco, compararlo con su titular no dice nada.
    const fuenteDelNombre = elegidos.apellidos?.fuentes[0];
    const nombreDelBanco = fuenteDelNombre && TIPOS_DE_BANCO.includes(paginas[fuenteDelNombre.pagina].tipo);
    avisarSiElPadronDifiere(paginas, valores, notas);
    const titulares = titularesDeCuentas(paginas, valores, nombreDelBanco);
    const bic = bicDe(paginas);
    if (origenes.iban)
      Object.assign(origenes.iban, { titular: titularDelIban(elegidos.iban, titulares), bic });
    const descartados = Object.assign({}, ...paginas.map((pagina) => pagina.descartados));
    const avisos = [
      ...lecturaAvisos.avisoDeCaducidad(valores.caducidad, hoy),
      ...lecturaAvisos.avisosDeFaltas(paginas, valores, descartados),
      ...lecturaAvisos.avisosDeReferencias(paginas, valores.dni),
      ...lecturaAvisos.avisosDeTitular(
        titulares,
        `${valores.nombre ?? ''} ${valores.apellidos ?? ''}`.trim(),
      ),
      ...lecturaAvisos.avisoDeDomicilio(paginas),
      ...paginas.flatMap((pagina) => pagina.avisos.map((texto) => aviso(NIVEL.AMBAR, texto))),
    ];
    const faltantes = lecturaAvisos.faltantesDe(paginas, valores);
    return { valores, notas, avisos, mezcla: false, origenes, extras: bic ? { bic } : {}, faltantes };
  }

  raiz.App.lecturaCombinada = { NIVEL, combinar };
})(typeof window !== 'undefined' ? window : globalThis);
