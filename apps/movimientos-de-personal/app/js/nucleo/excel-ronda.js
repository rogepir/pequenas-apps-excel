/**
 * App.excelRonda — el Excel de una ronda de movimientos (M-09): una fila por persona, columnas de entrada
 * (azules) y columnas calculadas con fórmula real. Es la plantilla de `demo/ejemplo_ronda_movimientos.xlsx`.
 * Las columnas y su disposición están en App.rondaColumnas. Construye el libro de ExcelJS; descargarlo es
 * cosa de la pantalla.
 */
(function (raiz) {
  'use strict';

  const { MAX_PERSONAS, JORNADA_MAXIMA, ANIO_MIN, ANIO_PERMANENTE } = raiz.App.constantes;
  const { formulas: F, excelListas, excelAvisos, excelComun, rondaColumnas: R, campos } = raiz.App;
  const { FORMATO, ESTILO, nuevoLibro, nuevaHoja, cabecera, tarjeta } = raiz.Kit.excelBrigada;
  const { letra } = excelListas;
  const { COLUMNAS, COLUMNA, FILA_INICIAL, FILA_FINAL, FILA_CABECERA, rangoDe } = R;

  const LISTAS_DE_LA_RONDA = ['motivos', 'centros', 'categorias', 'tiposContrato'];
  const COLUMNAS_CON_LISTA = ['motivo', 'centro', 'puesto', 'tipoContrato'];
  const COLUMNAS_CON_FECHA = ['caducidad', 'nacimiento', 'inicio', 'fin'];
  const COL_PRIMERA_TARJETA = 3;
  const COLUMNAS_CONGELADAS = 4;
  const ALTO_CABECERA = 32;
  const ALTO_SEPARADOR_TARJETAS = 10;
  // Los meses de Date empiezan en 0: la validación de fechas va del 1 de enero de ANIO_MIN al 31/12 de 9999.
  const ENERO = 0;
  const DICIEMBRE = 11;
  const ULTIMO_DIA_DEL_MES = 31;
  const FECHA_MINIMA = new Date(Date.UTC(ANIO_MIN, ENERO, 1));
  const FECHA_MAXIMA = new Date(Date.UTC(ANIO_PERMANENTE, DICIEMBRE, ULTIMO_DIA_DEL_MES));
  const LEYENDAS = [
    `Celdas azules: datos del formulario (hasta ${MAX_PERSONAS} personas). Sin color: fórmulas.`,
    'Una celda vacía es un dato que ese movimiento no necesita o que falta.',
  ];
  const FILA_LEYENDAS = FILA_FINAL + 2;
  const ULTIMA_FILA_IMPRESA = FILA_LEYENDAS + LEYENDAS.length - 1;

  // --- Resumen de arriba ----------------------------------------------------------------------

  /** Las tarjetas de resumen, de izquierda a derecha; `formula` recibe una función que da el rango de una columna. */
  const TARJETAS = [
    {
      etiqueta: 'Personas en la ronda',
      formula: (rango) => `COUNTA(${rango('motivo')})`,
      formato: FORMATO.entero,
    },
    {
      etiqueta: 'Con avisos',
      formula: (rango) => {
        const avisos = rango('aviso');
        return `SUMPRODUCT((${avisos}<>"")*(${avisos}<>"${F.TEXTO.OK}"))`;
      },
      formato: FORMATO.entero,
      alerta: true,
    },
    { etiqueta: 'Días totales', formula: (rango) => `SUM(${rango('dias')})`, formato: FORMATO.entero },
    {
      etiqueta: 'Edad media',
      formula: (rango) => `IFERROR(AVERAGE(${rango('edad')}),0)`,
      formato: R.FORMATO_EDAD,
    },
  ];

  function escribirResumen(hoja, fecha) {
    TARJETAS.forEach(({ formula, ...tarjetaDeResumen }, i) =>
      tarjeta(hoja, {
        ...tarjetaDeResumen,
        fila: R.FILA_TARJETAS,
        columna: COL_PRIMERA_TARJETA + i,
        formula: formula(rangoDe),
      }),
    );
    hoja.getRow(R.FILA_TARJETAS + 2).height = ALTO_SEPARADOR_TARJETAS;
    excelComun.escribirFechaDeReferencia(hoja, {
      fila: R.FILA_FECHA,
      columna: R.COL_ETIQUETA_FECHA,
      etiqueta: 'Fecha de la ronda',
      fecha,
    });
  }

  // --- Cabeceras y filas ----------------------------------------------------------------------

  function escribirCabeceras(hoja) {
    hoja.getRow(FILA_CABECERA).height = ALTO_CABECERA;
    cabecera(
      hoja,
      FILA_CABECERA,
      R.COL_INICIAL,
      COLUMNAS.map((c) => c.titulo),
    );
    let grupoAnterior = null;
    for (const columna of COLUMNAS) {
      const celdaCabecera = hoja.getCell(FILA_CABECERA, COLUMNA[columna.clave]);
      celdaCabecera.alignment = { wrapText: true, vertical: 'middle' };
      const seccion = ESTILO.seccion(hoja.getCell(R.FILA_GRUPOS, COLUMNA[columna.clave]));
      if (columna.grupo !== grupoAnterior) seccion.value = columna.grupo.toUpperCase();
      grupoAnterior = columna.grupo;
    }
  }

  function escribirCelda(hoja, fila, columna, valor, referencias, rangos) {
    const celda = hoja.getCell(fila, COLUMNA[columna.clave]);
    if (columna.formula) {
      ESTILO.formula(celda);
      celda.value = { formula: columna.formula(referencias, rangos) };
      if (columna.formato) celda.numFmt = columna.formato;
    } else {
      excelComun.escribirEntrada(celda, valor, columna.formato);
    }
    if (columna.formato) celda.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  function escribirFilas(hoja, filas, rangos) {
    for (let fila = FILA_INICIAL; fila <= FILA_FINAL; fila++) {
      const persona = filas[fila - FILA_INICIAL] ?? {};
      const referencias = R.celdasDeFila(fila);
      for (const columna of COLUMNAS)
        escribirCelda(hoja, fila, columna, persona[columna.clave], referencias, rangos);
      hoja.getRow(fila).height = excelComun.ALTO_FILA;
    }
  }

  // --- Validaciones y colores de aviso --------------------------------------------------------

  function validar(hoja, clave, regla) {
    for (let fila = FILA_INICIAL; fila <= FILA_FINAL; fila++) {
      hoja.getCell(fila, COLUMNA[clave]).dataValidation = {
        allowBlank: true,
        showErrorMessage: true,
        ...regla,
      };
    }
  }

  /** Listas desplegables en los datos que salen de la hoja «Listas»; fechas y jornada dudosas, solo como aviso. */
  function ponerValidaciones(hoja, rangos) {
    for (const clave of COLUMNAS_CON_LISTA) {
      validar(hoja, clave, excelComun.validacionDeLista(rangos[campos.CAMPOS[clave].lista]));
    }
    for (const clave of COLUMNAS_CON_FECHA) {
      validar(hoja, clave, {
        type: 'date',
        operator: 'between',
        formulae: [FECHA_MINIMA, FECHA_MAXIMA],
        errorStyle: 'warning',
        errorTitle: 'Fecha dudosa',
        error: 'Escribe una fecha dd/mm/aaaa.',
      });
    }
    validar(hoja, 'jornada', {
      type: 'decimal',
      operator: 'between',
      formulae: [0, JORNADA_MAXIMA],
      errorStyle: 'warning',
      errorTitle: 'Jornada dudosa',
      error: `Horas por semana, de 0 a ${JORNADA_MAXIMA}.`,
    });
  }

  /** (columna, condición sobre la primera celda, tipo de aviso) */
  const REGLAS_DE_AVISO = [
    ['aviso', (c) => `AND(${c}<>"",${c}<>"${F.TEXTO.OK}")`, 'alerta'],
    ['aviso', (c) => `${c}="${F.TEXTO.OK}"`, 'ok'],
    ['letra', (c) => `${c}="${F.TEXTO.REVISAR}"`, 'alerta'],
    ['estadoDoc', (c) => `${c}="${F.TEXTO.CADUCADO}"`, 'alerta'],
    ['estadoDoc', (c) => F.caducaPronto(c), 'ambar'],
  ];

  function ponerColoresDeAviso(hoja) {
    for (const [clave, condicion, tipo] of REGLAS_DE_AVISO) {
      excelAvisos.avisar(hoja, rangoDe(clave), condicion(`${letra(COLUMNA[clave])}${FILA_INICIAL}`), tipo);
    }
  }

  // --- Hoja completa --------------------------------------------------------------------------

  function escribirLeyendas(hoja) {
    LEYENDAS.forEach((texto, i) => {
      ESTILO.leyenda(hoja.getCell(FILA_LEYENDAS + i, R.COL_INICIAL)).value = texto;
    });
  }

  function ajustarImpresion(hoja) {
    hoja.views = [
      { state: 'frozen', xSplit: COLUMNAS_CONGELADAS, ySplit: FILA_CABECERA, showGridLines: false },
    ];
    excelComun.ajustarImpresion(
      hoja,
      `B1:${letra(R.ULTIMA_COLUMNA)}${ULTIMA_FILA_IMPRESA}`,
      excelComun.MARGENES.ronda,
    );
  }

  /**
   * Libro de ExcelJS con la ronda: hoja «Ronda» y hoja «Listas».
   * @param {object[]} filas  una por persona (como las que devuelve App.armado.filaDeRonda), máximo 10
   * @param {Date} fecha  fecha de la ronda: referencia de edades, caducidades y avisos
   */
  function construir(filas, fecha) {
    const libro = nuevoLibro();
    const hoja = nuevaHoja(libro, 'Ronda', {
      titulo: 'Movimientos de personal',
      subtitulo: `Ronda del ${raiz.Kit.fechas.corta(fecha)}`,
      anchos: [2, ...COLUMNAS.map((c) => c.ancho)],
      rol: 'resultados',
      filaCabecera: FILA_CABECERA,
    });
    const rangos = excelListas.hojaDeListas(
      libro,
      'Valores admitidos en la ronda',
      excelListas.bloquesDeDatos(LISTAS_DE_LA_RONDA),
    );
    escribirResumen(hoja, fecha);
    escribirCabeceras(hoja);
    escribirFilas(hoja, filas.slice(0, MAX_PERSONAS), rangos);
    ponerValidaciones(hoja, rangos);
    ponerColoresDeAviso(hoja);
    escribirLeyendas(hoja);
    ajustarImpresion(hoja);
    return libro;
  }

  raiz.App.excelRonda = { COLUMNAS, FILA_INICIAL, FILA_FINAL, construir };
})(typeof window !== 'undefined' ? window : globalThis);
