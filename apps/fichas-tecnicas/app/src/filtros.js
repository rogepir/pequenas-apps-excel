export const SIN_FILTROS = { tipo: null, gluten: 'todos', lactosa: false, huevo: false, pescado: false, texturas: [] }

export const contarActivos = (f) =>
  Number(f.tipo !== null) +
  Number(f.gluten !== 'todos') +
  Number(f.lactosa) +
  Number(f.huevo) +
  Number(f.pescado) +
  f.texturas.length

// v = versión de un plato (con los campos que calcula el script: gluten, lactosa, huevo, pescadoMarisco, texturas).
// estricto=true: "sin" solo si el Excel lo confirma; las fichas con duda NO pasan.
// estricto=false: se usa solo para contar cuántas fichas se quedan fuera por duda.
export function pasa(v, f, estricto = true) {
  const sin = (estado) => (estricto ? estado === 'sin' : estado !== 'con')
  if (f.tipo !== null && v.tipo !== f.tipo) return false
  if (f.gluten === 'sin' && !sin(v.gluten)) return false
  if (f.gluten === 'con' && v.gluten !== 'con') return false
  if (f.lactosa && !sin(v.lactosa)) return false
  if (f.huevo && !sin(v.huevo)) return false
  if (f.pescado && !sin(v.pescadoMarisco)) return false
  return f.texturas.every((t) => v.texturas.includes(t))
}
