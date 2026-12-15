/**
 * App.excelFicha — los Excels de una sola persona: la ficha de alta (M-09) y la ficha de finiquito.
 * Mismo diseño que la ronda: etiqueta a la izquierda, dato en azul y, a la derecha, una comprobación
 * calculada con fórmula (letra del DNI, estado del documento, edad, días de contrato…).
 */
(function (raiz) {
  'use strict';

  const { formulas: F, excelListas, excelAvisos, excelComun, especificacion, campos } = raiz.App;
  const { FORMATO, ESTILO, estiloFila, nuevoLibro, nuevaHoja } = raiz.Kit.excelBrigada;
  const { letra } = excelListas;
  const { ALTO_FILA, escribirEntrada, validacionDeLista } = excelComun;

  const COL_ETIQUETA = 2;
  const COL_DATO = 3;
  const COL_COMPROBACION = 4;
  const FILA_FECHA = 3;
  const FILA_PRIMERA_SECCION = FILA_FECHA + 2;
  const ANCHOS_ALTA = [2, 34, 48, 36];
  const LISTAS_DE_LA_ALTA = [
    'motivosAlta',
    'centros',
    'categorias',
    'tiposContrato',
    'convenios',
    'sexos',
    'provincias',
    'estudios',
    'estadosCiviles',
    'sino',
  ];
  const FORMATO_CP = '00000';
  const FORMATO_ANIOS = '0 "años"';
  const FORMATO_DIAS = '#,##0 "días"';
  const FORMATO_DEL_TIPO = {
    caducidad: FORMATO.fecha,
    nacimiento: FORMATO.fecha,
    fecha: FORMATO.fecha,
    fin: FORMATO.fecha,
    cp: FORMATO_CP,
    jornada: excelComun.FORMATO_HORAS,
  };

  /** Filas calculadas que van justo debajo de un dato: aparecen siempre, aunque el dato esté vacío. */
  const CALCULADOS_TRAS = {
    centro: [
      {
        clave: 'responsable',
        etiqueta: 'Responsable',
        formula: (r, l) => F.buscar(r.centro, l.responsables, l.centros),
      },
      {
        clave: 'coste',
        etiqueta: 'Código de coste',
        formula: (r, l) => F.buscar(r.centro, l.costes, l.centros),
      },
    ],
  };

  /** Comprobación calculada que se escribe en la columna de la derecha de un dato. */
  const COMPROBACION_DNI = { formula: (r) => F.letraDni(r.dni), aviso: F.TEXTO.REVISAR };
  const COMPROBACIONES_ALTA = {
    dni: COMPROBACION_DNI,
    caducidad: { formula: (r) => F.estadoDocumento(r.caducidad, r.fecha) },
    nacimiento: { formula: (r) => F.edad(r.nacimiento, r.inicio, r.fecha), formato: FORMATO_ANIOS },
    fin: { formula: (r) => F.diasDeContrato(r.inicio, r.fin), formato: FORMATO_DIAS },
  };

  // --- Disposición: en qué fila va cada cosa --------------------------------------------------

  /** Agrupa la especificación en secciones: [{ titulo, elementos }], respetando el orden. */
  function seccionesDe(especificada, grupoDe) {
    const secciones = [];
    for (const elemento of especificada) {
      const titulo = grupoDe(elemento);
      const actual = secciones.find((seccion) => seccion.titulo === titulo);
      if (actual) actual.elementos.push(elemento);
      else secciones.push({ titulo, elementos: [elemento] });
    }
    return secciones;
  }

  /** Reparte las filas: la fecha de referencia arriba y después cada sección con sus datos y calculados. */
  function disponer(secciones) {
    const filas = [];
    let fila = FILA_PRIMERA_SECCION;
    const referencias = { fecha: `$${letra(COL_DATO)}$${FILA_FECHA}` };
    for (const seccion of secciones) {
      filas.push({ seccion: seccion.titulo, fila: fila++ });
      for (const elemento of seccion.elementos) {
        filas.push({ elemento, fila });
        referencias[elemento.clave] = `${letra(COL_DATO)}${fila++}`;
        for (const calculado of CALCULADOS_TRAS[elemento.clave] ?? []) {
          filas.push({ calculado, fila });
          referencias[calculado.clave] = `${letra(COL_DATO)}${fila++}`;
        }
      }
      fila++;
    }
    return { filas, referencias, siguiente: fila };
  }

  // --- Escritura ------------------------------------------------------------------------------

  function escribirSeccion(hoja, fila, titulo, ultimaColumna) {
    estiloFila(hoja, fila, COL_ETIQUETA, ultimaColumna, 'seccion');
    hoja.getCell(fila, COL_ETIQUETA).value = titulo.toUpperCase();
  }

  function escribirEtiqueta(hoja, fila, texto) {
    const celda = hoja.getCell(fila, COL_ETIQUETA);
    celda.value = texto;
    ESTILO.texto(celda);
    hoja.getRow(fila).height = ALTO_FILA;
  }

  function escribirDato(hoja, fila, elemento, valor, rangos) {
    const definicion = especificacion.definicion(elemento);
    const celda = escribirEntrada(hoja.getCell(fila, COL_DATO), valor, FORMATO_DEL_TIPO[definicion.tipo]);
    celda.alignment = { horizontal: 'left' };
    if (definicion.tipo === 'lista') celda.dataValidation = validacionDeLista(rangos[definicion.lista]);
    return definicion;
  }

  function escribirCalculado(hoja, fila, calculado, disposicion, rangos) {
    escribirEtiqueta(hoja, fila, calculado.etiqueta);
    const celda = ESTILO.formula(hoja.getCell(fila, COL_DATO));
    celda.value = { formula: calculado.formula(disposicion.referencias, rangos) };
  }

  function escribirComprobacion(hoja, fila, comprobacion, referencias) {
    const celda = ESTILO.formula(hoja.getCell(fila, COL_COMPROBACION));
    celda.value = { formula: comprobacion.formula(referencias) };
    if (comprobacion.formato) celda.numFmt = comprobacion.formato;
    celda.alignment = { horizontal: 'left' };
    if (comprobacion.aviso) {
      const ref = `${letra(COL_COMPROBACION)}${fila}`;
      excelAvisos.avisar(hoja, ref, `${ref}="${comprobacion.aviso}"`, 'alerta');
      excelAvisos.avisar(hoja, ref, `${ref}="${F.TEXTO.OK}"`, 'ok');
    }
  }

  function escribirFecha(hoja, fecha) {
    const celda = excelComun.escribirFechaDeReferencia(hoja, {
      fila: FILA_FECHA,
      columna: COL_ETIQUETA,
      etiqueta: 'Fecha de elaboración',
      fecha,
    });
    celda.alignment = { horizontal: 'left' };
  }

  /** Escribe secciones y datos; devuelve la fila libre siguiente. */
  function escribirSecciones(
    hoja,
    disposicion,
    datos,
    comprobaciones,
    rangos,
    ultimaColumna = COL_COMPROBACION,
  ) {
    for (const entrada of disposicion.filas) {
      const { fila, elemento } = entrada;
      if (entrada.seccion) {
        escribirSeccion(hoja, fila, entrada.seccion, ultimaColumna);
      } else if (entrada.calculado) {
        escribirCalculado(hoja, fila, entrada.calculado, disposicion, rangos);
      } else {
        const definicion = escribirDato(hoja, fila, elemento, datos[elemento.clave], rangos);
        escribirEtiqueta(hoja, fila, definicion.etiqueta);
        const comprobacion = comprobaciones[elemento.clave];
        if (comprobacion) escribirComprobacion(hoja, fila, comprobacion, disposicion.referencias);
      }
    }
    return disposicion.siguiente;
  }

  function ajustarHoja(hoja, ultimaFila, ultimaColumna = COL_COMPROBACION) {
    excelComun.ajustarImpresion(hoja, `B1:${letra(ultimaColumna)}${ultimaFila}`, excelComun.MARGENES.ficha);
  }

  /**
   * Libro de la ficha de alta: hoja «Alta» y hoja «Listas».
   * @param {object} datos  los datos tipados de App.armado.alta
   * @param {Date} fecha  fecha de elaboración (referencia de edad y caducidad)
   */
  function construirAlta(datos, fecha) {
    const libro = nuevoLibro();
    const hoja = nuevaHoja(libro, 'Alta', {
      titulo: 'Alta de trabajador',
      subtitulo: `Ficha del ${raiz.Kit.fechas.corta(fecha)}`,
      anchos: ANCHOS_ALTA,
      rol: 'resultados',
    });
    const rangos = excelListas.hojaDeListas(
      libro,
      'Valores admitidos en la ficha',
      excelListas.bloquesDeDatos(LISTAS_DE_LA_ALTA),
    );
    // El certificado no tiene fila propia: su respuesta va delante de las observaciones (M-08).
    const filasAlta = especificacion
      .alta(datos.motivo)
      .filter((elemento) => elemento.clave !== 'certificado');
    const secciones = seccionesDe(filasAlta, (e) => campos.GRUPOS[especificacion.definicion(e).grupo]);
    const disposicion = disponer(secciones);
    escribirFecha(hoja, fecha);
    ajustarHoja(hoja, escribirSecciones(hoja, disposicion, datos, COMPROBACIONES_ALTA, rangos));
    return libro;
  }

  raiz.App.excelFicha = {
    COMPROBACION_DNI,
    construirAlta,
    seccionesDe,
    disponer,
    escribirSecciones,
    escribirFecha,
    ajustarHoja,
  };
})(typeof window !== 'undefined' ? window : globalThis);
