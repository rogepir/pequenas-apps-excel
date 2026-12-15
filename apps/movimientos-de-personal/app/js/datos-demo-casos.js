/**
 * Los casos de «Probar con documentos de demo» (sin las imágenes, que están en
 * lib/demo/datos-demo-documentos.js y se cargan al pulsar el botón). GENERADO por
 * herramientas/generar_documentos.py: no se edita.
 */
(function (raiz) {
  'use strict';

  raiz.App = raiz.App || {};
  raiz.App.casosDemo = Object.freeze([
    {
      caso: 'caso-1-limpio',
      descripcion: 'DNI, fotos limpias (como un escaneo).',
    },
    {
      caso: 'caso-2-torcido',
      descripcion: 'Tarjeta de residencia con NIE, fotos sobre una mesa giradas entre 7° y 12°.',
    },
    {
      caso: 'caso-3-reves',
      descripcion: 'DNI con el anverso y el certificado del banco del revés (180°).',
    },
    {
      caso: 'caso-4-oscuro-comprimido',
      descripcion: 'Pasaporte oscuro y certificados muy comprimidos, como los que se mandan desde el móvil.',
    },
    {
      caso: 'caso-5-pasaporte-caducado',
      descripcion: 'Pasaporte caducado: la app debe avisar en rojo.',
    },
    {
      caso: 'caso-6-permiso-nomina',
      descripcion: 'Permiso de conducción, nómina y captura de la app del banco.',
    },
    {
      caso: 'caso-7-resguardo',
      descripcion: 'Resguardo de extranjería, certificado del banco con BIC y Seguridad Social.',
    },
    {
      caso: 'caso-8-certificado-ue-pdf',
      descripcion: 'Certificado de ciudadano de la UE y un PDF escaneado de 2 páginas.',
    },
  ]);
})(typeof window !== 'undefined' ? window : globalThis);
