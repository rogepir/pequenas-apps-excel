/**
 * App.campos — todos los datos que pide la app, una sola vez: etiqueta, tipo de comprobación y grupo.
 * Qué campos aparecen en cada pantalla y cuáles son obligatorios lo decide App.especificacion.
 * El orden de este objeto es el orden en que se pintan los campos.
 */
(function (raiz) {
  'use strict';

  const MAX_NOMBRE = 60;
  const MAX_DIRECCION = 120;
  const MAX_OBSERVACIONES = 400;
  const SI_NO = ['Sí', 'No'];
  /** Los dos motivos que se ven en la pantalla «Alta» (el resto son movimientos de la ronda). */
  const MOTIVOS_ALTA = ['Alta y baja', 'Alta sin fin'];

  /** `tipo` dice qué comprobación aplica App.validacion; `lista` es el nombre de una lista de App.datos. */
  const CAMPOS = {
    apellidos: { etiqueta: 'Apellidos', tipo: 'texto', grupo: 'trabajador', maximo: MAX_NOMBRE },
    nombre: { etiqueta: 'Nombre', tipo: 'texto', grupo: 'trabajador', maximo: MAX_NOMBRE },
    dni: { etiqueta: 'DNI / NIE', tipo: 'documento', grupo: 'trabajador' },
    caducidad: { etiqueta: 'Caducidad del documento', tipo: 'caducidad', grupo: 'trabajador' },
    nacimiento: { etiqueta: 'Fecha de nacimiento', tipo: 'nacimiento', grupo: 'trabajador' },
    sexo: { etiqueta: 'Sexo', tipo: 'lista', lista: 'sexos', grupo: 'trabajador' },
    nacionalidad: { etiqueta: 'Nacionalidad', tipo: 'texto', grupo: 'trabajador', maximo: MAX_NOMBRE },
    domicilio: { etiqueta: 'Domicilio', tipo: 'texto', grupo: 'trabajador', maximo: MAX_DIRECCION },
    cp: { etiqueta: 'Código postal', tipo: 'cp', grupo: 'trabajador' },
    poblacion: { etiqueta: 'Población', tipo: 'texto', grupo: 'trabajador', maximo: MAX_NOMBRE },
    provincia: { etiqueta: 'Provincia', tipo: 'lista', lista: 'provincias', grupo: 'trabajador' },
    telefono: { etiqueta: 'Teléfono', tipo: 'telefono', grupo: 'trabajador' },
    correo: { etiqueta: 'Correo electrónico', tipo: 'correo', grupo: 'trabajador' },
    nuss: { etiqueta: 'Nº Seguridad Social (NUSS)', tipo: 'nuss', grupo: 'trabajador' },
    iban: { etiqueta: 'IBAN', tipo: 'iban', grupo: 'trabajador' },
    estudios: { etiqueta: 'Estudios', tipo: 'lista', lista: 'estudios', grupo: 'trabajador' },
    estadoCivil: { etiqueta: 'Estado civil', tipo: 'lista', lista: 'estadosCiviles', grupo: 'trabajador' },
    motivo: { etiqueta: 'Motivo', tipo: 'lista', lista: 'motivos', grupo: 'contrato' },
    centro: { etiqueta: 'Centro', tipo: 'lista', lista: 'centros', grupo: 'contrato' },
    puesto: { etiqueta: 'Puesto / categoría', tipo: 'lista', lista: 'categorias', grupo: 'contrato' },
    tipoContrato: { etiqueta: 'Tipo de contrato', tipo: 'lista', lista: 'tiposContrato', grupo: 'contrato' },
    jornada: { etiqueta: 'Jornada (h/semana)', tipo: 'jornada', grupo: 'contrato' },
    inicio: { etiqueta: 'Fecha de inicio', tipo: 'fecha', grupo: 'contrato' },
    fin: { etiqueta: 'Fecha de fin', tipo: 'fin', grupo: 'contrato' },
    convenio: { etiqueta: 'Convenio', tipo: 'lista', lista: 'convenios', grupo: 'contrato' },
    motivoBaja: { etiqueta: 'Motivo de la baja', tipo: 'lista', lista: 'motivosBaja', grupo: 'contrato' },
    enIT: { etiqueta: 'Acaba en IT (baja médica)', tipo: 'lista', lista: 'sino', grupo: 'contrato' },
    vacaciones: { etiqueta: 'Días de vacaciones pendientes', tipo: 'dias', grupo: 'contrato' },
    certificado: {
      etiqueta: 'Certificado de delitos de naturaleza sexual',
      tipo: 'lista',
      lista: 'sino',
      grupo: 'contrato',
    },
    observaciones: {
      etiqueta: 'Observaciones',
      tipo: 'texto',
      grupo: 'contrato',
      maximo: MAX_OBSERVACIONES,
      multilinea: true,
    },
  };

  const GRUPOS = { trabajador: 'Datos del trabajador', contrato: 'Contrato' };

  /** Valores admitidos de una lista de App.datos (o «sino», «motivosAlta»), siempre como textos. */
  function opciones(lista) {
    if (lista === 'sino') return SI_NO;
    if (lista === 'motivosAlta') return MOTIVOS_ALTA;
    return raiz.App.datos[lista].map((elemento) =>
      typeof elemento === 'string' ? elemento : elemento.nombre,
    );
  }

  raiz.App.campos = { CAMPOS, GRUPOS, MOTIVOS_ALTA, opciones };
})(typeof window !== 'undefined' ? window : globalThis);
