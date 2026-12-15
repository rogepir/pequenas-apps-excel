/**
 * App.validacion — comprueba un valor según el tipo de su campo y dice de qué color es su semáforo (M-01).
 * `evaluar` devuelve { estado, valor, mensaje }: `valor` es el texto ya normalizado (fecha dd/mm/aaaa,
 * IBAN en grupos…) y nunca se inventa nada: si no pasa su comprobación el estado es «a revisar».
 */
(function (raiz) {
  'use strict';

  const { ESTADO, JORNADA_MAXIMA, DIAS_VACACIONES_MAX, EDAD_MINIMA } = raiz.App.constantes;
  const { fechas, identificadores, direccion, campos } = raiz.App;
  const { limpiar, clave, numero: leerNumero } = raiz.Kit.texto;
  const { corta: fechaATexto } = raiz.Kit.fechas;

  const SEMAFORO = Object.freeze({ VERDE: 'verde', AMBAR: 'ambar', ROJO: 'rojo', NEUTRO: 'neutro' });
  const resultado = (estado, valor, mensaje = '') => ({ estado, valor, mensaje });

  function texto(valor, definicion) {
    const limpio = limpiar(valor, definicion.maximo);
    return resultado(limpio === '' ? ESTADO.VACIO : ESTADO.VALIDO, limpio);
  }

  /** Texto normalizado de una fecha leída (dd/mm/aaaa); si no se entendió, lo escrito, solo limpio. */
  const normalizada = (fecha, escrito) => (fecha ? fechaATexto(fecha) : limpiar(escrito));

  /** Lee una fecha: devuelve el resultado normalizado y, aparte, la fecha real (o null). */
  function leerFecha(valor) {
    const leida = fechas.leer(valor);
    // Una fecha que no existe en el calendario se trata como «a revisar», igual que una mal escrita.
    const estado = leida.estado === ESTADO.IMPOSIBLE ? ESTADO.REVISAR : leida.estado;
    return { ...resultado(estado, normalizada(leida.valor, valor), leida.mensaje), fecha: leida.valor };
  }

  function fecha(valor) {
    const { estado, valor: normalizado, mensaje } = leerFecha(valor);
    return resultado(estado, normalizado, mensaje);
  }

  /** El trabajador debe tener 16 años cumplidos en la fecha de inicio (o hoy, si aún no hay inicio). */
  function nacimiento(valor, _definicion, contexto) {
    const { fecha: nacido, ...leida } = leerFecha(valor);
    const referencia = contexto.inicio || contexto.hoy;
    if (nacido && referencia && fechas.edadEn(nacido, referencia) < EDAD_MINIMA) {
      const cuando = contexto.inicio ? 'en la fecha de inicio' : 'hoy';
      return resultado(ESTADO.REVISAR, leida.valor, `Tendría menos de ${EDAD_MINIMA} años ${cuando}.`);
    }
    return leida;
  }

  /** La fecha de fin no puede ser anterior a la de inicio (el mismo día vale). */
  function fin(valor, _definicion, contexto) {
    const { fecha: final, ...leida } = leerFecha(valor);
    if (final && contexto.inicio && final < contexto.inicio) {
      return resultado(ESTADO.REVISAR, leida.valor, 'El fin es anterior al inicio.');
    }
    return leida;
  }

  function caducidad(valor, _definicion, contexto) {
    const leida = fechas.caducidad(valor, contexto.hoy);
    return resultado(leida.estado, normalizada(leida.valor, valor), leida.mensaje);
  }

  function lista(valor, definicion) {
    const limpio = limpiar(valor);
    if (limpio === '') return resultado(ESTADO.VACIO, '');
    const elegido = campos.opciones(definicion.lista).find((opcion) => clave(opcion) === clave(limpio));
    if (elegido) return resultado(ESTADO.VALIDO, elegido);
    return resultado(ESTADO.REVISAR, limpio, 'Elige un valor de la lista.');
  }

  /** Número entre `minimo` y `maximo` (ambos incluidos); admite «37,5» y «37.5». */
  function numero(valor, minimo, maximo, unidad) {
    const limpio = limpiar(valor);
    if (limpio === '') return resultado(ESTADO.VACIO, '');
    const leido = leerNumero(limpio);
    if (Number.isNaN(leido)) return resultado(ESTADO.REVISAR, limpio, 'Escribe un número.');
    const normalizado = String(leido).replace('.', ',');
    if (leido < minimo || leido > maximo) {
      return resultado(ESTADO.REVISAR, normalizado, `Debe estar entre ${minimo} y ${maximo} ${unidad}.`);
    }
    return resultado(ESTADO.VALIDO, normalizado);
  }

  const VALIDADORES = {
    texto,
    documento: (valor) => identificadores.documento(valor),
    caducidad,
    nacimiento,
    fecha,
    fin,
    cp: (valor, _definicion, contexto) => direccion.codigoPostal(valor, contexto.provincia),
    telefono: (valor) => direccion.telefono(valor),
    correo: (valor) => direccion.correo(valor),
    nuss: (valor) => identificadores.nuss(valor),
    iban: (valor) => identificadores.iban(valor),
    lista,
    jornada: (valor) => numero(valor, 0, JORNADA_MAXIMA, 'horas por semana'),
    dias: (valor) => numero(valor, 0, DIAS_VACACIONES_MAX, 'días'),
  };

  /**
   * Comprueba el valor de un campo.
   * @param {{tipo: string}} definicion  un elemento de App.campos.CAMPOS
   * @param {string} valor  lo escrito por la persona
   * @param {{hoy?: Date, inicio?: Date|null, provincia?: string}} contexto  datos de otros campos
   */
  function evaluar(definicion, valor, contexto = {}) {
    return VALIDADORES[definicion.tipo](valor, definicion, contexto);
  }

  const COLOR_DE_ESTADO = {
    [ESTADO.VALIDO]: SEMAFORO.VERDE,
    [ESTADO.VIGENTE]: SEMAFORO.VERDE,
    [ESTADO.PERMANENTE]: SEMAFORO.VERDE,
    [ESTADO.REVISAR]: SEMAFORO.AMBAR,
    [ESTADO.IMPOSIBLE]: SEMAFORO.AMBAR,
    [ESTADO.PRONTO]: SEMAFORO.AMBAR,
    [ESTADO.CADUCADO]: SEMAFORO.ROJO,
  };

  /** Verde: pasa su comprobación. Ámbar: «a revisar». Rojo: obligatorio vacío o documento caducado. */
  function semaforo(estado, requerido) {
    if (estado === ESTADO.VACIO) return requerido ? SEMAFORO.ROJO : SEMAFORO.NEUTRO;
    return COLOR_DE_ESTADO[estado];
  }

  /** Frase corta para poner junto al campo. */
  function rotulo(evaluado, requerido) {
    const { estado, mensaje } = evaluado;
    if (estado === ESTADO.VACIO) return requerido ? 'Falta rellenar' : 'Opcional';
    if (estado === ESTADO.VALIDO) return 'Correcto';
    if (estado === ESTADO.VIGENTE) return 'Vigente';
    if (estado === ESTADO.REVISAR || estado === ESTADO.IMPOSIBLE) return `A revisar: ${mensaje}`;
    return mensaje || estado;
  }

  raiz.App.validacion = { SEMAFORO, evaluar, numero, semaforo, rotulo };
})(typeof window !== 'undefined' ? window : globalThis);
