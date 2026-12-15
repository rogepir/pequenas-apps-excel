// sin acentos ni mayúsculas, para que "rio" encuentre "RÍO"
export const norm = (t) => (t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const ORDEN_TIPO = ['Primero', 'Segundo', 'Guarnición', 'Postre', 'Otros']
