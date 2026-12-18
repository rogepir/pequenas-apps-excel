/**
 * App.anversoPosicion — lo que el anverso del DNI o la TIE lleva impreso, leído emparejando cada rótulo con el valor
 * que tiene justo debajo POR POSICIÓN (App.rotuloValor): validez, nacimiento, sexo y nacionalidad, y el rótulo único
 * «APELLIDOS Nombres» de la TIE (el último renglón es el nombre, no un apellido más). Por orden de líneas se pierden:
 * una fecha pegada al número de soporte o dos rótulos en la misma línea. Nada de esto lleva dígito de control; quien
 * lo use debe dejarlo en ámbar salvo que la banda MRZ diga lo mismo. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { rotuloValor, pasaporteRotulos, paises } = raiz.App;
  const { plano, valorDebajo, estaDebajo } = rotuloValor;
  const { TIPO } = pasaporteRotulos;
  const { clave } = raiz.Kit.texto;

  const PARECIDO_DE_VALIDEZ = 0.88; // «NACIMIENTO» se parece a «VENCIMIENTO»: un rótulo de validez tiene que ser casi exacto
  const ROTULO_UNICO = /^APELLIDOS.{0,3}NOMBRE/;
  const NOMBRE_IMPRESO = /^[A-ZÑ][A-ZÑ '.-]{1,40}$/;
  const ROTULOS_DEL_ANVERSO = [
    'APELLIDOS',
    'NOMBRE',
    'SEXO',
    'NACIONALIDAD',
    'NACIMIENTO',
    'EMISION',
    'VALIDEZ',
    'SOPORTE',
  ];
  const MAX_RENGLONES_DE_NOMBRE = 3;
  const MIN_RENGLONES_PARA_REPARTIR = 2;
  const LARGO_CODIGO = 3;

  /** «VALIDEZ» en el DNI y la TIE; la tarjeta de la UE lo dice en inglés («DATE OF EXPIRY») o «CADUCIDAD». */
  function esRotuloDeValidez(texto) {
    const llano = plano(texto);
    if (llano.includes('VALIDEZ') || llano.includes('VALIDESA')) return true;
    const { tipo, puntos } = pasaporteRotulos.rotulo(llano);
    return tipo === TIPO.VENCIMIENTO && puntos >= PARECIDO_DE_VALIDEZ;
  }

  const esRotuloDeNacimiento = (texto) => {
    const llano = plano(texto);
    return llano.includes('NACIMIENTO') || llano.endsWith('NAC') || llano.includes('NACNAIX');
  };
  const esRotuloDeSexo = (texto) => plano(texto).startsWith('SEX');
  const esRotuloDeNacionalidad = (texto) => /NACIONALIDAD|NACIONALITAT|NATIONALITY/.test(plano(texto));

  const leerSexo = (texto) => (['M', 'F'].includes(plano(texto)) ? plano(texto) : null);

  /** Un código de país conocido, tal cual y de tres letras, o el nombre del país impreso; si no, null. */
  function leerPais(texto) {
    const llano = plano(texto);
    if (llano.length !== LARGO_CODIGO) return raiz.App.paisesNombres.codigo(texto) || null;
    const pais = paises.reparar(llano);
    return pais.conocido && !pais.reparado ? pais.codigo : null;
  }

  const comoRotulo = (esRotulo) => (caja) => esRotulo(caja.texto);

  // --- El rótulo único de la TIE ------------------------------------------------------------------

  const esNombreImpreso = (texto) => {
    const limpio = clave(texto).toUpperCase();
    return (
      NOMBRE_IMPRESO.test(limpio) && !ROTULOS_DEL_ANVERSO.some((rotulo) => plano(limpio).includes(rotulo))
    );
  };

  /** Los renglones de nombre seguidos bajo un rótulo, de arriba abajo, hasta el primero que no es un nombre. */
  function renglonesDeNombre(cajas, rotulo) {
    const renglones = [];
    let actual = rotulo;
    while (renglones.length < MAX_RENGLONES_DE_NOMBRE) {
      const debajo = cajas.filter((c) => estaDebajo(actual, c)).sort((a, b) => a.centroY - b.centroY)[0];
      if (!debajo || !esNombreImpreso(debajo.texto)) break;
      renglones.push(debajo.texto.trim().replace(/\s+/g, ' '));
      actual = debajo;
    }
    return renglones;
  }

  /**
   * Apellidos y nombre del rótulo único «APELLIDOS Nombres»: { apellidos, nombre } con el texto de los renglones, o
   * null si hay también un rótulo «NOMBRE» aparte (entonces cada uno va bajo el suyo) o no hay al menos dos renglones.
   */
  function nombresDeRotuloUnico(cajas) {
    const rotulo = cajas.find((caja) => ROTULO_UNICO.test(plano(caja.texto)));
    const aparte = cajas.some((caja) => caja !== rotulo && plano(caja.texto).startsWith('NOMBRE'));
    if (!rotulo || aparte) return null;
    const renglones = renglonesDeNombre(cajas, rotulo);
    if (renglones.length < MIN_RENGLONES_PARA_REPARTIR) return null;
    return { apellidos: renglones.slice(0, -1).join(' '), nombre: renglones[renglones.length - 1] };
  }

  /**
   * Lo que lleva impreso el anverso bajo sus rótulos: { validez, nacimiento, sexo, nacionalidad } (null si no se lee) y,
   * con el rótulo único de la TIE, { nombres: { apellidos, nombre } }.
   */
  function leer(cajas) {
    const debajo = (esRotulo, lee) => valorDebajo(cajas, comoRotulo(esRotulo), lee);
    return {
      validez: debajo(esRotuloDeValidez, rotuloValor.fecha),
      nacimiento: debajo(esRotuloDeNacimiento, rotuloValor.fecha),
      sexo: debajo(esRotuloDeSexo, leerSexo),
      nacionalidad: debajo(esRotuloDeNacionalidad, leerPais),
      nombres: nombresDeRotuloUnico(cajas),
    };
  }

  raiz.App.anversoPosicion = { leer, esRotuloDeNacimiento, esRotuloDeValidez };
})(typeof window !== 'undefined' ? window : globalThis);
