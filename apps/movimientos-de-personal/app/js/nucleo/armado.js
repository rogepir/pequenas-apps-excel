/**
 * App.armado — pasa lo escrito en un formulario a los datos que se escriben en el Excel.
 * Reglas (M-01, M-10): un dato solo se escribe si se ha podido leer; si no, la celda queda VACÍA (null)
 * y se avisa. Fechas como fecha, código postal e importes como número, nunca texto vacío.
 */
(function (raiz) {
  'use strict';

  const { fechas, validacion, especificacion, observaciones, finiquito, direccion } = raiz.App;
  const { SEMAFORO } = validacion;
  const { clave: claveDeTexto, fechaIso, numero } = raiz.Kit.texto;
  const MAX_LETRAS_NOMBRE = 40;

  const comoFecha = (texto) => fechas.leer(texto).valor;
  const comoNumero = (texto) => {
    const leido = numero(texto);
    return Number.isNaN(leido) ? null : leido;
  };

  /** Cómo se convierte el texto normalizado de cada tipo de campo en lo que se escribe en la celda. */
  const TIPADORES = {
    caducidad: comoFecha,
    nacimiento: comoFecha,
    fecha: comoFecha,
    fin: comoFecha,
    cp: (texto) => (direccion.esCodigoPostal(texto) ? Number(texto) : null),
    jornada: comoNumero,
    dias: comoNumero,
  };

  function tipar(definicion, texto) {
    if (texto === '') return null;
    const tipador = TIPADORES[definicion.tipo];
    return tipador ? tipador(texto) : texto;
  }

  /** Datos de otros campos que algunas comprobaciones necesitan (inicio, provincia) y la fecha de hoy. */
  function contexto(valores, hoy) {
    return { hoy, inicio: comoFecha(valores.inicio ?? ''), provincia: valores.provincia ?? '' };
  }

  /** Comprueba cada campo de la especificación con los valores escritos. */
  function evaluar(especificada, valores, hoy) {
    const entorno = contexto(valores, hoy);
    return especificada.map((elemento) => {
      const definicion = especificacion.definicion(elemento);
      const evaluado = validacion.evaluar(definicion, valores[elemento.clave] ?? '', entorno);
      const semaforo = validacion.semaforo(evaluado.estado, elemento.requerido);
      return { ...elemento, definicion, evaluado, semaforo };
    });
  }

  const necesitaRevision = (campo) => campo.semaforo === SEMAFORO.AMBAR || campo.semaforo === SEMAFORO.ROJO;

  /** Lo que hay que revisar: { clave, etiqueta, mensaje, semaforo } de cada campo ámbar o rojo. */
  function avisosDe(evaluados) {
    return evaluados.filter(necesitaRevision).map((campo) => ({
      clave: campo.clave,
      etiqueta: campo.definicion.etiqueta,
      mensaje: validacion.rotulo(campo.evaluado, campo.requerido),
      semaforo: campo.semaforo,
    }));
  }

  /** Datos tipados de los campos evaluados, y los textos normalizados (para guardar y para observaciones). */
  function datosDe(evaluados) {
    const tipados = {};
    const textos = {};
    for (const campo of evaluados) {
      textos[campo.clave] = campo.evaluado.valor;
      tipados[campo.clave] = tipar(campo.definicion, campo.evaluado.valor);
    }
    return { tipados, textos };
  }

  function armar(especificada, valores, hoy) {
    const evaluados = evaluar(especificada, valores, hoy);
    return { ...datosDe(evaluados), avisos: avisosDe(evaluados) };
  }

  /** Una persona de la ronda: una fila con una columna por dato y las observaciones ya compuestas. */
  function filaDeRonda(valores, hoy) {
    const { tipados, textos, avisos } = armar(especificacion.movimiento(valores.motivo), valores, hoy);
    const esFiniquito = valores.motivo === especificacion.MOTIVO_FINIQUITO;
    const base = esFiniquito ? observaciones.deFiniquito(textos) : (textos.observaciones ?? '');
    const conCertificado = observaciones.conCertificado(textos.certificado ?? '', base);
    return { fila: { ...tipados, observaciones: conCertificado || null }, avisos };
  }

  /** Datos de la ficha de alta (el certificado se funde con las observaciones, igual que en la ronda). */
  function alta(valores, hoy) {
    const { tipados, textos, avisos } = armar(especificacion.alta(valores.motivo), valores, hoy);
    const conCertificado = observaciones.conCertificado(textos.certificado ?? '', textos.observaciones ?? '');
    return { datos: { ...tipados, observaciones: conCertificado || null }, avisos };
  }

  /** Datos de la ficha de finiquito: los campos, las líneas completas y los totales. */
  function datosFiniquito(valores, lineas, hoy) {
    const { tipados, avisos } = armar(especificacion.finiquito(), valores, hoy);
    const avisosLineas = finiquito.avisos(lineas).map((mensaje) => ({
      clave: 'lineas',
      etiqueta: 'Importes',
      mensaje,
      semaforo: SEMAFORO.AMBAR,
    }));
    return {
      datos: { ...tipados, lineas: finiquito.lineasCompletas(lineas), totales: finiquito.totales(lineas) },
      avisos: [...avisos, ...avisosLineas],
    };
  }

  /** «Alta_GARCIA_LOPEZ_2026-03-23.xlsx»: sin acentos ni espacios, para que valga en cualquier sistema. */
  function nombreArchivo(prefijo, apellidos, fecha) {
    const base = claveDeTexto(apellidos)
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, MAX_LETRAS_NOMBRE);
    return `${prefijo}_${base || 'SIN_APELLIDOS'}_${fechaIso(fecha)}.xlsx`;
  }

  raiz.App.armado = { nombreArchivo, evaluar, filaDeRonda, alta, datosFiniquito };
})(typeof window !== 'undefined' ? window : globalThis);
