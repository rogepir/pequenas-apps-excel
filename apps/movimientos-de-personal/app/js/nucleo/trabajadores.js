/**
 * App.trabajadores — la colección de trabajadores guardados (M-11, M-12). Funciones puras: reciben la
 * colección y devuelven una nueva; guardarla (cifrada) es cosa de App.almacenCifrado.
 *
 * Colección: { [dni normalizado]: { datos: {14 campos como texto}, ultimoUso: 'aaaa-mm-dd' } }.
 * Solo se guarda lo mínimo: nunca IBAN ni domicilio.
 */
(function (raiz) {
  'use strict';

  const { ESTADO, DIAS_GUARDADO } = raiz.App.constantes;
  const { fechas, validacion, campos } = raiz.App;

  /** Los 14 datos que se guardan; la clave (el DNI/NIE) va aparte. */
  const CAMPOS_GUARDADOS = [
    'apellidos',
    'nombre',
    'caducidad',
    'nacimiento',
    'sexo',
    'nacionalidad',
    'cp',
    'poblacion',
    'provincia',
    'telefono',
    'correo',
    'nuss',
    'estudios',
    'estadoCivil',
  ];

  const { fechaIso, clave: claveDeTexto } = raiz.Kit.texto;

  const vacia = () => ({});

  /** Texto normalizado de cada uno de los 14 campos ('' si no se ha escrito nada). */
  function datosGuardables(valores, hoy) {
    const entorno = { hoy, provincia: valores.provincia ?? '' };
    return Object.fromEntries(
      CAMPOS_GUARDADOS.map((clave) => [
        clave,
        validacion.evaluar(campos.CAMPOS[clave], valores[clave] ?? '', entorno).valor,
      ]),
    );
  }

  /** Última escritura gana, pero un campo vacío nunca borra un dato que ya estaba guardado. */
  function fusionar(antiguos, nuevos) {
    const resultado = { ...antiguos };
    for (const [clave, valor] of Object.entries(nuevos)) {
      if (valor !== '') resultado[clave] = valor;
    }
    return resultado;
  }

  /**
   * Guarda (o actualiza) un trabajador. Solo se guarda con un DNI/NIE válido, porque es la clave.
   * Devuelve { coleccion, dni } o { error }.
   */
  function guardar(coleccion, valores, hoy) {
    const documento = raiz.App.identificadores.documento(valores.dni ?? '');
    if (documento.estado !== ESTADO.VALIDO) {
      return { error: 'Para guardar a un trabajador hace falta un DNI/NIE válido.' };
    }
    const anteriores = coleccion[documento.valor]?.datos ?? {};
    const datos = fusionar(anteriores, datosGuardables(valores, hoy));
    const registro = { datos, ultimoUso: fechaIso(hoy) };
    return { coleccion: { ...coleccion, [documento.valor]: registro }, dni: documento.valor };
  }

  /** Apunta que hoy se ha usado este trabajador (para que no caduque). */
  function usar(coleccion, dni, hoy) {
    if (!coleccion[dni]) return coleccion;
    return { ...coleccion, [dni]: { ...coleccion[dni], ultimoUso: fechaIso(hoy) } };
  }

  function quitar(coleccion, dni) {
    return Object.fromEntries(Object.entries(coleccion).filter(([clave]) => clave !== dni));
  }

  /** M-12: borra los trabajadores que llevan 120 días o más sin usarse (o con una fecha de uso ilegible). */
  function purgar(coleccion, hoy) {
    const vigentes = Object.entries(coleccion).filter(([, registro]) => {
      const dias = fechas.diasDesdeIso(registro.ultimoUso, hoy);
      return dias !== null && dias < DIAS_GUARDADO;
    });
    return {
      coleccion: Object.fromEntries(vigentes),
      borrados: Object.keys(coleccion).length - vigentes.length,
    };
  }

  /** Lista plana ordenada por apellidos y nombre: { dni, ultimoUso, …14 campos }. */
  function lista(coleccion) {
    return Object.entries(coleccion)
      .map(([dni, registro]) => ({ dni, ultimoUso: registro.ultimoUso, ...registro.datos }))
      .sort((a, b) => `${a.apellidos} ${a.nombre}`.localeCompare(`${b.apellidos} ${b.nombre}`, 'es'));
  }

  /** Los que contienen el texto buscado en nombre, apellidos o DNI (sin acentos ni mayúsculas). */
  function buscar(trabajadores, texto) {
    const buscado = claveDeTexto(texto);
    if (buscado === '') return trabajadores;
    return trabajadores.filter((t) => claveDeTexto(`${t.nombre} ${t.apellidos} ${t.dni}`).includes(buscado));
  }

  /** Valores listos para rellenar un formulario con un trabajador guardado. */
  function paraFormulario(coleccion, dni) {
    return coleccion[dni] ? { dni, ...coleccion[dni].datos } : null;
  }

  raiz.App.trabajadores = {
    CAMPOS_GUARDADOS,
    vacia,
    guardar,
    usar,
    quitar,
    purgar,
    lista,
    buscar,
    paraFormulario,
  };
})(typeof window !== 'undefined' ? window : globalThis);
