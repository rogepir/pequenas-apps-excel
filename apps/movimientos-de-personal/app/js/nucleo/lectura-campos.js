/**
 * App.lecturaCampos — convierte un trozo de texto de OCR en un dato del formulario, o en '' si no pasa su
 * comprobación (O-01): fecha real, DNI/NIE con su letra, sexo, nombres en mayúsculas. Corrige las confusiones
 * típicas (O↔0, I↔1, S↔5…) solo donde toca una cifra o una letra y reutiliza las comprobaciones de la app
 * (App.identificadores, App.fechas). Además lleva lo común de leer una página: las etiquetas de cada campo, el
 * valor que sigue a una etiqueta, apuntar lo leído en el resultado de la página y la lectura de un documento de
 * identidad con campos etiquetados. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const { identificadores, fechas, textoOcr, lecturaNombres } = raiz.App;
  const { corta: fechaATexto } = raiz.Kit.fechas;
  const { clave } = raiz.Kit.texto;

  const LARGO_DOCUMENTO = 9;
  const FECHA_CON_SEPARADORES = /(\d{1,2})\D{1,3}(\d{1,2})\D{1,3}(\d{4})/;
  const FECHA_COMPACTA = /(\d{2})(\d{2})(\d{4})/;
  // Letras que se ven cuando el OCR lee una cifra en el sitio de la letra del DNI/NIE.
  const CIFRA_A_LETRAS_DNI = { 0: 'DQ', 1: 'L', 2: 'Z', 4: 'A', 5: 'S', 6: 'G', 7: 'TZ', 8: 'B' };
  const SOBRAN_EN_LA_PUNTA = 2; // un número pegado a una cifra o letra suelta: se prueba sin ella
  const ETIQUETAS = {
    apellidos: ['apellidos', 'apellido'],
    nombre: ['nombre'],
    nombreCompleto: ['nombre y apellidos', 'nombre completo'],
    sexo: ['sexo'],
    nacionalidad: ['nacionalidad'],
    nacimiento: ['fecha de nacimiento', 'nacimiento'],
    caducidad: ['valido hasta', 'valida hasta', 'fecha de caducidad', 'caducidad'],
    numero: ['numero'],
    personal: ['numero personal'],
    domicilio: ['domicilio'],
    poblacion: ['poblacion', 'localidad'],
    provincia: ['provincia'],
    cp: ['codigo postal'],
    documento: ['documento', 'dni', 'nie', 'nif'],
    titular: ['titular'],
    bic: ['bic', 'swift'],
  };
  const MIN_VALOR = 2; // lo que sigue a una etiqueta y es más corto es una mota del OCR (salvo el sexo: «M», «F»)

  /** Una fecha escrita como «14 03 1991», «14/03/1991» o «14031991» → «14/03/1991», o '' si no existe. */
  function fecha(texto) {
    const cifras = textoOcr.comoCifras(texto);
    const partes = FECHA_CON_SEPARADORES.exec(cifras) ?? FECHA_COMPACTA.exec(cifras.replace(/\s/g, ''));
    if (!partes) return '';
    const leida = fechas.leer(`${partes[1]}/${partes[2]}/${partes[3]}`);
    return leida.estado === ESTADO.VALIDO ? fechaATexto(leida.valor) : '';
  }

  /** Posibles lecturas de 9 caracteres como DNI/NIE: cifras donde van cifras y la letra final, si hace falta, corregida. */
  function variantesDeDocumento(candidato) {
    const [primero, medio, ultimo] = [
      candidato[0],
      candidato.slice(1, LARGO_DOCUMENTO - 1),
      candidato.slice(-1),
    ];
    const inicial = identificadores.INICIALES_NIE.includes(primero) ? primero : textoOcr.comoCifras(primero);
    const letras = [ultimo, ...(CIFRA_A_LETRAS_DNI[ultimo] ?? '')];
    return letras.map((letra) => inicial + textoOcr.comoCifras(medio) + letra);
  }

  /** Un trozo más largo que un documento (hasta dos caracteres de más): sin los de delante o sin los de detrás. */
  function sinLaPunta(junto) {
    if (junto.length <= LARGO_DOCUMENTO) return [];
    return [junto.slice(junto.length - LARGO_DOCUMENTO), junto.slice(0, LARGO_DOCUMENTO)];
  }

  /** Candidatos de 9 caracteres formados con trozos seguidos del texto («0000 2951F» → «00002951F»). */
  function candidatosDeDocumento(texto) {
    // Una línea de la banda MRZ forma otros números por azar: su DNI se lee con la banda, no como texto.
    const trozos = texto
      .split(/\r?\n/)
      .filter((linea) => !/<{3,}/.test(linea))
      .join(' ')
      .split(/\s+/)
      .map((trozo) => identificadores.normalizar(textoOcr.sinSignosAlBorde(trozo)))
      .filter(Boolean);
    const candidatos = [];
    trozos.forEach((_, desde) => {
      let junto = '';
      for (const trozo of trozos.slice(desde)) {
        junto += trozo;
        if (junto.length >= LARGO_DOCUMENTO) break;
      }
      if (junto.length === LARGO_DOCUMENTO) candidatos.push(junto);
      else if (junto.length <= LARGO_DOCUMENTO + SOBRAN_EN_LA_PUNTA) candidatos.push(...sinLaPunta(junto));
    });
    return candidatos;
  }

  /** El primer DNI/NIE del texto que pasa la comprobación de su letra (normalizado), o ''. */
  function documento(texto) {
    for (const candidato of candidatosDeDocumento(texto)) {
      for (const variante of variantesDeDocumento(candidato)) {
        const comprobado = identificadores.documento(variante);
        if (comprobado.estado === ESTADO.VALIDO) return comprobado.valor;
      }
    }
    return '';
  }

  /** «F»/«M» a partir de «F», «M», «Mujer», «Hombre»…; '' si no se entiende. */
  function sexo(texto) {
    const palabra = clave(texto).split(' ')[0].toUpperCase();
    if (palabra === 'F' || palabra === 'MUJER') return 'F';
    return ['M', 'H', 'HOMBRE', 'V'].includes(palabra) ? 'M' : '';
  }

  // --- Lo común de leer una página ----------------------------------------------------------------

  /** El valor que sigue a una de las etiquetas de `dato` (en su línea o en la siguiente), o ''. */
  const valorDe = (lineas, dato) =>
    textoOcr.valorDe(lineas, ETIQUETAS[dato], dato === 'sexo' ? 1 : MIN_VALOR);

  const hay = (valor) => (Array.isArray(valor) ? valor.length > 0 : Boolean(valor));

  /** Apunta en la página `valor` (lo leído y comprobado) y `leido` (el texto de donde sale, para la caja de la foto). */
  function poner(resultado, dato, leido, valor) {
    if (!hay(valor)) return;
    resultado.visual[dato] = valor;
    resultado.crudos[dato] = Array.isArray(valor) ? valor.join(' ') : leido;
  }

  /** Como `poner`, pero si se leyó algo y no pasa su comprobación lo guarda en `descartados`, para avisar. */
  function anotar(resultado, dato, leido, comprobado) {
    if (hay(comprobado)) poner(resultado, dato, leido, comprobado);
    else if (leido) resultado.descartados[dato] = leido;
  }

  /**
   * Los datos de un documento con los campos etiquetados (anverso, pasaporte, certificado de la UE): apellidos,
   * nombre, sexo, nacionalidad, nacimiento, caducidad y el número, que se busca tras `etiquetaDeNumero`.
   */
  function leerIdentidad(resultado, lineas, etiquetaDeNumero) {
    for (const dato of ['apellidos', 'nombre']) {
      const leido = valorDe(lineas, dato);
      poner(resultado, dato, leido, lecturaNombres.palabrasDeNombre(leido));
    }
    const sexoLeido = valorDe(lineas, 'sexo');
    poner(resultado, 'sexo', sexoLeido, sexo(sexoLeido));
    const nacionalidad = valorDe(lineas, 'nacionalidad');
    poner(resultado, 'nacionalidad', nacionalidad, nacionalidad);
    for (const dato of ['nacimiento', 'caducidad']) {
      const leido = valorDe(lineas, dato);
      anotar(resultado, dato, leido, fecha(leido));
    }
    const numero =
      etiquetaDeNumero === 'documento' ? documentoCitado(lineas) : numeroDeLinea(lineas, etiquetaDeNumero);
    anotar(resultado, 'dni', numero.leido, numero.valor);
    if (etiquetaDeNumero === 'numero') dniSinEtiqueta(resultado, lineas);
  }

  /** Respaldo: si el número no estaba tras su etiqueta, el primer DNI/NIE con su letra bien que haya en cualquier línea. */
  function dniSinEtiqueta(resultado, lineas) {
    if (resultado.visual.dni) return;
    const suelto = raiz.App.buscadores.dniEnTexto(lineas);
    if (!suelto) return;
    poner(resultado, 'dni', suelto, suelto);
    delete resultado.descartados.dni;
  }

  /**
   * El DNI/NIE que trae el papel tras «documento», «NIE», «NIF»… Todas las páginas llevan la advertencia
   * «(Documento inventado…)», que también empieza por «documento»: se prueba cada línea con etiqueta hasta dar
   * con una que traiga un número válido. Si ninguna lo trae se devuelve el primer texto con cifras, para avisar.
   */
  function documentoCitado(lineas) {
    let dudoso = '';
    for (const [indice, linea] of lineas.entries()) {
      const etiqueta = textoOcr.buscar([linea], ETIQUETAS.documento);
      if (!etiqueta) continue;
      const leido = etiqueta.resto || lineas[indice + 1]?.texto || '';
      const valor = documento(leido);
      if (valor) return { leido, valor };
      if (!dudoso && /\d/.test(leido)) dudoso = leido;
    }
    return { leido: dudoso, valor: '' };
  }

  function numeroDeLinea(lineas, etiqueta) {
    const leido = valorDe(lineas, etiqueta);
    return { leido, valor: documento(leido) };
  }

  raiz.App.lecturaCampos = {
    ETIQUETAS,
    fecha,
    documento,
    sexo,
    valorDe,
    poner,
    anotar,
    leerIdentidad,
    documentoCitado,
  };
})(typeof window !== 'undefined' ? window : globalThis);
