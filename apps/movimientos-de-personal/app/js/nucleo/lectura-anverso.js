/**
 * App.lecturaAnverso — completa el anverso de un documento de identidad con lo que lleva impreso bajo sus rótulos
 * (App.anversoPosicion): validez, nacimiento, sexo, nacionalidad y el reparto de «APELLIDOS Nombres» de la TIE.
 * Rellena lo que la lectura por etiquetas dejó vacío o sacó mal y lo apunta en `sinConfirmar`: sin dígito de control,
 * solo sale en verde si la zona de lectura (MRZ) dice lo mismo. Un nacimiento de hace menos de 16 años no es creíble
 * en un documento de trabajo: si no lo respalda una MRZ comprobada, se descarta. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { anversoPosicion, rotuloValor, lecturaCampos, lecturaNombres, nacionalidades, fechas, buscadores } =
    raiz.App;
  const { poner } = lecturaCampos;
  const { ESTADO } = raiz.App.constantes;

  const EDAD_MINIMA_DE_TRABAJO = 16;

  const aFecha = (texto) => {
    const leida = fechas.leer(texto ?? '');
    return leida.estado === ESTADO.VALIDO ? leida.valor : null;
  };

  /** ¿Nació hace al menos 16 años? Lo que no es una fecha no se juzga. */
  function nacimientoCreible(texto, hoy) {
    const nacio = aFecha(texto);
    if (!nacio) return true;
    const limite = new Date(hoy);
    limite.setUTCFullYear(limite.getUTCFullYear() - EDAD_MINIMA_DE_TRABAJO);
    return nacio <= limite;
  }

  function ponerSinConfirmar(resultado, dato, leido, valor) {
    delete resultado.visual[dato];
    delete resultado.descartados[dato];
    poner(resultado, dato, leido, valor);
    resultado.sinConfirmar = { ...resultado.sinConfirmar, [dato]: true };
  }

  /** El nacimiento de debajo de su rótulo manda sobre el de la lectura por orden de líneas (con «NACIMIENTO» a la derecha salía la emisión). */
  function ponerNacimiento(resultado, impreso, hoy) {
    if (impreso && nacimientoCreible(impreso, hoy) && impreso !== resultado.visual.nacimiento)
      ponerSinConfirmar(resultado, 'nacimiento', impreso, impreso);
    const actual = resultado.visual.nacimiento;
    if (actual && !nacimientoCreible(actual, hoy)) {
      resultado.descartados.nacimiento = actual;
      delete resultado.visual.nacimiento;
      delete resultado.crudos.nacimiento;
    }
  }

  function ponerValidez(resultado, impresa, hoy) {
    const fecha = aFecha(impresa);
    const nacio = aFecha(resultado.visual.nacimiento);
    if (!fecha || resultado.visual.caducidad || !buscadores.validezPlausible(fecha, nacio, hoy)) return;
    ponerSinConfirmar(resultado, 'caducidad', impresa, impresa);
  }

  function ponerNombres(resultado, nombres) {
    if (!nombres) return;
    const [apellidos, nombre] = [nombres.apellidos, nombres.nombre].map(lecturaNombres.palabrasDeNombre);
    if (apellidos.length === 0 || nombre.length === 0) return;
    ponerSinConfirmar(resultado, 'apellidos', nombres.apellidos, apellidos);
    ponerSinConfirmar(resultado, 'nombre', nombres.nombre, nombre);
  }

  /** Completa la página de un anverso con lo que lleva bajo sus rótulos. */
  function completar(resultado, texto, origen, hoy) {
    const impreso = anversoPosicion.leer(rotuloValor.cajasDe(texto, origen.palabras));
    ponerNacimiento(resultado, impreso.nacimiento, hoy);
    ponerValidez(resultado, impreso.validez, hoy);
    if (impreso.sexo && !resultado.visual.sexo)
      ponerSinConfirmar(resultado, 'sexo', impreso.sexo, impreso.sexo);
    const nacionalidad = impreso.nacionalidad;
    if (nacionalidad && !nacionalidades.deTexto(resultado.visual.nacionalidad ?? ''))
      ponerSinConfirmar(resultado, 'nacionalidad', nacionalidad, nacionalidad);
    ponerNombres(resultado, impreso.nombres);
  }

  raiz.App.lecturaAnverso = { completar, nacimientoCreible };
})(typeof window !== 'undefined' ? window : globalThis);
