/**
 * App.pantalla.guardados — el estado de «Trabajadores guardados» durante la sesión: si el guardado existe,
 * está abierto o cerrado, y la colección en memoria. Une App.trabajadores (las reglas) con
 * App.almacenCifrado (el cifrado) y avisa a las pantallas cuando algo cambia.
 */
(function (raiz) {
  'use strict';

  const { trabajadores, almacenCifrado } = raiz.App;
  const { hoy, crearOpcion } = raiz.App.pantalla.ayudas;

  const ESTADO = Object.freeze({
    SIN_SOPORTE: 'sin-soporte',
    SIN_CREAR: 'sin-crear',
    BLOQUEADO: 'bloqueado',
    ABIERTO: 'abierto',
  });

  let almacen = null;
  let coleccion = trabajadores.vacia();
  let cola = Promise.resolve();
  let avisoDeBorrado = false;
  const oyentes = [];
  const alOlvidar = []; // lo que cada pantalla borra de sí misma cuando el guardado se cierra o se borra

  const avisar = () => oyentes.forEach((oyente) => oyente());

  function estado() {
    if (!almacen.disponible()) return ESTADO.SIN_SOPORTE;
    if (almacen.abierto()) return ESTADO.ABIERTO;
    return almacen.existe() ? ESTADO.BLOQUEADO : ESTADO.SIN_CREAR;
  }

  /** Por qué no se puede guardar ahora (para decírselo a la persona), o '' si el guardado está abierto. */
  function motivoSinGuardar() {
    const actual = estado();
    if (actual === ESTADO.ABIERTO) return '';
    if (actual === ESTADO.SIN_SOPORTE) return 'Este navegador no permite guardar de forma cifrada.';
    return 'Para guardar trabajadores, activa o abre el guardado cifrado (arriba).';
  }

  /** Se llama al abrir la página: prepara el almacén y borra el conjunto si lleva 120 días sin usarse. */
  function iniciar() {
    almacen = almacenCifrado.nuevo({ almacenamiento: raiz.Kit.pantalla.almacen, hoy });
    avisoDeBorrado = almacen.disponible() && almacen.borrarSiCaducado();
  }

  /** Las escrituras van de una en una y siempre guardan la colección más reciente. */
  function persistir() {
    cola = cola.catch(() => {}).then(() => almacen.guardar(coleccion));
    return cola;
  }

  /** Cambia la colección en memoria y la guarda cifrada. Devuelve { ok, mensaje }. */
  async function aplicar(nueva) {
    const anterior = coleccion;
    coleccion = nueva;
    try {
      await persistir();
    } catch (error) {
      // Lo que no se ha podido guardar no debe verse en la lista como si lo estuviera.
      if (coleccion === nueva) coleccion = anterior;
      return { ok: false, mensaje: almacenCifrado.mensajeDeError(error) };
    }
    avisar();
    return { ok: true, mensaje: '' };
  }

  /** Cada operación de acceso devuelve { ok, mensaje } para que la pantalla la cuente con sus palabras. */
  async function acceder(operacion) {
    let datos;
    try {
      datos = await operacion();
    } catch (error) {
      return { ok: false, mensaje: almacenCifrado.mensajeDeError(error) };
    }
    avisar();
    return { ok: true, mensaje: '', datos };
  }

  const crear = (contrasena) =>
    acceder(async () => {
      await almacen.crear(contrasena);
      coleccion = trabajadores.vacia();
    });

  /** Abre con la contraseña y borra los trabajadores de 120 días sin usar. `datos` es cuántos borró. */
  const abrir = (contrasena) =>
    acceder(async () => {
      const abierta = await almacen.abrir(contrasena);
      const { coleccion: vigentes, borrados } = trabajadores.purgar(abierta, hoy());
      coleccion = vigentes;
      await almacen.guardar(coleccion); // IV nuevo y fecha de último uso al día
      return borrados;
    });

  function cerrar() {
    almacen.cerrar();
    coleccion = trabajadores.vacia();
    alOlvidar.forEach((olvidar) => olvidar());
    avisar();
  }

  function borrarTodo() {
    almacen.borrarTodo();
    coleccion = trabajadores.vacia();
    alOlvidar.forEach((olvidar) => olvidar());
    avisar();
  }

  async function guardar(valores) {
    const resultado = trabajadores.guardar(coleccion, valores, hoy());
    if (resultado.error) return { ok: false, mensaje: resultado.error };
    return aplicar(resultado.coleccion);
  }

  const quitar = (dni) => aplicar(trabajadores.quitar(coleccion, dni));
  /** Borra a todos los trabajadores pero deja el guardado creado (con su contraseña). */
  const quitarTodos = () => aplicar(trabajadores.vacia());

  /** Valores de un trabajador para rellenar un formulario; apunta que se ha usado hoy. */
  function usar(dni) {
    const valores = trabajadores.paraFormulario(coleccion, dni);
    if (valores) aplicar(trabajadores.usar(coleccion, dni, hoy()));
    return valores;
  }

  /**
   * Rellena un <select> con los trabajadores guardados y llama a `alElegir(valores)` al elegir uno.
   * `alCerrar` se llama cuando se cierra la sesión o se borra todo, para que la pantalla suelte los datos.
   */
  function vincularSelector(selector, alElegir, alCerrar = () => {}) {
    alOlvidar.push(alCerrar);
    function rellenar() {
      const opciones = [crearOpcion('', 'Elige un trabajador guardado…')];
      for (const t of trabajadores.lista(coleccion)) {
        opciones.push(crearOpcion(t.dni, `${t.apellidos}, ${t.nombre} (${t.dni})`));
      }
      selector.replaceChildren(...opciones);
      selector.disabled = estado() !== ESTADO.ABIERTO;
    }
    selector.addEventListener('change', () => {
      const valores = selector.value ? usar(selector.value) : null;
      selector.value = '';
      if (valores) alElegir(valores);
    });
    oyentes.push(() => selector.isConnected && rellenar());
    rellenar();
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.guardados = {
    ESTADO,
    iniciar,
    estado,
    motivoSinGuardar,
    borradoPorCaducidad: () => avisoDeBorrado,
    lista: () => trabajadores.lista(coleccion),
    alCambiar: (oyente) => oyentes.push(oyente),
    crear,
    abrir,
    cerrar,
    borrarTodo,
    guardar,
    quitar,
    quitarTodos,
    usar,
    vincularSelector,
  };
})(typeof window !== 'undefined' ? window : globalThis);
