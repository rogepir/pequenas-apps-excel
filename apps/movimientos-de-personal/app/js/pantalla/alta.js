/**
 * App.pantalla.alta — la pantalla «Alta»: un formulario con todos los datos del trabajador y del contrato
 * (que se puede rellenar a mano, con un trabajador guardado o leyendo fotos de documentos), un Excel de alta
 * por persona y, si el guardado está abierto, guardar al trabajador.
 */
(function (raiz) {
  'use strict';

  const { porId } = raiz.Kit.pantalla;
  const { armado, especificacion, direccion, excelFicha } = raiz.App;
  const { formulario, guardados, ayudas, lectura } = raiz.App.pantalla;

  let form;

  /** Al elegir el motivo cambia qué es obligatorio (la fecha de fin); un código postal válido propone la provincia. */
  function alCambiar(clave) {
    if (clave === 'motivo') form.mostrar(especificacion.alta(form.valores().motivo));
    if (clave === 'cp') {
      const valores = form.valores();
      const provincia = direccion.provinciaDeCp(valores.cp);
      if (provincia && valores.provincia === '') form.poner({ provincia });
    }
  }

  async function descargarExcel() {
    form.revisarTodo();
    const hoy = ayudas.hoy();
    const { datos, avisos } = armado.alta(form.valores(), hoy);
    const nombre = armado.nombreArchivo('Alta', datos.apellidos ?? '', datos.inicio ?? hoy);
    await ayudas.entregarLibro({
      libro: excelFicha.construirAlta(datos, hoy),
      nombre,
      contenedor: porId('alta-revision'),
      grupos: [{ encabezado: 'A revisar', textos: ayudas.frases(avisos) }],
    });
  }

  async function guardarTrabajador() {
    const mensaje = porId('alta-mensaje');
    const motivo = guardados.motivoSinGuardar();
    if (motivo) {
      ayudas.decir(mensaje, motivo, true);
      return;
    }
    const resultado = await guardados.guardar(form.valores());
    ayudas.decir(mensaje, resultado.ok ? 'Trabajador guardado.' : resultado.mensaje, !resultado.ok);
  }

  function vaciar() {
    form.vaciar();
    form.mostrar(especificacion.alta(''));
    ayudas.callar(porId('alta-revision'));
    ayudas.callar(porId('alta-mensaje'));
  }

  /** «Vaciar el formulario»: además de los campos, se quitan las fotos y lo que se dijo de ellas. */
  function vaciarTodo() {
    vaciar();
    lectura.limpiar();
  }

  /**
   * Empieza un reingreso: el formulario parte de cero y se rellena con los datos guardados de un trabajador.
   * El IBAN y el domicilio no se guardan nunca, así que hay que escribirlos o leerlos de los documentos.
   */
  function reingresar(valores) {
    vaciarTodo();
    form.poner(valores, true);
    ayudas.decir(
      porId('alta-mensaje'),
      `Reingreso: se han rellenado los datos guardados de ${valores.nombre} ${valores.apellidos}. El IBAN y el domicilio no se guardan: escríbelos o añade fotos de los documentos.`,
    );
  }

  function iniciar() {
    form = formulario.crear({
      prefijo: 'alta',
      destino: porId('alta-campos'),
      agrupar: true,
      hoy: ayudas.hoy,
      alCambiar,
    });
    form.mostrar(especificacion.alta(''));
    guardados.vincularSelector(
      porId('alta-guardados'),
      (valores) => form.poner(valores, true),
      () => form.deGuardado && vaciarTodo(),
    );
    porId('alta-descargar').addEventListener('click', descargarExcel);
    porId('alta-guardar').addEventListener('click', guardarTrabajador);
    porId('alta-vaciar').addEventListener('click', vaciarTodo);
    lectura.iniciar({ formulario: form, vaciarFormulario: vaciar });
  }

  raiz.App.pantalla.alta = { iniciar, reingresar };
})(typeof window !== 'undefined' ? window : globalThis);
