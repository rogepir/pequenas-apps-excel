// Puerta de la app: sin la contraseña no se sirve ningún archivo con datos.
// La contraseña es un secreto de Cloudflare (CLAVE_ACCESO); cambiarla cierra todas las sesiones abiertas.
// La cookie no lleva la contraseña ni nada derivado solo de ella: es «caduca.azar.firma», firmada con HMAC-SHA256
// usando la contraseña como clave. Caduca sola a los DIAS días y no se puede fabricar sin conocer el secreto.
// Cada intento fallido espera ESPERA_MS antes de responder, para frenar a quien pruebe contraseñas a ciegas.
// Para un límite de intentos de verdad, añade una regla de Rate Limiting en Cloudflare para la ruta /entrar.
const DIAS = 30
const ESPERA_MS = 1000
const LIBRES = new Set(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/robots.txt']) // sin datos; el navegador los pide sin cookie
const COOKIE = /(?:^|;\s*)acceso=(\d{10,13}\.[0-9a-f]{32}\.[0-9a-f]{64})/

const texto = new TextEncoder()
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

const llave = (secreto) =>
  crypto.subtle.importKey('raw', texto.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

const firmar = async (secreto, mensaje) =>
  hex(await crypto.subtle.sign('HMAC', await llave(secreto), texto.encode(mensaje)))

// Compara sin cortar en la primera diferencia, para no dar pistas por el tiempo de respuesta.
function iguales(a, b) {
  if (a.length !== b.length) return false
  let dif = 0
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return dif === 0
}

// La contraseña escrita se compara firmando las dos con la misma llave: misma longitud y sin atajos.
const claveBuena = async (secreto, escrita) =>
  iguales(await firmar(secreto, 'clave:' + escrita), await firmar(secreto, 'clave:' + secreto))

async function nuevaSesion(secreto, ahora) {
  const azar = hex(crypto.getRandomValues(new Uint8Array(16)))
  const caduca = ahora + DIAS * 86400 * 1000
  return `${caduca}.${azar}.${await firmar(secreto, `sesion:${caduca}.${azar}`)}`
}

async function sesionValida(secreto, valor, ahora) {
  if (!valor) return false
  const [caduca, azar, firma] = valor.split('.')
  if (Number(caduca) <= ahora) return false
  return iguales(firma, await firmar(secreto, `sesion:${caduca}.${azar}`))
}

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms))

const pagina = (error) =>
  new Response(
    `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Fichas técnicas</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:16px;box-sizing:border-box;background:#f6f4ef;color:#1f2933;font:16px system-ui,sans-serif}
form{width:100%;max-width:360px;background:#fff;padding:24px;border-radius:12px;box-sizing:border-box;box-shadow:0 1px 4px #0002}
h1{margin:0 0 16px;font-size:22px}label{display:block;margin-bottom:6px;font-weight:600}
input,button{width:100%;box-sizing:border-box;padding:12px;font-size:16px;border-radius:8px}
input{border:1px solid #8a94a0}button{margin-top:12px;border:0;background:#1f2933;color:#fff;font-weight:700;cursor:pointer}
p{margin:12px 0 0;color:#b42318;font-weight:600}
</style></head><body><form method="post" action="/entrar"><h1>Fichas técnicas</h1>
<label for="clave">Contraseña</label><input id="clave" name="clave" type="password" autocomplete="current-password" required autofocus>
${error ? '<p role="alert">Contraseña incorrecta.</p>' : ''}<button>Entrar</button></form></body></html>`,
    {
      status: 401,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  )

export default {
  async fetch(request, env) {
    if (!env.CLAVE_ACCESO) return new Response('Acceso sin configurar', { status: 503 }) // sin secreto, cerrado
    const { pathname } = new URL(request.url)
    if (LIBRES.has(pathname)) return env.ASSETS.fetch(request)

    const ahora = Date.now()
    if (pathname === '/entrar' && request.method === 'POST') {
      const datos = await request.formData().catch(() => null)
      if (!(await claveBuena(env.CLAVE_ACCESO, String(datos?.get('clave') ?? '')))) {
        await esperar(env.ESPERA_MS ?? ESPERA_MS)
        return pagina(true)
      }
      return new Response(null, {
        status: 303,
        headers: {
          Location: '/',
          'Cache-Control': 'no-store',
          'Set-Cookie': `acceso=${await nuevaSesion(env.CLAVE_ACCESO, ahora)}; Max-Age=${DIAS * 86400}; Path=/; HttpOnly; Secure; SameSite=Lax`,
        },
      })
    }
    const cookie = request.headers.get('Cookie')?.match(COOKIE)?.[1]
    return (await sesionValida(env.CLAVE_ACCESO, cookie, ahora)) ? env.ASSETS.fetch(request) : pagina(false)
  },
}
