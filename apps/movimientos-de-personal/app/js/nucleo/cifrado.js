/**
 * App.cifrado — las piezas de cifrado del guardado de trabajadores (M-11), sobre Web Crypto.
 * No sabe nada de localStorage ni de trabajadores: recibe y devuelve texto, bytes y llaves.
 * App.almacenCifrado las une con el almacenamiento y la sesión.
 *
 * Diseño (dos llaves, como en los gestores de contraseñas):
 *
 *   contraseña ──PBKDF2-SHA256, 600.000 vueltas, sal al azar──▶ llave de envoltura (AES-GCM, no extraíble)
 *   llave de datos (AES-GCM de 256 bits, al azar) ──envuelta con la llave de envoltura──▶ guardada
 *   colección (JSON) ──cifrada con la llave de datos, IV nuevo en CADA guardado──▶ guardada
 *
 * Por qué dos llaves: la contraseña solo protege a la llave de datos. Así los datos se pueden volver a cifrar
 * sin tocar la contraseña, y la contraseña lenta (PBKDF2) se calcula una vez por sesión, no en cada guardado.
 *
 * Por qué PBKDF2 con tantas vueltas: quien robe el archivo del navegador tendrá que repetir esas 600.000
 * vueltas por cada contraseña que pruebe. Es la cifra que recomienda OWASP para PBKDF2-SHA256.
 *
 * Por qué AES-GCM: cifra y además autentica. Una contraseña equivocada o un dato manipulado no devuelven
 * basura: lanzan error. Cada cifrado usa un IV de 96 bits nuevo, al azar (nunca se repite con la misma llave
 * en la práctica: con una llave de datos que cifra unas pocas decenas de veces, la probabilidad es despreciable).
 * Los «datos adicionales» (additionalData) atan cada texto cifrado a su uso: una llave envuelta no se puede
 * hacer pasar por datos ni al revés.
 *
 * La llave de datos que se usa durante la sesión es NO extraíble: este código no puede leer sus bytes.
 * Para obtenerla se genera una llave extraíble solo para envolverla, y se vuelve a desenvolver ya sin ese
 * permiso; así los bytes de la llave nunca pasan por una variable de JavaScript.
 */
(function (raiz) {
  'use strict';

  const BYTES_SAL = 16;
  const BYTES_IV = 12; // 96 bits: el tamaño recomendado para AES-GCM
  const BITS_LLAVE = 256;
  const ALGORITMO = 'AES-GCM';
  const USOS_DE_DATOS = ['encrypt', 'decrypt'];
  const USOS_DE_ENVOLTURA = ['wrapKey', 'unwrapKey'];
  const USO_LLAVE_ENVUELTA = 'llave-de-datos.v1';
  const USO_DATOS = 'datos.v1';

  /** Error con un `codigo` estable para que la pantalla elija el mensaje; el texto nunca lleva datos ni llaves. */
  class ErrorAlmacen extends Error {
    constructor(codigo, mensaje) {
      super(mensaje);
      this.name = 'ErrorAlmacen';
      this.codigo = codigo;
    }
  }

  const datosIlegibles = () => new ErrorAlmacen('DATOS_DANADOS', 'Los datos guardados no se pueden leer.');

  // --- Bytes ----------------------------------------------------------------------------------

  const codificar = (texto) => new TextEncoder().encode(texto);
  const decodificar = (bytes) => new TextDecoder().decode(bytes);
  const subtle = () => raiz.crypto.subtle;

  /** Bytes al azar del generador criptográfico del navegador (nunca Math.random). */
  const alAzar = (bytes) => raiz.crypto.getRandomValues(new Uint8Array(bytes));

  function aBase64(bytes) {
    let binario = '';
    for (const byte of new Uint8Array(bytes)) binario += String.fromCharCode(byte);
    return raiz.btoa(binario);
  }

  /** Lanza si el texto no es base64 válido. */
  function deBase64(texto) {
    return Uint8Array.from(raiz.atob(texto), (caracter) => caracter.charCodeAt(0));
  }

  // --- Llaves ---------------------------------------------------------------------------------

  /**
   * Llave que envuelve a la llave de datos. No es extraíble: ni este código puede leerla después.
   * La contraseña se pasa a NFKC para que «é» escrita de dos formas distintas dé la misma llave.
   */
  async function derivarLlaveDeEnvoltura(contrasena, sal, vueltas) {
    const material = await subtle().importKey(
      'raw',
      codificar(contrasena.normalize('NFKC')),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    return subtle().deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: vueltas },
      material,
      { name: ALGORITMO, length: BITS_LLAVE },
      false,
      USOS_DE_ENVOLTURA,
    );
  }

  /** Parámetros de AES-GCM: IV y «uso» como dato adicional autenticado. */
  const parametros = (iv, uso) => ({ name: ALGORITMO, iv, additionalData: codificar(uso) });

  /** Abre una llave de datos envuelta. Con otra contraseña la autenticación de AES-GCM falla: así se sabe. */
  async function desenvolverLlaveDeDatos(llaveDeEnvoltura, envuelta) {
    try {
      return await subtle().unwrapKey(
        'raw',
        deBase64(envuelta.cifrada),
        llaveDeEnvoltura,
        parametros(deBase64(envuelta.iv), USO_LLAVE_ENVUELTA),
        ALGORITMO,
        false,
        USOS_DE_DATOS,
      );
    } catch {
      throw new ErrorAlmacen('CONTRASENA_INCORRECTA', 'La contraseña no es correcta.');
    }
  }

  /** Llave de datos nueva: devuelve la llave de la sesión (no extraíble) y su versión envuelta, para guardarla. */
  async function crearLlaveDeDatos(llaveDeEnvoltura) {
    const generada = await subtle().generateKey({ name: ALGORITMO, length: BITS_LLAVE }, true, USOS_DE_DATOS);
    const iv = alAzar(BYTES_IV);
    const cifrada = await subtle().wrapKey(
      'raw',
      generada,
      llaveDeEnvoltura,
      parametros(iv, USO_LLAVE_ENVUELTA),
    );
    const envuelta = { iv: aBase64(iv), cifrada: aBase64(cifrada) };
    return { llave: await desenvolverLlaveDeDatos(llaveDeEnvoltura, envuelta), envuelta };
  }

  // --- Datos ----------------------------------------------------------------------------------

  /** Cifra el JSON de la colección con la llave de datos y un IV nuevo. */
  async function cifrarDatos(llave, coleccion) {
    const iv = alAzar(BYTES_IV);
    const cifrado = await subtle().encrypt(
      parametros(iv, USO_DATOS),
      llave,
      codificar(JSON.stringify(coleccion)),
    );
    return { iv: aBase64(iv), cifrado: aBase64(cifrado) };
  }

  /** Descifra y lee la colección; si algo no cuadra (datos tocados, IV roto…) lanza «datos dañados». */
  async function descifrarDatos(llave, datos) {
    try {
      const claro = await subtle().decrypt(
        parametros(deBase64(datos.iv), USO_DATOS),
        llave,
        deBase64(datos.cifrado),
      );
      return JSON.parse(decodificar(claro));
    } catch {
      throw datosIlegibles();
    }
  }

  raiz.App.cifrado = {
    BYTES_SAL,
    ErrorAlmacen,
    datosIlegibles,
    alAzar,
    aBase64,
    deBase64,
    derivarLlaveDeEnvoltura,
    crearLlaveDeDatos,
    desenvolverLlaveDeDatos,
    cifrarDatos,
    descifrarDatos,
  };
})(typeof window !== 'undefined' ? window : globalThis);
