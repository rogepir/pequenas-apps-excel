/**
 * App.cotejoOrden — el nombre en el otro papel: sus piezas van en el orden del reparto (apellidos y nombre, o
 * nombre y apellidos) y, en un escrito, seguidas: entre dos piezas solo caben rótulos, partículas, cifras o letras
 * sueltas, y pegada a ellas no puede haber otra palabra con pinta de apellido («LUCIA MOLINA BOSCH» no confirma
 * a «BOSCH LUCIA»). Un documento de identidad (nombre en columnas) solo se mira en orden. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const MIN_LETRAS_DE_APELLIDO = 3;
  const RELLENO = new Set(
    (
      'apellidos apellido nombre nombres primer segundo titular name surname surnames first last y e d don dona sr sra ' +
      'nacimiento nacionalidad sexo emision validez soporte num nie dni nif fecha lugar domicilio birth date nationality ' +
      'sex issue expiry signature firma cognom cognoms segon nom apelidos abizenak izena nome trabajador trabajadora ' +
      'empresa categoria permiso residencia documento identidad tarjeta pasaporte passport nacido nacida estado civil'
    ).split(' '),
  );
  const NO_APELLIDO = new Set(
    (
      'con en que para por es son esta como titularidad titulares cuenta cuentas banco certifica certificado numero ' +
      'ante solicitud mayor edad vigente activa abierta iban swift bic entidad oficina sucursal sello fdo firmado ' +
      'atentamente espana segun los datos nacido nacida hijo hija vecino vecina residente pasaporte provisto provista'
    ).split(' '),
  );

  const { lecturaNombres } = raiz.App;

  const esRelleno = (palabra) =>
    RELLENO.has(palabra.toLowerCase()) ||
    lecturaNombres.esParticula(palabra) ||
    palabra.length === 1 ||
    /^\d+$/.test(palabra);
  const pareceApellido = (palabra) =>
    palabra.length >= MIN_LETRAS_DE_APELLIDO &&
    /^[a-z]+$/i.test(palabra) &&
    !esRelleno(palabra) &&
    !NO_APELLIDO.has(palabra.toLowerCase());

  /** Las palabras de un papel con su renglón: [{ texto, linea }]. */
  const palabrasConLinea = (renglones) =>
    renglones.flatMap((palabras, linea) => palabras.map((texto) => ({ texto, linea })));

  /** ¿Esta palabra del papel es la pieza? Las largas valen aunque vengan pegadas a otra; las cortas, enteras. */
  const esLaPieza = (palabra, pieza, corta) => (corta ? palabra === pieza : palabra.includes(pieza));

  const sinRotulos = (palabras, desde, hasta) =>
    palabras.slice(desde + 1, hasta).every((palabra) => esRelleno(palabra.texto));

  /** Posiciones de la pieza `k` a partir de `desde` que dejan las demás seguidas; `puestos` son las ya fijadas. */
  function colocar(palabras, piezas, cortas, puestos) {
    const k = puestos.length;
    if (k === piezas.length) return puestos;
    const desde = k === 0 ? 0 : puestos[k - 1] + 1;
    for (let i = desde; i < palabras.length; i += 1) {
      const sirve = esLaPieza(palabras[i].texto, piezas[k], cortas[k]);
      if (sirve && (k === 0 || sinRotulos(palabras, puestos[k - 1], i))) {
        const resto = colocar(palabras, piezas, cortas, [...puestos, i]);
        if (resto) return resto;
      }
    }
    return null;
  }

  /** ¿Hay una palabra con pinta de apellido pegada (en su renglón) antes o después del nombre? */
  function conExtras(palabras, primera, ultima) {
    const antes = palabras[primera - 1];
    const despues = palabras[ultima + 1];
    const mismoRenglon = (otra, de) => otra && otra.linea === palabras[de].linea;
    return (
      (mismoRenglon(antes, primera) && pareceApellido(antes.texto)) ||
      (mismoRenglon(despues, ultima) && pareceApellido(despues.texto))
    );
  }

  /** ¿Aparece el nombre seguido, en alguno de los órdenes? */
  function estaSeguido(renglones, ordenes, minLargas) {
    const palabras = palabrasConLinea(renglones);
    return ordenes.some((piezas) => {
      const cortas = piezas.map((pieza) => pieza.length < minLargas);
      const puestos = colocar(palabras, piezas, cortas, []);
      return Boolean(puestos) && !conExtras(palabras, puestos[0], puestos[puestos.length - 1]);
    });
  }

  /** ¿Están las piezas, una tras otra y en ese orden, entre las palabras del papel? Aunque haya otras en medio. */
  function enOrden(palabras, piezas, minLargas) {
    let desde = 0;
    for (const pieza of piezas) {
      const corta = pieza.length < minLargas;
      const indice = palabras.findIndex((palabra, i) => i >= desde && esLaPieza(palabra, pieza, corta));
      if (indice < 0) return false;
      desde = indice + 1;
    }
    return true;
  }

  raiz.App.cotejoOrden = { estaSeguido, enOrden, esRelleno };
})(typeof window !== 'undefined' ? window : globalThis);
