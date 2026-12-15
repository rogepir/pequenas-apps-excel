/**
 * App.pantalla.finiquito — la pantalla «Finiquito»: elegir un trabajador guardado (rellena sus datos), los
 * datos de la baja, hasta 4 líneas de importes con sus totales, y un Excel por persona.
 */
(function (raiz) {
  'use strict';

  const { porId, crear, formato } = raiz.Kit.pantalla;
  const { armado, especificacion, finiquito, campos, excelFiniquito } = raiz.App;
  const { formulario, guardados, ayudas } = raiz.App.pantalla;
  const { crearOpcion } = ayudas;
  const { LINEAS_FINIQUITO } = raiz.App.constantes;
  const { SEMAFORO } = raiz.App.validacion;

  let form;
  const filas = [];

  function crearEntrada(etiqueta, alineada) {
    const entrada = crear('input', alineada ? 'num' : '');
    entrada.type = 'text';
    entrada.inputMode = 'decimal';
    entrada.autocomplete = 'off';
    entrada.setAttribute('aria-label', etiqueta);
    entrada.addEventListener('input', pintarLineas);
    return entrada;
  }

  function crearSelectorDeConcepto(numero) {
    const selector = crear('select');
    selector.setAttribute('aria-label', `Concepto de la línea ${numero}`);
    selector.append(crearOpcion('', 'Elige…'));
    for (const concepto of campos.opciones('conceptos')) selector.append(crearOpcion(concepto, concepto));
    selector.addEventListener('change', pintarLineas);
    return selector;
  }

  function celda(control) {
    const td = crear('td');
    td.append(control);
    return td;
  }

  function crearFila(numero) {
    const fila = {
      concepto: crearSelectorDeConcepto(numero),
      tipo: crear('td', 'tenue'),
      cantidad: crearEntrada(`Cantidad de la línea ${numero}`, true),
      importe: crearEntrada(`Importe de la línea ${numero} en euros`, true),
      estado: crear('td', 'estado-linea'),
    };
    fila.tr = crear('tr');
    fila.tr.append(celda(fila.concepto), fila.tipo, celda(fila.cantidad), celda(fila.importe), fila.estado);
    return fila;
  }

  const leerLineas = () =>
    filas.map((fila) => ({
      concepto: fila.concepto.value,
      cantidad: fila.cantidad.value,
      importe: fila.importe.value,
    }));

  const TEXTO_DE_LINEA = {
    [SEMAFORO.NEUTRO]: '',
    [SEMAFORO.VERDE]: 'Correcta',
    [SEMAFORO.AMBAR]: 'A revisar',
  };

  function semaforoDeLinea(evaluada) {
    if (!evaluada.usada) return SEMAFORO.NEUTRO;
    return evaluada.completa ? SEMAFORO.VERDE : SEMAFORO.AMBAR;
  }

  function pintarLinea(fila, linea) {
    const evaluada = finiquito.evaluarLinea(linea);
    fila.tipo.textContent = finiquito.tipoDeConcepto(evaluada.concepto.valor);
    const semaforo = semaforoDeLinea(evaluada);
    fila.estado.dataset.semaforo = semaforo;
    fila.estado.textContent = TEXTO_DE_LINEA[semaforo];
  }

  /** Repinta cada línea y los tres totales (solo suman las líneas completas). */
  function pintarLineas() {
    const lineas = leerLineas();
    filas.forEach((fila, i) => pintarLinea(fila, lineas[i]));
    const totales = finiquito.totales(lineas);
    porId('fin-devengos').textContent = formato.euros.format(totales.devengos);
    porId('fin-descuentos').textContent = formato.euros.format(totales.descuentos);
    porId('fin-liquido').textContent = formato.euros.format(totales.liquido);
  }

  function ponerLineas(lineas) {
    filas.forEach((fila, i) => {
      fila.concepto.value = lineas[i]?.concepto ?? '';
      fila.cantidad.value = lineas[i]?.cantidad ?? '';
      fila.importe.value = lineas[i]?.importe ?? '';
    });
    pintarLineas();
  }

  async function descargarExcel() {
    form.revisarTodo();
    const hoy = ayudas.hoy();
    const { datos, avisos } = armado.datosFiniquito(form.valores(), leerLineas(), hoy);
    const nombre = armado.nombreArchivo('Finiquito', datos.apellidos ?? '', datos.fin ?? hoy);
    await ayudas.entregarLibro({
      libro: excelFiniquito.construir(datos, hoy),
      nombre,
      contenedor: porId('fin-revision'),
      grupos: [{ encabezado: 'A revisar', textos: ayudas.frases(avisos) }],
    });
  }

  function vaciar() {
    form.vaciar();
    ponerLineas([]);
    ayudas.callar(porId('fin-revision'));
  }

  /** Al cerrar el guardado se vacían los datos del trabajador; las líneas de importes, escritas a mano, se quedan. */
  function olvidarDatos() {
    if (!form.olvidarSiDeGuardado()) return;
    ayudas.callar(porId('fin-revision'));
  }

  /** Empieza el finiquito de un trabajador guardado: se rellenan sus datos y se dejan los importes como estaban. */
  function ponerTrabajador(valores) {
    form.poner(valores, true);
    ayudas.callar(porId('fin-revision'));
  }

  function iniciar() {
    form = formulario.crear({ prefijo: 'fin', destino: porId('fin-campos'), hoy: ayudas.hoy });
    form.mostrar(especificacion.finiquito());
    for (let numero = 1; numero <= LINEAS_FINIQUITO; numero++) filas.push(crearFila(numero));
    porId('fin-lineas').append(...filas.map((fila) => fila.tr));
    pintarLineas();
    guardados.vincularSelector(porId('fin-guardados'), (valores) => form.poner(valores, true), olvidarDatos);
    porId('fin-descargar').addEventListener('click', descargarExcel);
    porId('fin-vaciar').addEventListener('click', vaciar);
  }

  raiz.App.pantalla.finiquito = { iniciar, ponerTrabajador };
})(typeof window !== 'undefined' ? window : globalThis);
