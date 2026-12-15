/**
 * App.pantalla.sesion — el panel «Guardado de trabajadores»: crear la contraseña, abrir, cerrar sesión y
 * borrar todo. El HTML trae los bloques de cada estado (data-estado); aquí solo se enseña el que toca.
 */
(function (raiz) {
  'use strict';

  const { porId } = raiz.Kit.pantalla;
  const { DIAS_GUARDADO } = raiz.App.constantes;
  const { guardados, ayudas } = raiz.App.pantalla;
  const { ESTADO } = guardados;

  let mensaje;

  const decir = (texto, esError = false) => ayudas.decir(mensaje, texto, esError);

  /** Una frase junto al título del panel, para saber cómo está el guardado sin abrirlo. */
  function resumen(estado) {
    const total = guardados.lista().length;
    const textos = {
      [ESTADO.SIN_SOPORTE]: 'no disponible en este navegador',
      [ESTADO.SIN_CREAR]: 'sin activar',
      [ESTADO.BLOQUEADO]: 'cerrado',
      [ESTADO.ABIERTO]: `abierto · ${total} ${total === 1 ? 'trabajador' : 'trabajadores'}`,
    };
    return `· ${textos[estado]}`;
  }

  function pintar() {
    const estado = guardados.estado();
    for (const bloque of document.querySelectorAll('#sesion [data-estado]')) {
      bloque.classList.toggle('oculto', bloque.dataset.estado !== estado);
    }
    porId('sesion-resumen').textContent = resumen(estado);
  }

  async function alCrear(evento) {
    evento.preventDefault();
    const contrasena = porId('crear-contrasena').value;
    if (contrasena !== porId('crear-repetida').value) {
      decir('Las dos contraseñas no coinciden.', true);
      return;
    }
    const resultado = await guardados.crear(contrasena);
    if (resultado.ok) {
      porId('sesion-crear').reset();
      decir('Guardado cifrado activado. Ya puedes guardar trabajadores.');
    } else {
      decir(resultado.mensaje, true);
    }
  }

  async function alAbrir(evento) {
    evento.preventDefault();
    const campo = porId('abrir-contrasena');
    const resultado = await guardados.abrir(campo.value);
    campo.value = ''; // la contraseña no se queda escrita en la página
    if (!resultado.ok) {
      decir(resultado.mensaje, true);
      return;
    }
    const borrados = resultado.datos;
    decir(
      borrados > 0
        ? `Se han borrado ${borrados} trabajadores que llevaban ${DIAS_GUARDADO} días sin usarse.`
        : '',
    );
  }

  function alCerrar() {
    guardados.cerrar();
    decir('Sesión cerrada: la llave se ha olvidado. Para volver a ver los datos hará falta la contraseña.');
    porId('abrir-contrasena').focus(); // el botón «Cerrar sesión» desaparece: el foco va al formulario que sigue
  }

  /** «Borrar todo» pide confirmación en la propia página (sin ventanas emergentes). */
  function configurarBorrado() {
    const confirmacion = porId('sesion-confirmar-borrado');
    porId('btn-olvide').addEventListener('click', () => {
      confirmacion.classList.remove('oculto');
      porId('btn-no-borrar').focus();
    });
    porId('btn-no-borrar').addEventListener('click', () => {
      confirmacion.classList.add('oculto');
      porId('btn-olvide').focus();
    });
    porId('btn-si-borrar').addEventListener('click', () => {
      confirmacion.classList.add('oculto');
      guardados.borrarTodo();
      decir('Todo el guardado se ha borrado. Puedes crear uno nuevo con otra contraseña.');
      porId('crear-contrasena').focus(); // el botón pulsado ya no está a la vista: el foco va al formulario que toca
    });
  }

  function iniciar() {
    mensaje = porId('sesion-mensaje');
    porId('sesion-crear').addEventListener('submit', alCrear);
    porId('sesion-abrir').addEventListener('submit', alAbrir);
    porId('btn-cerrar-sesion').addEventListener('click', alCerrar);
    configurarBorrado();
    guardados.alCambiar(pintar);
    pintar();
    if (guardados.borradoPorCaducidad()) {
      decir(`El guardado llevaba ${DIAS_GUARDADO} días sin usarse y se ha borrado.`);
      porId('sesion').open = true; // el panel empieza cerrado: si no, el aviso quedaría fuera de la vista
    }
  }

  raiz.App.pantalla.sesion = { iniciar };
})(typeof window !== 'undefined' ? window : globalThis);
