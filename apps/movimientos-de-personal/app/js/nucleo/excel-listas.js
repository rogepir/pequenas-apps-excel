/**
 * App.excelListas — la hoja «Listas» que acompaña a cada Excel: los valores admitidos (centros, puestos…)
 * que usan las listas desplegables y las búsquedas de las fórmulas. Devuelve el rango de cada columna.
 */
(function (raiz) {
  'use strict';

  const { ESTILO, cabecera, nuevaHoja } = raiz.Kit.excelBrigada;
  const COLUMNA_INICIAL = 2;
  const FILA_CABECERA = 4;
  const ANCHO_MARGEN = 2;
  const ANCHO_MINIMO = 14;
  const HOLGURA = 4;
  const LETRAS_ALFABETO = 26;
  const CODIGO_A = 65;

  /** Letra de columna de Excel: 1 → A, 27 → AA. */
  function letra(columna) {
    let texto = '';
    for (let n = columna; n > 0; n = Math.floor((n - 1) / LETRAS_ALFABETO)) {
      texto = String.fromCharCode(CODIGO_A + ((n - 1) % LETRAS_ALFABETO)) + texto;
    }
    return texto;
  }

  /** Una lista de una sola columna: { claves: [clave], cabeceras: [titulo], filas: [[valor], …] }. */
  function bloqueSimple(clave, titulo, valores) {
    return { claves: [clave], cabeceras: [titulo], filas: valores.map((valor) => [valor]) };
  }

  const TITULOS = {
    motivos: 'Motivo',
    motivosAlta: 'Motivo del alta',
    categorias: 'Puesto / categoría',
    tiposContrato: 'Tipo de contrato',
    convenios: 'Convenio',
    estudios: 'Estudios',
    estadosCiviles: 'Estado civil',
    sexos: 'Sexo',
    provincias: 'Provincia',
    motivosBaja: 'Motivo de la baja',
    sino: 'Sí / No',
  };

  /**
   * Bloques de listas a partir de los nombres de lista de App.datos. Los centros llevan tres columnas
   * (claves «centros», «responsables» y «costes») y los conceptos de finiquito dos («conceptos», «tiposDeLinea»).
   */
  function bloquesDeDatos(nombres) {
    const { datos, campos } = raiz.App;
    return nombres.map((nombre) => {
      if (nombre === 'centros') {
        return {
          claves: ['centros', 'responsables', 'costes'],
          cabeceras: ['Centro', 'Responsable', 'Código de coste'],
          filas: datos.centros.map((centro) => [centro.nombre, centro.responsable, centro.coste]),
        };
      }
      if (nombre === 'conceptos') {
        return {
          claves: ['conceptos', 'tiposDeLinea'],
          cabeceras: ['Concepto', 'Tipo de línea'],
          filas: datos.conceptos.map((concepto) => [concepto.nombre, concepto.tipo]),
        };
      }
      return bloqueSimple(nombre, TITULOS[nombre], campos.opciones(nombre));
    });
  }

  function anchosDe(bloques) {
    const anchos = [ANCHO_MARGEN];
    bloques.forEach((bloque, posicion) => {
      bloque.cabeceras.forEach((titulo, i) => {
        const textos = [titulo, ...bloque.filas.map((fila) => String(fila[i]))];
        anchos.push(Math.max(ANCHO_MINIMO, ...textos.map((texto) => texto.length + HOLGURA)));
      });
      if (posicion < bloques.length - 1) anchos.push(ANCHO_MARGEN);
    });
    return anchos;
  }

  function escribirBloque(hoja, bloque, columna) {
    cabecera(hoja, FILA_CABECERA, columna, bloque.cabeceras);
    bloque.filas.forEach((valores, i) =>
      valores.forEach((valor, j) => {
        const celda = hoja.getCell(FILA_CABECERA + 1 + i, columna + j);
        celda.value = valor;
        ESTILO.entrada(celda);
      }),
    );
  }

  /**
   * Escribe la hoja «Listas» con los bloques uno al lado de otro (con una columna de separación).
   * Devuelve { [clave]: "Listas!$D$5:$D$12" } para usar en validaciones y fórmulas.
   */
  function hojaDeListas(libro, subtitulo, bloques) {
    const hoja = nuevaHoja(libro, 'Listas', {
      titulo: 'Listas',
      subtitulo,
      anchos: anchosDe(bloques),
      rol: 'maestros',
      filaCabecera: FILA_CABECERA,
    });
    const rangos = {};
    let columna = COLUMNA_INICIAL;
    for (const bloque of bloques) {
      escribirBloque(hoja, bloque, columna);
      bloque.claves.forEach((clave, j) => {
        const l = letra(columna + j);
        rangos[clave] = `Listas!$${l}$${FILA_CABECERA + 1}:$${l}$${FILA_CABECERA + bloque.filas.length}`;
      });
      columna += bloque.cabeceras.length + 1;
    }
    return rangos;
  }

  raiz.App.excelListas = { letra, bloquesDeDatos, hojaDeListas };
})(typeof window !== 'undefined' ? window : globalThis);
