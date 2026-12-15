export const MAX_PERSONAS = 9999

// Texto escrito -> número entero de personas (1 a 9999), o null si no vale (vacío, 0, letras, negativo).
export function entero(texto) {
  const n = Math.floor(Number(texto))
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_PERSONAS) : null
}

// Gramos -> «312,5 g» o, desde 1.000 g, «1,25 kg». Sin dato -> «—».
export function peso(g) {
  if (typeof g !== 'number') return '—'
  const fmt = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 })
  return g >= 1000 ? `${fmt(g / 1000)} kg` : `${fmt(g)} g`
}

// Cantidad por ración x número de personas (el redondeo se hace solo al mostrar).
export const escalar = (g, personas) => (typeof g === 'number' ? g * personas : null)
