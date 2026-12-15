/**
 * App.pantalla.trabajadores — la pantalla «Trabajadores guardados»: buscar, ver los 14 datos guardados,
 * empezar un reingreso o un finiquito a un clic y borrar uno o todos. Solo se ve el contenido con el
 * guardado abierto.
 */
(function (raiz) {
  'use strict';

  const { porId, crear, rellenar } = raiz.Kit.pantalla;
  const { trabajadores, validacion, campos } = raiz.App;
  const { guardados, ayudas } = raiz.App.pantalla;

  const COLUMNAS_TABLA = 6;
  const expandidos = new Set();
  const porBorrar = new Set();

  function boton(texto, alPulsar, clase = 'btn discreto') {
    const elemento = crear('button', clase, texto);
    elemento.type = 'button';
    elemento.addEventListener('click', alPulsar);
    return elemento;
  }

  function celdaDeDocumento(trabajador) {
    const evaluada = validacion.evaluar(campos.CAMPOS.caducidad, trabajador.caducidad ?? '', {
      hoy: ayudas.hoy(),
    });
    const celda = crear('td', 'estado-linea', validacion.rotulo(evaluada, false));
    celda.dataset.semaforo = validacion.semaforo(evaluada.estado, false);
    return celda;
  }

  /** «Reingreso» y «Finiquito»: rellena esa pantalla con los datos guardados y la enseña, a un clic. */
  function empezar(dni, vista) {
    const valores = guardados.usar(dni);
    if (!valores) return;
    const { alta, finiquito, navegacion } = raiz.App.pantalla;
    if (vista === 'alta') alta.reingresar(valores);
    else finiquito.ponerTrabajador(valores);
    navegacion.mostrar(vista);
  }

  function acciones(trabajador) {
    const celda = crear('td', 'acciones-fila');
    if (porBorrar.has(trabajador.dni)) {
      celda.append(
        crear('span', 'tenue', '¿Borrar? '),
        boton('Sí, borrar', () => borrar(trabajador.dni), 'btn peligro'),
        boton('No', () => alternar(porBorrar, trabajador.dni)),
      );
      return celda;
    }
    const verTexto = expandidos.has(trabajador.dni) ? 'Ocultar' : 'Ver';
    celda.append(
      boton('Reingreso', () => empezar(trabajador.dni, 'alta'), 'btn'),
      boton('Finiquito', () => empezar(trabajador.dni, 'finiquito'), 'btn'),
    );
    celda.append(boton(verTexto, () => alternar(expandidos, trabajador.dni)));
    celda.append(boton('Borrar', () => alternar(porBorrar, trabajador.dni)));
    return celda;
  }

  function filaDeDetalle(trabajador) {
    const lista = crear('dl', 'datos-lista');
    for (const clave of trabajadores.CAMPOS_GUARDADOS) {
      lista.append(crear('dt', '', campos.CAMPOS[clave].etiqueta), crear('dd', '', trabajador[clave] || '—'));
    }
    const celda = crear('td');
    celda.colSpan = COLUMNAS_TABLA;
    celda.append(lista);
    const fila = crear('tr', 'detalle');
    fila.append(celda);
    return fila;
  }

  function filasDe(trabajador) {
    const fila = crear('tr');
    fila.dataset.dni = trabajador.dni;
    fila.append(
      crear('td', '', trabajador.apellidos),
      crear('td', '', trabajador.nombre),
      crear('td', '', trabajador.dni),
      celdaDeDocumento(trabajador),
      crear('td', 'tenue', trabajador.ultimoUso),
      acciones(trabajador),
    );
    return expandidos.has(trabajador.dni) ? [fila, filaDeDetalle(trabajador)] : [fila];
  }

  /** Al repintar la tabla los botones se crean de nuevo: el foco vuelve al primer botón de la misma fila. */
  function devolverElFoco(dni) {
    const fila = [...porId('tra-filas').rows].find((candidata) => candidata.dataset.dni === dni);
    fila?.querySelector('button')?.focus();
  }

  function alternar(conjunto, dni) {
    if (!conjunto.delete(dni)) conjunto.add(dni);
    pintar();
    devolverElFoco(dni);
  }

  async function borrar(dni) {
    porBorrar.delete(dni);
    expandidos.delete(dni);
    await guardados.quitar(dni);
    porId('tra-buscar').focus(); // la fila borrada ya no existe
  }

  function pintar() {
    const abierto = guardados.estado() === guardados.ESTADO.ABIERTO;
    porId('tra-bloqueado').classList.toggle('oculto', abierto);
    porId('tra-contenido').classList.toggle('oculto', !abierto);
    if (!abierto) {
      // Con el guardado cerrado, los datos descifrados no deben seguir en la página aunque estén ocultos.
      rellenar(porId('tra-filas'), []);
      porId('tra-buscar').value = '';
      expandidos.clear();
      porBorrar.clear();
      return;
    }
    const encontrados = trabajadores.buscar(guardados.lista(), porId('tra-buscar').value);
    rellenar(porId('tra-filas'), encontrados.flatMap(filasDe));
    porId('tra-vacio').classList.toggle('oculto', encontrados.length > 0);
    porId('tra-borrar-todos').disabled = guardados.lista().length === 0;
  }

  function configurarBorradoTotal() {
    const confirmacion = porId('tra-confirmar');
    porId('tra-borrar-todos').addEventListener('click', () => {
      confirmacion.classList.remove('oculto');
      porId('tra-no-borrar-todos').focus();
    });
    porId('tra-no-borrar-todos').addEventListener('click', () => {
      confirmacion.classList.add('oculto');
      porId('tra-borrar-todos').focus();
    });
    porId('tra-si-borrar-todos').addEventListener('click', async () => {
      confirmacion.classList.add('oculto');
      await guardados.quitarTodos();
      porId('tra-buscar').focus();
    });
  }

  function iniciar() {
    porId('tra-buscar').addEventListener('input', pintar);
    configurarBorradoTotal();
    guardados.alCambiar(pintar);
    pintar();
  }

  raiz.App.pantalla.trabajadores = { iniciar };
})(typeof window !== 'undefined' ? window : globalThis);
