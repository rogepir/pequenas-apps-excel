/**
 * App.formulas — las fórmulas de las columnas calculadas de los Excels. Cada función recibe las referencias
 * de celda (por ejemplo «F9» o «$D$6») y devuelve la fórmula sin el «=» inicial, que es lo que pide ExcelJS.
 * La edad, la caducidad y los avisos usan una «fecha de referencia» escrita en el libro, no HOY(), para
 * que el resultado no cambie al volver a abrir el archivo otro día.
 */
(function (raiz) {
  'use strict';

  const { DIAS_AVISO_CADUCIDAD, ANIO_PERMANENTE, EDAD_MINIMA } = raiz.App.constantes;
  const { LETRAS_DNI, INICIALES_NIE } = raiz.App.identificadores;
  const LARGO_DOCUMENTO = 9;
  const LARGO_DNI_NUMERO = 8;
  const LARGO_NIE_NUMERO = 7;

  /** Los textos que escriben las fórmulas; las reglas de color de los Excels preguntan por estos mismos. */
  const TEXTO = Object.freeze({
    OK: 'OK',
    REVISAR: 'Revisar',
    CADUCADO: 'Caducado',
    PERMANENTE: 'Permanente',
    VIGENTE: 'Vigente',
    CADUCA: 'Caduca',
  });

  /** Verdadero si la letra final del DNI/NIE corresponde a sus cifras (X/Y/Z cuentan como 0/1/2). */
  function letraCorrecta(dni) {
    const numeroDelDni = `IF(ISNUMBER(VALUE(LEFT(${dni},1))),LEFT(${dni},${LARGO_DNI_NUMERO}),FIND(LEFT(${dni},1),"${INICIALES_NIE}")-1&MID(${dni},2,${LARGO_NIE_NUMERO}))`;
    return `MID("${LETRAS_DNI}",MOD(VALUE(${numeroDelDni}),${LETRAS_DNI.length})+1,1)=RIGHT(${dni},1)`;
  }

  /** «OK» o «Revisar» según la letra del DNI/NIE. */
  const letraDni = (dni) =>
    `IF(${dni}="","",IF(IFERROR(AND(LEN(${dni})=${LARGO_DOCUMENTO},${letraCorrecta(dni)}),FALSE),` +
    `"${TEXTO.OK}","${TEXTO.REVISAR}"))`;

  /** «Vigente», «Caduca en N d», «Caducado» o «Permanente» respecto a la fecha de referencia. */
  const estadoDocumento = (caducidad, fecha) =>
    `IF(${caducidad}="","",IF(${caducidad}=DATE(${ANIO_PERMANENTE},1,1),"${TEXTO.PERMANENTE}",` +
    `IF(${caducidad}<${fecha},"${TEXTO.CADUCADO}",IF(${caducidad}-${fecha}<=${DIAS_AVISO_CADUCIDAD},` +
    `"${TEXTO.CADUCA} en "&(${caducidad}-${fecha})&" d","${TEXTO.VIGENTE}"))))`;

  /** Condición «el estado del documento empieza por Caduca» (caduca en N días, pero aún vale). */
  const caducaPronto = (estado) => `LEFT(${estado},${TEXTO.CADUCA.length})="${TEXTO.CADUCA}"`;

  /** Años cumplidos a la fecha de inicio o, si no hay, a la de referencia. */
  const edad = (nacimiento, inicio, fecha) =>
    `IF(${nacimiento}="","",IFERROR(DATEDIF(${nacimiento},IF(${inicio}="",${fecha},${inicio}),"Y"),""))`;

  /** Días de contrato contando el primero y el último. */
  const diasDeContrato = (inicio, fin) =>
    `IF(OR(${inicio}="",${fin}=""),"",IF(${fin}<${inicio},"",${fin}-${inicio}+1))`;

  /** Busca `valor` en la columna `donde` y devuelve la celda de la columna `devuelto` en esa misma fila. */
  const buscar = (valor, devuelto, donde) =>
    `IF(${valor}="","",IFERROR(INDEX(${devuelto},MATCH(${valor},${donde},0)),""))`;

  /** Primer problema de la fila, o «OK». */
  const aviso = ({ motivo, letra, estadoDoc: estado, inicio, fin, edad: edadRef }) =>
    `IF(${motivo}="","",IF(${letra}<>"${TEXTO.OK}","DNI/NIE vacío o a revisar",` +
    `IF(${estado}="${TEXTO.CADUCADO}","Documento caducado",` +
    `IF(AND(${inicio}<>"",${fin}<>"",${fin}<${inicio}),"Fin anterior al inicio",` +
    `IF(AND(${edadRef}<>"",${edadRef}<${EDAD_MINIMA}),"Menor de ${EDAD_MINIMA} años",` +
    `IF(${caducaPronto(estado)},"Documento a punto de caducar","${TEXTO.OK}"))))))`;

  raiz.App.formulas = {
    TEXTO,
    letraDni,
    estadoDocumento,
    caducaPronto,
    edad,
    diasDeContrato,
    buscar,
    aviso,
  };
})(typeof window !== 'undefined' ? window : globalThis);
