/**
 * App.identificadores — comprobar DNI/NIE (M-02), IBAN (M-03) y número de la Seguridad Social (M-04).
 * Cada función devuelve { estado, valor, mensaje }: `valor` es el dato normalizado (sin espacios ni
 * guiones, en mayúsculas), incluso cuando el estado es «a revisar», para que la pantalla lo muestre limpio.
 */
(function (raiz) {
  'use strict';

  const { ESTADO } = raiz.App.constantes;
  const LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE';
  const INICIALES_NIE = 'XYZ'; // en un NIE cuentan como 0, 1 y 2
  const SEPARADORES = /[\s.\-_/]/g;
  const DOCUMENTO = /^([XYZ]|\d)(\d{7})([A-Z])$/;
  const IBAN_GENERICO = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
  const IBAN_ES = /^ES\d{22}$/;
  const NUSS = /^\d{12}$/;
  const PROVINCIA_NUSS_MIN = 1;
  const PROVINCIA_NUSS_MAX = 53;
  const PROVINCIA_NUSS_EXTRA = 66;
  // Control del NUSS: el multiplicador es 10⁷ si el número es menor de 10.000.000 y 10⁸ si no.
  const UMBRAL_NUSS = 10_000_000;
  const MULTIPLICADOR_NUSS_CORTO = 1e7;
  const MULTIPLICADOR_NUSS_LARGO = 1e8;
  const FIN_PROVINCIA_NUSS = 2;
  const FIN_NUMERO_NUSS = 10;
  const MODULO_CONTROL = 97; // el mismo mod 97 sirve para el IBAN y para el NUSS
  const RESTO_IBAN_VALIDO = 1;
  const BASE_DECIMAL = 10;
  const BASE_ALFANUMERICA = 36; // 0-9 y A-Z: «A» vale 10 y «Z» vale 35, como pide el IBAN
  const TAM_GRUPO_IBAN = 4;
  const LARGO_INICIO_IBAN = 4; // país (2 letras) + control (2 cifras)

  const resultado = (estado, valor, mensaje = '') => ({ estado, valor, mensaje });

  /** Quita espacios, guiones, puntos y barras y pasa a mayúsculas. */
  function normalizar(texto) {
    return raiz.Kit.texto.limpiar(texto).replace(SEPARADORES, '').toUpperCase();
  }

  /** DNI (8 cifras + letra) o NIE (X/Y/Z + 7 cifras + letra). */
  function documento(texto) {
    const valor = normalizar(texto);
    if (valor === '') return resultado(ESTADO.VACIO, valor);
    const partes = DOCUMENTO.exec(valor);
    if (!partes) {
      return resultado(
        ESTADO.REVISAR,
        valor,
        'Son 8 cifras y una letra, o un NIE (X, Y o Z, 7 cifras y letra).',
      );
    }
    // En un NIE la inicial X/Y/Z cuenta como 0/1/2 delante de las 7 cifras.
    const inicial = INICIALES_NIE.indexOf(partes[1]);
    const numero = Number((inicial >= 0 ? inicial : partes[1]) + partes[2]);
    const esperada = LETRAS_DNI[numero % LETRAS_DNI.length];
    if (esperada !== partes[3]) {
      return resultado(ESTADO.REVISAR, valor, `La letra no cuadra: debería ser ${esperada}.`);
    }
    return resultado(ESTADO.VALIDO, valor);
  }

  /** Resto de dividir entre 97 el IBAN reordenado, con cada letra convertida en dos cifras (ISO 13616). */
  function restoIban(iban) {
    const reordenado = iban.slice(LARGO_INICIO_IBAN) + iban.slice(0, LARGO_INICIO_IBAN);
    const cifras = [...reordenado].map((caracter) => parseInt(caracter, BASE_ALFANUMERICA)).join('');
    let resto = 0;
    for (const cifra of cifras) resto = (resto * BASE_DECIMAL + Number(cifra)) % MODULO_CONTROL;
    return resto;
  }

  /** «ES88 9999 0001 …» en grupos de 4. */
  function agruparIban(iban) {
    const grupos = normalizar(iban).match(new RegExp(`.{1,${TAM_GRUPO_IBAN}}`, 'g'));
    return grupos ? grupos.join(' ') : '';
  }

  /** IBAN de cualquier país (mod-97); el español además debe medir exactamente 24. El valor sale agrupado. */
  function iban(texto) {
    const compacto = normalizar(texto);
    const valor = agruparIban(compacto);
    if (compacto === '') return resultado(ESTADO.VACIO, valor);
    if (!IBAN_GENERICO.test(compacto)) {
      return resultado(ESTADO.REVISAR, valor, 'Empieza por 2 letras de país y 2 cifras de control.');
    }
    if (compacto.startsWith('ES') && !IBAN_ES.test(compacto)) {
      return resultado(ESTADO.REVISAR, valor, 'Un IBAN español tiene 24 caracteres: ES y 22 cifras.');
    }
    if (restoIban(compacto) !== RESTO_IBAN_VALIDO) {
      return resultado(ESTADO.REVISAR, valor, 'Los dígitos de control no cuadran: revisa el IBAN.');
    }
    return resultado(ESTADO.VALIDO, valor);
  }

  const provinciaNussValida = (provincia) =>
    (provincia >= PROVINCIA_NUSS_MIN && provincia <= PROVINCIA_NUSS_MAX) ||
    provincia === PROVINCIA_NUSS_EXTRA;

  /** Las tres partes de un NUSS de 12 cifras, como texto: provincia, número y control. */
  function partesNuss(nuss) {
    return [
      nuss.slice(0, FIN_PROVINCIA_NUSS),
      nuss.slice(FIN_PROVINCIA_NUSS, FIN_NUMERO_NUSS),
      nuss.slice(FIN_NUMERO_NUSS),
    ];
  }

  function controlNuss(provincia, numero) {
    const multiplicador = numero < UMBRAL_NUSS ? MULTIPLICADOR_NUSS_CORTO : MULTIPLICADOR_NUSS_LARGO;
    return (provincia * multiplicador + numero) % MODULO_CONTROL;
  }

  /** «28 00000123 20»: provincia, número y control. */
  function agruparNuss(nuss) {
    const valor = normalizar(nuss);
    return NUSS.test(valor) ? partesNuss(valor).join(' ') : valor;
  }

  /** Número de la Seguridad Social: 12 cifras con provincia 01–53 o 66 y control mod 97. */
  function nuss(texto) {
    const compacto = normalizar(texto);
    const valor = agruparNuss(compacto);
    if (compacto === '') return resultado(ESTADO.VACIO, valor);
    if (!NUSS.test(compacto)) {
      return resultado(ESTADO.REVISAR, valor, 'Son 12 cifras: provincia (2), número (8) y control (2).');
    }
    const [provincia, numero, control] = partesNuss(compacto).map(Number);
    if (!provinciaNussValida(provincia)) {
      return resultado(ESTADO.REVISAR, valor, 'La provincia debe ser 01–53 o 66.');
    }
    if (controlNuss(provincia, numero) !== control) {
      return resultado(ESTADO.REVISAR, valor, 'Los dígitos de control no cuadran.');
    }
    return resultado(ESTADO.VALIDO, valor);
  }

  raiz.App.identificadores = {
    LETRAS_DNI,
    INICIALES_NIE,
    normalizar,
    documento,
    iban,
    nuss,
  };
})(typeof window !== 'undefined' ? window : globalThis);
