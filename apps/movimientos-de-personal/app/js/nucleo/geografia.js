/**
 * App.geografia — que el código postal, la población y la provincia de un domicilio cuadren entre sí (L-17).
 * Usa la tabla local de GeoNames (App.geografiaTabla). Reglas:
 *  - Un nombre de municipio válido se escribe como en la tabla; con una errata (parecido ≥ 0,86) se corrige y
 *    queda en ámbar. Un nombre que no está en la tabla se deja como se leyó: la tabla no tiene todos los
 *    lugares, y callar es mejor que corregir sin pruebas.
 *  - Código postal y provincia que no encajan: el código se descarta (M-06). Código y población que no
 *    encajan, o población y provincia: se dejan y quedan en ámbar con la razón.
 *  - Lo que falta se deduce solo si hay una única posibilidad (un municipio con un solo código postal, un código
 *    que es de un solo municipio…) y siempre en ámbar.
 * Sin la tabla cargada no se comprueba nada y todo se devuelve como se leyó. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { direccion, geografiaTabla } = raiz.App;
  const { forma } = raiz.App.parecido;
  const { ESTADO } = raiz.App.constantes;
  const { legible, existeCp, provinciasDeCp, municipiosDeCp, buscarMunicipio } = geografiaTabla;

  const MAX_CODIGOS_EN_UNA_NOTA = 3;
  // Lo que no es un nombre de población ni de provincia sino un trozo de otro campo del documento.
  const PALABRAS_DE_ETIQUETA = [
    'fecha',
    'nombres',
    'given',
    'surname',
    'registro',
    'inscrit',
    'sexo',
    'nacionalidad',
    'nationality',
    'pasaporte',
    'passport',
    'apellidos',
    'dateof',
    'lugarde',
    'extranjero',
    'provincia',
    'domicilio',
    'codigopostal',
  ];

  // --- Revisar un domicilio -------------------------------------------------------------------------

  const nombreDe = (codigo) => direccion.nombreDeCodigo(codigo);

  const MENSAJE = {
    municipioCorregido: (leido) =>
      `Municipio corregido con la tabla de códigos postales (se leyó «${leido}»).`,
    codigoNoEsDelMunicipio: (cp, { nombre, cps }) => {
      const lista = cps.slice(0, MAX_CODIGOS_EN_UNA_NOTA).join(', ');
      const resto = cps.length > MAX_CODIGOS_EN_UNA_NOTA ? '…' : '';
      return `El código postal ${cp} no es de ${nombre} en la tabla de códigos postales (${lista}${resto}): revisa los dos.`;
    },
    provinciaDelMunicipio: (poblacion, deLaProvincia, leida) =>
      `${poblacion} es de ${deLaProvincia}, no de ${leida}: revisa los dos.`,
    codigoDeducido: (poblacion) =>
      `Código postal deducido: es el único de ${poblacion} en la tabla de códigos postales.`,
    poblacionDeducida: (cp) => `Población deducida: es la única con el código postal ${cp} en la tabla.`,
    provinciaDeducida: (de) => `Provincia deducida ${de}: revísala.`,
  };

  /** La parte de la tabla que ya ha dado por buena una comprobación, para decirlo en el origen del dato. */
  const COMPROBADO = {
    cp: 'código postal comprobado con la tabla de códigos postales',
    poblacion: 'población comprobada con la tabla de códigos postales',
    provincia: 'provincia comprobada con el código postal',
  };

  const esEtiqueta = (texto) =>
    PALABRAS_DE_ETIQUETA.some((palabra) => forma(texto).replace(/ /g, '').includes(palabra));
  const pareceBasura = (texto) => /[\d:/]/.test(texto) || esEtiqueta(texto);

  /** Apunta por qué dudar de un dato; si ya había una razón, se suma. */
  const anotar = (informe, dato, nota) => {
    informe.notas[dato] = [informe.notas[dato], nota].filter(Boolean).join(' ');
  };

  function nuevoInforme() {
    return { valores: {}, notas: {}, descartados: {}, comprobado: {}, municipio: null };
  }

  function revisarProvincia(informe, leido) {
    if (!leido) return;
    const oficial = direccion.nombreDeProvincia(leido);
    if (oficial) informe.valores.provincia = oficial;
    else informe.descartados.provincia = leido;
  }

  /** Un código postal solo vale si tiene 5 cifras de provincia 01–52 y es de la provincia leída. */
  function revisarCodigo(informe, leido) {
    if (!leido) return;
    const formaValida = direccion.codigoPostal(leido).estado === ESTADO.VALIDO;
    const provincia = direccion.codigoDeProvincia(informe.valores.provincia ?? '');
    if (formaValida && (!provincia || provinciasDeCp(leido).includes(provincia))) informe.valores.cp = leido;
    else informe.descartados.cp = leido;
  }

  /** Si el municipio encontrado no es del código postal ni de la provincia leídos, avisa en los dos datos. */
  function comprobarMunicipio(informe, encontrado) {
    const { cp = '', provincia = '' } = informe.valores;
    const { municipio, nombre } = encontrado;
    const codigoProvincia = direccion.codigoDeProvincia(provincia);
    if (cp && existeCp(cp) && !municipio.cps.includes(cp)) {
      const nota = MENSAJE.codigoNoEsDelMunicipio(cp, municipio);
      anotar(informe, 'cp', nota);
      anotar(informe, 'poblacion', nota);
    } else if (cp && existeCp(cp)) {
      informe.comprobado.cp = COMPROBADO.cp;
    }
    if (codigoProvincia && codigoProvincia !== municipio.provincia) {
      const nota = MENSAJE.provinciaDelMunicipio(nombre, nombreDe(municipio.provincia), provincia);
      anotar(informe, 'provincia', nota);
      anotar(informe, 'poblacion', nota);
    }
  }

  function revisarPoblacion(informe, leido) {
    if (!leido) return;
    const { cp, provincia } = informe.valores;
    const encontrado = buscarMunicipio(leido, {
      cp,
      provincia: direccion.codigoDeProvincia(provincia ?? ''),
    });
    if (encontrado) {
      informe.valores.poblacion = encontrado.nombre;
      informe.municipio = encontrado.municipio;
      informe.comprobado.poblacion = COMPROBADO.poblacion;
      if (!encontrado.exacto) anotar(informe, 'poblacion', MENSAJE.municipioCorregido(leido));
      comprobarMunicipio(informe, encontrado);
    } else if (pareceBasura(leido)) {
      informe.descartados.poblacion = leido;
    } else {
      informe.valores.poblacion = leido;
    }
  }

  /** Lo que falta y solo tiene una posibilidad: la población de un código, el código de un municipio, la provincia. */
  function deducir(informe) {
    const { valores } = informe;
    const delCodigo = valores.cp ? municipiosDeCp(valores.cp) : [];
    if (!valores.poblacion && delCodigo.length === 1) {
      valores.poblacion = legible(delCodigo[0].nombre.split('/')[0].trim());
      informe.municipio = delCodigo[0];
      anotar(informe, 'poblacion', MENSAJE.poblacionDeducida(valores.cp));
    }
    if (!valores.cp && informe.municipio?.cps.length === 1) {
      [valores.cp] = informe.municipio.cps;
      anotar(informe, 'cp', MENSAJE.codigoDeducido(valores.poblacion));
    }
    const provincias = informe.municipio ? [informe.municipio.provincia] : provinciasDeCp(valores.cp);
    if (!valores.provincia && provincias.length === 1) {
      valores.provincia = nombreDe(provincias[0]);
      anotar(
        informe,
        'provincia',
        MENSAJE.provinciaDeducida(informe.municipio ? 'del municipio' : 'del código postal'),
      );
    }
  }

  /**
   * Revisa y completa un domicilio leído: `{ cp, poblacion, provincia }` (lo que falte, vacío).
   * Devuelve `{ valores, notas, descartados, comprobado, cps }`: los valores buenos (con la provincia y el
   * municipio escritos como la tabla), por qué dudar de cada uno, lo que se leyó y se descartó, qué se ha
   * comprobado y los códigos postales posibles para el callejero (el leído o, si no, los del municipio).
   */
  function revisar({ cp = '', poblacion = '', provincia = '' }) {
    const informe = nuevoInforme();
    revisarProvincia(informe, provincia);
    revisarCodigo(informe, cp);
    revisarPoblacion(informe, poblacion);
    deducir(informe);
    if (informe.valores.provincia && informe.valores.cp && !informe.notas.provincia) {
      informe.comprobado.provincia = COMPROBADO.provincia;
    }
    const cps = informe.valores.cp ? [informe.valores.cp] : (informe.municipio?.cps ?? []);
    return { ...informe, cps };
  }

  raiz.App.geografia = {
    buscarMunicipio,
    cpsDelMunicipio: geografiaTabla.cpsDelMunicipio,
    existeCp,
    provinciasDeCp,
    revisar,
  };
})(typeof window !== 'undefined' ? window : globalThis);
