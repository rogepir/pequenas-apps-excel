// node worker/index.test.mjs
import assert from 'node:assert/strict'
import worker from './index.js'

const env = { CLAVE_ACCESO: 'demo', ESPERA_MS: 0, ASSETS: { fetch: async () => new Response('DATOS') } }
const pedir = (ruta, init, e = env) => worker.fetch(new Request('https://x.test' + ruta, init), e)
const entrar = (clave) => pedir('/entrar', { method: 'POST', body: new URLSearchParams({ clave }) })

// sin cookie: ni la página ni los datos
for (const ruta of ['/', '/assets/colegio-rio-claro.json', '/sw.js', '/entrar']) {
  const r = await pedir(ruta)
  assert.equal(r.status, 401, ruta)
  assert.ok(!(await r.text()).includes('DATOS'), ruta)
}
// lo que el navegador pide sin cookie sí sale
assert.equal((await pedir('/manifest.webmanifest')).status, 200)

// contraseña mala o vacía: no da cookie
for (const clave of ['mala', '']) {
  const r = await entrar(clave)
  assert.equal(r.status, 401)
  assert.equal(r.headers.get('Set-Cookie'), null)
}
assert.equal((await pedir('/entrar', { method: 'POST', body: 'x' })).status, 401) // cuerpo que no es un formulario

// contraseña buena: la cookie abre los datos; una cookie inventada, no
const ok = await entrar('demo')
assert.equal(ok.status, 303)
const cookie = ok.headers.get('Set-Cookie').split(';')[0]
assert.match(ok.headers.get('Set-Cookie'), /HttpOnly; Secure; SameSite=Lax/)
assert.equal(
  await (await pedir('/assets/colegio-rio-claro.json', { headers: { Cookie: 'otra=1; ' + cookie } })).text(),
  'DATOS',
)
assert.equal((await pedir('/', { headers: { Cookie: 'acceso=' + '0'.repeat(64) } })).status, 401)
// la cookie no es la contraseña ni un hash fijo de ella: dos entradas dan cookies distintas
const otra = (await entrar('demo')).headers.get('Set-Cookie').split(';')[0]
assert.notEqual(otra, cookie)
assert.ok(!cookie.includes('demo'))
// una cookie retocada, de otro secreto o caducada no abre nada
const [, valor] = cookie.split('=')
const [caduca, azar, firma] = valor.split('.')
const retocada = `${caduca}.${azar}.${(firma[0] === 'a' ? 'b' : 'a') + firma.slice(1)}`
assert.equal((await pedir('/', { headers: { Cookie: 'acceso=' + retocada } })).status, 401)
const alargada = `${Number(caduca) + 1}.${azar}.${firma}`
assert.equal((await pedir('/', { headers: { Cookie: 'acceso=' + alargada } })).status, 401)
assert.equal((await pedir('/', { headers: { Cookie: cookie } }, { ...env, CLAVE_ACCESO: 'otra' })).status, 401)
const futuro = Date.now
Date.now = () => Number(caduca) + 1
assert.equal((await pedir('/', { headers: { Cookie: cookie } })).status, 401)
Date.now = futuro

// sin secreto configurado: cerrado, también con contraseña vacía
assert.equal((await pedir('/', {}, { ASSETS: env.ASSETS })).status, 503)

console.log('OK')
