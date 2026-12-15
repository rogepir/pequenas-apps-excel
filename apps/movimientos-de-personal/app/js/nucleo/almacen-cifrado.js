/**
 * App.almacenCifrado — guarda la colección de trabajadores en el navegador, cifrada (M-11, M-12).
 * Pone el almacenamiento (localStorage) y la sesión (la llave de datos, que solo vive en memoria) alrededor
 * de las piezas de App.cifrado, donde está explicado el diseño del cifrado.
 *
 * Lo que queda en claro en localStorage (no es secreto): versión, parámetros de PBKDF2, sal, IV y la fecha
 * del último uso (para borrar el conjunto a los 120 días). Ningún dato de trabajadores va en claro.
 * No hay puerta trasera: contraseña olvidada = borrar todo. «Cerrar» olvida la llave.
 */
(function (raiz) {
  'use strict';

  const { DIAS_GUARDADO, CONTRASENA_MIN, PBKDF2_VUELTAS } = raiz.App.constantes;
  const { cifrado } = raiz.App;
  const { ErrorAlmacen } = cifrado;

  const CLAVE_ALMACEN = 'movimientos-personal.v1';
  const VERSION = 1;
  const NOMBRE_KDF = 'PBKDF2-SHA256';
  const FACTOR_MAX_VUELTAS = 10;
  const MENSAJE_GENERICO = 'No se pudo completar la operación.';

  // --- Contraseña -----------------------------------------------------------------------------

  /** Devuelve un texto con el problema de la contraseña, o '' si vale: 12 caracteres, con letras y cifras. */
  function problemaDeContrasena(contrasena) {
    if (contrasena.length < CONTRASENA_MIN)
      return `La contraseña necesita al menos ${CONTRASENA_MIN} caracteres.`;
    if (!/\p{L}/u.test(contrasena) || !/\d/.test(contrasena))
      return 'La contraseña debe llevar letras y cifras.';
    return '';
  }

  /**
   * Texto de un error para enseñárselo a la persona. Solo los errores propios llevan un mensaje pensado para
   * ella; cualquier otro (una excepción del navegador, por ejemplo) se sustituye por una frase genérica.
   */
  function mensajeDeError(error) {
    return error instanceof ErrorAlmacen ? error.message : MENSAJE_GENERICO;
  }

  // --- El sobre: lo que se guarda en localStorage ---------------------------------------------

  function salValida(sal) {
    try {
      return cifrado.deBase64(sal).length === cifrado.BYTES_SAL;
    } catch {
      return false; // no es base64: el sobre ha sido manipulado
    }
  }

  const vueltasValidas = (vueltas) =>
    Number.isInteger(vueltas) && vueltas >= PBKDF2_VUELTAS && vueltas <= PBKDF2_VUELTAS * FACTOR_MAX_VUELTAS;

  /**
   * Un sobre con menos vueltas sería una rebaja de seguridad; con muchísimas, colgaría el navegador.
   * El cifrado ya autentica los datos: esto solo evita aceptar parámetros absurdos.
   */
  const sobreValido = (sobre) =>
    Boolean(
      sobre &&
      sobre.version === VERSION &&
      sobre.kdf &&
      vueltasValidas(sobre.kdf.vueltas) &&
      salValida(sobre.kdf.sal) &&
      sobre.llave &&
      sobre.datos,
    );

  /** Sobre nuevo con una colección vacía, y la llave de datos (no extraíble) para seguir usándola. */
  async function crearSobre(contrasena) {
    const sal = cifrado.alAzar(cifrado.BYTES_SAL);
    const llaveDeEnvoltura = await cifrado.derivarLlaveDeEnvoltura(contrasena, sal, PBKDF2_VUELTAS);
    const { llave, envuelta } = await cifrado.crearLlaveDeDatos(llaveDeEnvoltura);
    const kdf = { algoritmo: NOMBRE_KDF, vueltas: PBKDF2_VUELTAS, sal: cifrado.aBase64(sal) };
    const datos = await cifrado.cifrarDatos(llave, {});
    return { llave, sobre: { version: VERSION, kdf, llave: envuelta, datos } };
  }

  /** Abre un sobre con la contraseña: devuelve la llave de datos y la colección descifrada. */
  async function abrirSobre(sobre, contrasena) {
    if (!sobreValido(sobre)) throw cifrado.datosIlegibles();
    const sal = cifrado.deBase64(sobre.kdf.sal);
    const llaveDeEnvoltura = await cifrado.derivarLlaveDeEnvoltura(contrasena, sal, sobre.kdf.vueltas);
    const llave = await cifrado.desenvolverLlaveDeDatos(llaveDeEnvoltura, sobre.llave);
    return { llave, coleccion: await cifrado.descifrarDatos(llave, sobre.datos) };
  }

  // --- La sesión ------------------------------------------------------------------------------

  class AlmacenCifrado {
    #almacenamiento;
    #hoy;
    #llaveDeDatos = null; // solo en memoria; no extraíble

    /**
     * @param {{almacenamiento: {guardar: Function, leer: Function, borrar: Function}, hoy: () => Date}} dependencias
     *   almacenamiento tiene la misma forma que Kit.pantalla.almacen; se pasa para poder probarlo en Node.
     */
    constructor({ almacenamiento, hoy }) {
      this.#almacenamiento = almacenamiento;
      this.#hoy = hoy;
    }

    #leerSobre() {
      return this.#almacenamiento.leer(CLAVE_ALMACEN);
    }

    /** Guarda el sobre con la fecha de hoy como «último uso». */
    #escribir(sobre) {
      const ultimoUso = raiz.Kit.texto.fechaIso(this.#hoy());
      if (!this.#almacenamiento.guardar(CLAVE_ALMACEN, { ...sobre, ultimoUso })) {
        throw new ErrorAlmacen(
          'NO_SE_PUDO_GUARDAR',
          'El navegador no deja guardar (¿almacenamiento bloqueado o lleno?).',
        );
      }
    }

    #comprobarQuePuedeCrear(contrasena) {
      if (!this.disponible())
        throw new ErrorAlmacen('SIN_SOPORTE', 'Este navegador no permite guardar de forma cifrada.');
      const problema = problemaDeContrasena(contrasena);
      if (problema) throw new ErrorAlmacen('CONTRASENA_DEBIL', problema);
      if (this.#leerSobre())
        throw new ErrorAlmacen('YA_EXISTE', 'Ya hay datos guardados: bórralos antes de crear otros.');
    }

    /** ¿Hay Web Crypto y dónde guardar? Sin ellos la app funciona, pero sin recordar trabajadores. */
    disponible() {
      return Boolean(raiz.crypto?.subtle && this.#almacenamiento);
    }

    existe() {
      return Boolean(this.#leerSobre());
    }

    abierto() {
      return this.#llaveDeDatos !== null;
    }

    /** Estrena el almacén con una colección vacía y deja la sesión abierta. */
    async crear(contrasena) {
      this.#comprobarQuePuedeCrear(contrasena);
      const { llave, sobre } = await crearSobre(contrasena);
      this.#escribir(sobre);
      this.#llaveDeDatos = llave;
    }

    /** Abre la sesión con la contraseña y devuelve la colección guardada. */
    async abrir(contrasena) {
      const { llave, coleccion } = await abrirSobre(this.#leerSobre(), contrasena);
      this.#llaveDeDatos = llave;
      return coleccion;
    }

    /** Cifra y guarda la colección con un IV nuevo. Hay que haber abierto la sesión antes. */
    async guardar(coleccion) {
      if (!this.#llaveDeDatos)
        throw new ErrorAlmacen('CERRADO', 'Abre el guardado con tu contraseña primero.');
      const sobre = this.#leerSobre();
      if (!sobreValido(sobre)) throw cifrado.datosIlegibles();
      this.#escribir({ ...sobre, datos: await cifrado.cifrarDatos(this.#llaveDeDatos, coleccion) });
    }

    /**
     * «Cerrar sesión»: olvida la llave. Como no es extraíble no hay bytes que borrar a mano: al soltar la
     * referencia, nada en esta página puede volver a descifrar hasta que se escriba la contraseña.
     */
    cerrar() {
      this.#llaveDeDatos = null;
    }

    borrarTodo() {
      this.#llaveDeDatos = null;
      this.#almacenamiento.borrar(CLAVE_ALMACEN);
    }

    /** M-12: si lleva 120 días sin abrirse, borra el conjunto entero. Devuelve true si lo borró. */
    borrarSiCaducado() {
      const sobre = this.#leerSobre();
      const dias = sobre ? raiz.App.fechas.diasDesdeIso(sobre.ultimoUso, this.#hoy()) : null;
      // Sin una fecha legible no se borra nada: ante la duda, los datos de la persona se conservan.
      if (dias === null || dias < DIAS_GUARDADO) return false;
      this.borrarTodo();
      return true;
    }
  }

  raiz.App.almacenCifrado = {
    ErrorAlmacen,
    CLAVE_ALMACEN,
    problemaDeContrasena,
    mensajeDeError,
    nuevo: (dependencias) => new AlmacenCifrado(dependencias),
  };
})(typeof window !== 'undefined' ? window : globalThis);
