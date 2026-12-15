// Service worker mínimo: deja la app abrirse sin conexión.
// Cambia VERSION cuando quieras forzar que los móviles descarguen todo de nuevo.
const VERSION = 'fichas-demo-4'
const BASE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(BASE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    // la página: red primero (para ver cambios); sin red, la copia guardada
    // solo se guardan respuestas buenas: nunca la pantalla de contraseña
    e.respondWith(
      fetch(request)
        .then((r) => {
          if (r.ok) {
            const c = r.clone()
            caches.open(VERSION).then((x) => x.put('./', c))
          }
          return r
        })
        .catch(() => caches.match('./')),
    )
    return
  }
  // el resto (JS, CSS, iconos con nombre único): copia guardada primero
  e.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((r) => {
          if (r.ok) {
            const c = r.clone()
            caches.open(VERSION).then((x) => x.put(request, c))
          }
          return r
        }),
    ),
  )
})
