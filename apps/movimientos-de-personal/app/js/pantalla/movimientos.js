/**
 * App.pantalla.movimientos — la pantalla «Movimientos»: una ronda de hasta 10 personas. Cada persona tiene
 * un motivo y, según el motivo, solo los campos que necesita (M-08). Al final, un Excel nuevo con la ronda.
 */
(function (raiz) {
  'use strict';

  const { porId, crear } = raiz.Kit.pantalla;
  const { armado, especificacion, validacion, excelRonda } = raiz.App;
  const { corta: fechaATexto } = raiz.Kit.fechas;
  const { MAX_PERSONAS, ESTADO } = raiz.App.constantes;
  const { formulario, guardados, ayudas } = raiz.App.pantalla;

  const personas = [];
  let siguienteId = 1;

  const fechaDeLaRonda = () => ayudas.leerFechaOHoy(porId('mov-fecha').value);

  function nombreDe(persona) {
    const valores = persona.form.valores();
    return [valores.apellidos, valores.nombre].filter(Boolean).join(', ');
  }

  function numerar() {
    personas.forEach((persona, i) => {
      const nombre = nombreDe(persona);
      persona.titulo.textContent = nombre ? `Persona ${i + 1} · ${nombre}` : `Persona ${i + 1}`;
      persona.quitar.setAttribute('aria-label', `Quitar a la persona ${i + 1}`);
    });
    porId('mov-contador').textContent = `${personas.length} de ${MAX_PERSONAS} personas`;
    porId('mov-anadir').disabled = personas.length >= MAX_PERSONAS;
    porId('mov-descargar').disabled = personas.length === 0;
    porId('mov-vacio').classList.toggle('oculto', personas.length > 0);
  }

  function crearPersona() {
    const id = siguienteId++;
    const raizPersona = crear('article', 'persona');
    const titulo = crear('h3');
    const selector = crear('select');
    selector.setAttribute('aria-label', 'Rellenar con un trabajador guardado');
    const quitar = crear('button', 'btn discreto', 'Quitar');
    quitar.type = 'button';
    const cabecera = crear('header', 'persona-cabecera');
    cabecera.append(titulo, selector, quitar);
    const destino = crear('div');
    raizPersona.append(cabecera, destino);
    const persona = { raiz: raizPersona, titulo, quitar };
    persona.form = formulario.crear({
      prefijo: `mov${id}`,
      destino,
      hoy: fechaDeLaRonda,
      alCambiar: (clave) => {
        if (clave === 'motivo')
          persona.form.mostrar(especificacion.movimiento(persona.form.valores().motivo));
        numerar();
      },
    });
    persona.form.mostrar(especificacion.movimiento(''));
    guardados.vincularSelector(
      selector,
      (valores) => {
        persona.form.poner(valores, true);
        numerar();
      },
      () => olvidarDatos(persona),
    );
    quitar.addEventListener('click', () => quitarPersona(persona));
    return persona;
  }

  /** Al cerrar el guardado, la persona que se rellenó desde él queda en blanco (con su motivo sin elegir). */
  function olvidarDatos(persona) {
    if (!personas.includes(persona) || !persona.form.olvidarSiDeGuardado()) return;
    persona.form.mostrar(especificacion.movimiento(''));
    ayudas.callar(porId('mov-revision'));
    numerar();
  }

  function anadirPersona() {
    if (personas.length >= MAX_PERSONAS) return;
    const persona = crearPersona();
    personas.push(persona);
    porId('mov-personas').append(persona.raiz);
    numerar();
  }

  function quitarPersona(persona) {
    personas.splice(personas.indexOf(persona), 1);
    persona.raiz.remove();
    numerar();
  }

  /** La fecha de la ronda manda en edades y caducidades: al cambiarla se vuelven a comprobar todas las personas. */
  function alCambiarFecha() {
    const campo = porId('mov-fecha');
    const evaluada = validacion.evaluar({ tipo: 'fecha' }, campo.value);
    if (evaluada.estado !== ESTADO.VACIO) campo.value = evaluada.valor;
    const bien = evaluada.estado === ESTADO.VALIDO;
    ayudas.decir(porId('mov-fecha-aviso'), bien ? '' : 'No se entiende la fecha: se usará la de hoy.', !bien);
    personas.forEach((persona) => persona.form.refrescar());
  }

  async function descargarExcel() {
    const fecha = fechaDeLaRonda();
    const grupos = [];
    const filas = [];
    personas.forEach((persona) => {
      persona.form.revisarTodo();
      const valores = persona.form.valores();
      const titulo = persona.titulo.textContent;
      if (!valores.motivo) {
        grupos.push({ encabezado: titulo, textos: ['sin motivo: no se incluye en la ronda.'] });
        return;
      }
      const { fila, avisos } = armado.filaDeRonda(valores, fecha);
      filas.push(fila);
      grupos.push({ encabezado: titulo, textos: ayudas.frases(avisos) });
    });
    const nombre = `Ronda_${raiz.Kit.texto.fechaIso(fecha)}.xlsx`;
    await ayudas.entregarLibro({
      libro: excelRonda.construir(filas, fecha),
      nombre,
      contenedor: porId('mov-revision'),
      titulo: `Se ha descargado ${nombre} con ${filas.length} movimientos.`,
      grupos,
    });
  }

  /** Guarda a cada persona de la ronda que tenga un DNI/NIE válido (los vacíos no pisan lo ya guardado). */
  async function guardarRonda() {
    const mensaje = porId('mov-mensaje');
    const motivo = guardados.motivoSinGuardar();
    if (motivo) {
      ayudas.decir(mensaje, motivo, true);
      return;
    }
    let guardadas = 0;
    for (const persona of personas) {
      if ((await guardados.guardar(persona.form.valores())).ok) guardadas++;
    }
    ayudas.decir(mensaje, `Guardados ${guardadas} de ${personas.length} (hace falta un DNI/NIE válido).`);
  }

  function iniciar() {
    porId('mov-fecha').value = fechaATexto(ayudas.hoy());
    porId('mov-fecha').addEventListener('change', alCambiarFecha);
    porId('mov-anadir').addEventListener('click', anadirPersona);
    porId('mov-descargar').addEventListener('click', descargarExcel);
    porId('mov-guardar').addEventListener('click', guardarRonda);
    anadirPersona();
  }

  raiz.App.pantalla.movimientos = { iniciar };
})(typeof window !== 'undefined' ? window : globalThis);
