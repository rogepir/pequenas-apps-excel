// node app/src/personas.test.mjs
import assert from 'node:assert/strict'
import { entero, peso, escalar, MAX_PERSONAS } from './personas.js'

assert.equal(entero('10'), 10)
assert.equal(entero(' 7 '), 7)
assert.equal(entero('3,9'), null) // la coma española no es número para JS: se rechaza en vez de adivinar
assert.equal(entero('3.9'), 3)
for (const malo of ['', '0', '-4', 'abc', null, undefined]) assert.equal(entero(malo), null, String(malo))
assert.equal(entero('99999'), MAX_PERSONAS)

// ejemplo de cocina: 1 persona = 100 g macarrones, 30 g tomate, 10 g carne, 5 g cebolla; para 10, todo x10
const racion = { macarrones: 100, tomate: 30, carne: 10, cebolla: 5 }
const para10 = Object.fromEntries(Object.entries(racion).map(([k, g]) => [k, escalar(g, 10)]))
assert.deepEqual(para10, { macarrones: 1000, tomate: 300, carne: 100, cebolla: 50 })
assert.equal(peso(para10.macarrones), '1 kg')
assert.equal(peso(para10.tomate), '300 g')
assert.equal(peso(escalar(0.05, 10)), '0,5 g') // laurel: 0,05 g por ración
assert.equal(peso(escalar(136.36, 25)), '3,41 kg')
assert.equal(peso(999.99), '999,99 g')
assert.equal(peso(1000), '1 kg')
assert.equal(peso(1250), '1,25 kg')
assert.equal(escalar(null, 10), null)
assert.equal(peso(null), '—')
console.log('OK: pruebas de personas superadas')
