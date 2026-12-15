/**
 * App.rondaColumnas — la disposición de la hoja «Ronda» (M-09): en qué fila va cada bloque y qué columnas
 * tiene, de izquierda a derecha, con su título, su ancho, su formato y, si es calculada, su fórmula.
 * Lo usa App.excelRonda para escribir la hoja y las pruebas para leerla.
 */
(function (raiz) {
  'use strict';

  const { MAX_PERSONAS } = raiz.App.constantes;
  const { formulas: F, excelListas, excelComun } = raiz.App;
  const { FORMATO } = raiz.Kit.excelBrigada;
  const { letra } = excelListas;

  const COL_INICIAL = 2; // la columna A es el margen
  const FILA_TARJETAS = 3;
  const FILA_FECHA = 6;
  const FILA_GRUPOS = 7;
  const FILA_CABECERA = 8;
  const FILA_INICIAL = 9;
  const FILA_FINAL = FILA_INICIAL + MAX_PERSONAS - 1;
  const COL_ETIQUETA_FECHA = 3;
  const CELDA_FECHA = `$${letra(COL_ETIQUETA_FECHA + 1)}$${FILA_FECHA}`;
  const FORMATO_EDAD = '0.0';

  /** Columnas, de izquierda a derecha. `formula` recibe las celdas de la fila y los rangos de las listas. */
  const COLUMNAS = [
    {
      clave: 'numero',
      titulo: 'Nº',
      ancho: 5,
      grupo: 'Movimiento',
      formato: '0',
      formula: (r) => `IF(${r.motivo}="","",ROW()-${FILA_CABECERA})`,
    },
    { clave: 'motivo', titulo: 'Motivo', ancho: 26, grupo: 'Movimiento' },
    { clave: 'apellidos', titulo: 'Apellidos', ancho: 24, grupo: 'Trabajador' },
    { clave: 'nombre', titulo: 'Nombre', ancho: 14, grupo: 'Trabajador' },
    { clave: 'dni', titulo: 'DNI / NIE', ancho: 13, grupo: 'Trabajador' },
    {
      clave: 'caducidad',
      titulo: 'Caducidad del documento',
      ancho: 14,
      grupo: 'Trabajador',
      formato: FORMATO.fecha,
    },
    {
      clave: 'nacimiento',
      titulo: 'Fecha de nacimiento',
      ancho: 14,
      grupo: 'Trabajador',
      formato: FORMATO.fecha,
    },
    { clave: 'nuss', titulo: 'NUSS', ancho: 16, grupo: 'Trabajador' },
    { clave: 'iban', titulo: 'IBAN', ancho: 30, grupo: 'Trabajador' },
    { clave: 'centro', titulo: 'Centro', ancho: 16, grupo: 'Contrato' },
    { clave: 'puesto', titulo: 'Puesto / categoría', ancho: 24, grupo: 'Contrato' },
    { clave: 'tipoContrato', titulo: 'Tipo de contrato', ancho: 40, grupo: 'Contrato' },
    {
      clave: 'jornada',
      titulo: 'Jornada (h/semana)',
      ancho: 12,
      grupo: 'Contrato',
      formato: excelComun.FORMATO_HORAS,
    },
    { clave: 'inicio', titulo: 'Fecha de inicio', ancho: 12, grupo: 'Contrato', formato: FORMATO.fecha },
    { clave: 'fin', titulo: 'Fecha de fin', ancho: 12, grupo: 'Contrato', formato: FORMATO.fecha },
    { clave: 'observaciones', titulo: 'Observaciones', ancho: 58, grupo: 'Contrato' },
    {
      clave: 'responsable',
      titulo: 'Responsable',
      ancho: 14,
      grupo: 'Calculado',
      formula: (r, l) => F.buscar(r.centro, l.responsables, l.centros),
    },
    {
      clave: 'coste',
      titulo: 'Código de coste',
      ancho: 11,
      grupo: 'Calculado',
      formula: (r, l) => F.buscar(r.centro, l.costes, l.centros),
    },
    {
      clave: 'edad',
      titulo: 'Edad',
      ancho: 7,
      grupo: 'Calculado',
      formato: '0',
      formula: (r) => F.edad(r.nacimiento, r.inicio, CELDA_FECHA),
    },
    {
      clave: 'dias',
      titulo: 'Días de contrato',
      ancho: 10,
      grupo: 'Calculado',
      formato: FORMATO.entero,
      formula: (r) => F.diasDeContrato(r.inicio, r.fin),
    },
    {
      clave: 'letra',
      titulo: 'Letra DNI / NIE',
      ancho: 11,
      grupo: 'Calculado',
      formula: (r) => F.letraDni(r.dni),
    },
    {
      clave: 'estadoDoc',
      titulo: 'Estado del documento',
      ancho: 20,
      grupo: 'Calculado',
      formula: (r) => F.estadoDocumento(r.caducidad, CELDA_FECHA),
    },
    { clave: 'aviso', titulo: 'Aviso', ancho: 30, grupo: 'Calculado', formula: (r) => F.aviso(r) },
  ];

  /** Número de columna de cada clave, contando desde 1 (A = 1). */
  const COLUMNA = Object.fromEntries(COLUMNAS.map((c, i) => [c.clave, COL_INICIAL + i]));
  const ULTIMA_COLUMNA = COL_INICIAL + COLUMNAS.length - 1;

  /** «J9:J18»: las celdas de una columna para todas las personas de la ronda. */
  const rangoDe = (clave) => `${letra(COLUMNA[clave])}${FILA_INICIAL}:${letra(COLUMNA[clave])}${FILA_FINAL}`;

  /** {clave: «J9»}: las celdas de una fila, para las fórmulas de esa fila. */
  const celdasDeFila = (fila) =>
    Object.fromEntries(COLUMNAS.map((c) => [c.clave, `${letra(COLUMNA[c.clave])}${fila}`]));

  raiz.App.rondaColumnas = {
    COL_INICIAL,
    FILA_TARJETAS,
    FILA_FECHA,
    FILA_GRUPOS,
    FILA_CABECERA,
    FILA_INICIAL,
    FILA_FINAL,
    COL_ETIQUETA_FECHA,
    FORMATO_EDAD,
    COLUMNAS,
    COLUMNA,
    ULTIMA_COLUMNA,
    rangoDe,
    celdasDeFila,
  };
})(typeof window !== 'undefined' ? window : globalThis);
