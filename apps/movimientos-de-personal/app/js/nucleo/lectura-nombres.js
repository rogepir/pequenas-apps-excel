/**
 * App.lecturaNombres — los nombres y apellidos que se leen de un papel: las palabras en mayúsculas del texto,
 * cómo se escriben («DE LA CRUZ» → «De la Cruz»), las partículas (de, del, la, van…) que van pegadas al apellido
 * que sigue y el reparto de un nombre completo escrito de izquierda a derecha en nombre y apellidos. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { textoOcr } = raiz.App;

  const NOMBRE_EN_MAYUSCULAS = /^[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ'’-]+$/;
  const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'di']);
  // Además de esas, las que van pegadas al apellido que sigue cuando no se sabe dónde acaban nombre y apellidos.
  const PARTICULAS_DE_APELLIDO = new Set([
    ...PARTICULAS,
    'van',
    'von',
    'der',
    'den',
    'ten',
    'ter',
    'el',
    'al',
    'della',
    'das',
    'dos',
    'mc',
    'san',
    'sant',
    'santa',
  ]);
  const MIN_UNIDADES_PARA_REPARTIR = 2;
  const APELLIDOS_DE_UN_NOMBRE_LARGO = 2; // con tres o más «unidades», los dos últimos son apellidos

  /** Las palabras en mayúsculas de un texto (apellidos o nombre de un documento), sin la basura que lo rodee. */
  function palabrasDeNombre(texto) {
    return texto
      .split(/\s+/)
      .map((palabra) => textoOcr.sinSignosAlBorde(palabra))
      .filter((palabra) => NOMBRE_EN_MAYUSCULAS.test(palabra));
  }

  /** «DE LA CRUZ» → «De la Cruz»: cada palabra con inicial mayúscula, salvo «de», «la», «y»… en medio. */
  function nombrePropio(palabras) {
    return palabras
      .map((palabra, i) => {
        const minuscula = palabra.toLowerCase();
        return i > 0 && PARTICULAS.has(minuscula)
          ? minuscula
          : minuscula.charAt(0).toUpperCase() + minuscula.slice(1);
      })
      .join(' ');
  }

  const esParticula = (palabra) => PARTICULAS_DE_APELLIDO.has(palabra.toLowerCase());

  /** Las palabras de un nombre dividido en «unidades»: una partícula (de, del, la, van…) va con la palabra que sigue. */
  function unidadesDeNombre(palabras) {
    const unidades = [];
    let pendiente = [];
    for (const palabra of palabras) {
      pendiente.push(palabra);
      if (!esParticula(palabra)) {
        unidades.push(pendiente);
        pendiente = [];
      }
    }
    if (pendiente.length > 0) unidades.push(pendiente);
    return unidades;
  }

  /**
   * Reparte un nombre escrito de izquierda a derecha («ROSALINDA DE LA CAÑADILLA MORIQUENDE») en { nombre, apellidos }:
   * los dos últimos «unidades» son los apellidos (con sus partículas pegadas) y lo anterior, el nombre; con dos
   * solo hay un apellido. Con una sola palabra no hay nada que repartir: devuelve null.
   */
  function repartirNombre(palabras) {
    const unidades = unidadesDeNombre(palabras);
    if (unidades.length < MIN_UNIDADES_PARA_REPARTIR) return null;
    const apellidos = unidades.length === MIN_UNIDADES_PARA_REPARTIR ? 1 : APELLIDOS_DE_UN_NOMBRE_LARGO;
    return {
      nombre: unidades.slice(0, -apellidos).flat(),
      apellidos: unidades.slice(-apellidos).flat(),
    };
  }

  raiz.App.lecturaNombres = { palabrasDeNombre, nombrePropio, repartirNombre, esParticula };
})(typeof window !== 'undefined' ? window : globalThis);
