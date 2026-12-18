/**
 * App.clasificadorRotulos — rótulos que delatan el papel aunque el resto esté mal leído: el volante del padrón en
 * catalán («Padró Municipal», «Dades de l'habitatge») y el papel del banco que dice «extracto de cuenta» o
 * «titularidad de cuenta» aunque su IBAN no se lea. Se mira el texto reducido a letras, sin espacios, signos ni
 * acentos: lo que el OCR cambia («Padró» → «Padr�») no cuenta. Funciones puras.
 */
(function (raiz) {
  'use strict';

  const { clave } = raiz.Kit.texto;

  const NO_LETRAS = /[^a-z]/g;
  // «Padró Municipal» o «Padron Municipal»: tras «padr» cabe una letra mal leída o ninguna.
  const PADRON = /padr[a-z]{0,2}municipal/;
  const CABECERAS_DEL_VOLANTE = [
    'dadesdelhabitatge',
    'datosdelavivienda',
    'datosdelhabitante',
    'dadesdelhabitant',
  ];
  const CABECERAS_PARA_VOLANTE = 2; // las dos cabeceras de la rejilla del volante
  const TITULOS_DE_BANCO = [
    'extractodecuenta',
    'extractodecuentas',
    'extractedecompte',
    'titularidaddecuenta',
    'titularitatdecompte',
    'certificadobancario',
    'certificatbancari',
  ];

  const soloLetras = (texto) => clave(texto).replace(NO_LETRAS, '');

  /** «Padró Municipal», o las dos cabeceras de la rejilla del volante («Dades de l'habitatge» y «Dades de l'habitant»). */
  function esPadron(texto) {
    const letras = soloLetras(texto);
    return (
      PADRON.test(letras) ||
      CABECERAS_DEL_VOLANTE.filter((cabecera) => letras.includes(cabecera)).length >= CABECERAS_PARA_VOLANTE
    );
  }

  /** «Extracto de cuenta», «certificado de titularidad de cuenta» y su forma catalana: el papel es del banco. */
  function esDelBanco(texto) {
    const letras = soloLetras(texto);
    return TITULOS_DE_BANCO.some((titulo) => letras.includes(titulo));
  }

  raiz.App.clasificadorRotulos = { esPadron, esDelBanco };
})(typeof window !== 'undefined' ? window : globalThis);
