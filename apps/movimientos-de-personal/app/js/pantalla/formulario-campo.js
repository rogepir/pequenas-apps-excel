/**
 * App.pantalla.formularioCampo — un campo del formulario: lo que se ve (etiqueta con semáforo, la marca «leído del
 * documento», el control, la frase de estado y el origen del dato) y cómo se pinta según su estado. No sabe
 * nada de los demás campos: el formulario (App.pantalla.formulario) los crea y los comprueba.
 */
(function (raiz) {
  'use strict';

  const { crear } = raiz.Kit.pantalla;
  const { ESTADO } = raiz.App.constantes;
  const { especificacion, campos, validacion } = raiz.App;
  const { SEMAFORO } = validacion;
  const { crearOpcion } = raiz.App.pantalla.ayudas;

  const FORMATO_FECHA = 'dd/mm/aaaa';
  const FILAS_OBSERVACIONES = 3;
  const TIPOS_DE_FECHA = ['caducidad', 'nacimiento', 'fecha', 'fin'];
  const TECLADO = { jornada: 'decimal', dias: 'decimal', cp: 'numeric', telefono: 'tel', correo: 'email' };
  const TEXTO_SIN_TOCAR = { true: 'Obligatorio', false: 'Opcional' };
  const EN_REVISION = [SEMAFORO.AMBAR, SEMAFORO.ROJO];
  const MARCA_LEIDO = 'leído del documento';

  function crearSelector(definicion) {
    const selector = crear('select');
    selector.append(crearOpcion('', 'Elige…'));
    for (const opcion of campos.opciones(definicion.lista)) {
      selector.append(crearOpcion(opcion, opcion));
    }
    return selector;
  }

  function crearEntrada(definicion) {
    const entrada = definicion.multilinea ? crear('textarea') : crear('input');
    if (definicion.multilinea) entrada.rows = FILAS_OBSERVACIONES;
    else entrada.type = definicion.tipo === 'correo' ? 'email' : 'text';
    if (definicion.maximo) entrada.maxLength = definicion.maximo;
    if (TECLADO[definicion.tipo]) entrada.inputMode = TECLADO[definicion.tipo];
    if (TIPOS_DE_FECHA.includes(definicion.tipo)) entrada.placeholder = FORMATO_FECHA;
    return entrada;
  }

  /**
   * Un campo: etiqueta con su semáforo, el control y la frase de estado. La frase va fuera de la etiqueta
   * (que solo da el nombre del control) y se enlaza con aria-describedby.
   */
  function nuevo(prefijo, elemento) {
    const definicion = especificacion.definicion(elemento);
    const id = `${prefijo}-${elemento.clave}`;
    const control = definicion.tipo === 'lista' ? crearSelector(definicion) : crearEntrada(definicion);
    control.id = id;
    control.autocomplete = 'off';
    const texto = crear('span', 'campo-texto', definicion.etiqueta);
    const rotulo = crear('label', 'campo-rotulo');
    rotulo.htmlFor = id;
    const punto = crear('span', 'semaforo');
    punto.setAttribute('aria-hidden', 'true');
    const marca = crear('span', 'campo-leido oculto', MARCA_LEIDO);
    marca.id = `${id}-leido`;
    rotulo.append(punto, texto);
    const cabecera = crear('div', 'campo-cabecera'); // la marca va fuera de la etiqueta: no es parte del nombre
    cabecera.append(rotulo, marca);
    const estado = crear('small', 'campo-estado');
    estado.id = `${id}-estado`;
    control.setAttribute('aria-describedby', estado.id);
    const origen = crear('div', 'campo-origen oculto');
    const envoltura = crear('div', 'campo');
    envoltura.append(cabecera, control, estado, origen);
    return {
      clave: elemento.clave,
      definicion,
      control,
      envoltura,
      texto,
      estado,
      marca,
      origen,
      origenPintado: null,
      tocado: false,
      leido: null,
    };
  }

  /** El recorte de la foto y la frase de origen de un dato leído, o nada si ya no es «leído del documento». */
  function pintarOrigen(campo) {
    const dato = campo.leido?.origen ?? null;
    campo.origen.classList.toggle('oculto', !dato);
    if (campo.origenPintado === dato) return;
    campo.origenPintado = dato;
    campo.origen.replaceChildren(...(dato ? elementosDeOrigen(campo, dato) : []));
  }

  function elementosDeOrigen(campo, { texto, recorte, extra = [] }) {
    const hijos = [
      crear('small', 'campo-origen-texto', `Origen: ${texto}`),
      ...extra.map((frase) => crear('small', 'campo-origen-texto', frase)),
    ];
    if (recorte) {
      recorte.classList.add('campo-recorte');
      recorte.setAttribute('role', 'img');
      recorte.setAttribute(
        'aria-label',
        `Recorte de la foto de donde se leyó «${campo.definicion.etiqueta}»`,
      );
      hijos.unshift(recorte);
    }
    return hijos;
  }

  /**
   * Color y frase del semáforo de un campo. Un obligatorio que aún no se ha tocado no se pone en rojo; uno leído
   * de un documento con una nota (dato sin comprobar del todo) queda en ámbar, salvo que ya esté en rojo.
   */
  function pintar(campo, evaluado) {
    const sinTocar = !campo.tocado && evaluado.evaluado.estado === ESTADO.VACIO;
    const nota = campo.leido?.nota ?? '';
    let semaforo = sinTocar ? SEMAFORO.NEUTRO : evaluado.semaforo;
    if (nota && semaforo !== SEMAFORO.ROJO) semaforo = SEMAFORO.AMBAR;
    campo.envoltura.dataset.semaforo = semaforo;
    campo.marca.classList.toggle('oculto', !campo.leido);
    const descripciones = campo.leido ? [campo.estado.id, campo.marca.id] : [campo.estado.id];
    campo.control.setAttribute('aria-describedby', descripciones.join(' '));
    campo.estado.textContent = textoDeEstado(campo, evaluado, sinTocar, semaforo);
    campo.control.setAttribute('aria-invalid', String(EN_REVISION.includes(semaforo)));
    campo.control.setAttribute('aria-required', String(evaluado.requerido));
    pintarOrigen(campo);
  }

  function textoDeEstado(campo, evaluado, sinTocar, semaforo) {
    if (sinTocar) return TEXTO_SIN_TOCAR[evaluado.requerido];
    const frase = validacion.rotulo(evaluado.evaluado, evaluado.requerido);
    const nota = campo.leido?.nota;
    return nota && semaforo === SEMAFORO.AMBAR && !frase.startsWith('A revisar')
      ? `A revisar: ${nota}`
      : frase;
  }

  raiz.App.pantalla = raiz.App.pantalla || {};
  raiz.App.pantalla.formularioCampo = { nuevo, pintar };
})(typeof window !== 'undefined' ? window : globalThis);
