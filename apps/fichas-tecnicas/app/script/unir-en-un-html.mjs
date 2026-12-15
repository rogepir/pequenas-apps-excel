// Junta lo que sale de `vite build --mode archivo` (dist-archivo/) en una carpeta que se abre con doble clic:
// un index.html con un script y una hoja de estilos normales (no módulos) en lib/, donde queda también React.
// Uso: node script/unir-en-un-html.mjs [carpeta-de-salida]   (por defecto ../demo-web)
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const origen = resolve('dist-archivo')
const destino = resolve(process.argv[2] ?? '../demo-web')
let html = readFileSync(join(origen, 'index.html'), 'utf8')

const dentro = (ruta) => readFileSync(join(origen, ruta.replace(/^\.\//, '')), 'utf8')

mkdirSync(join(destino, 'lib'), { recursive: true })
let js = ''
let css = ''
html = html.replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>\s*/g, (_, ruta) => {
  js += dentro(ruta)
  return ''
})
html = html.replace(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>\s*/g, (_, ruta) => {
  css += dentro(ruta)
  return ''
})
// una hoja y un script normales (con file:// los módulos y los fetch no se pueden); el script va al final
// del body porque necesita que #root ya exista
html = html.replace(/\s*<\/head>/, '\n    <link rel="stylesheet" href="lib/fichas.css" />\n  </head>')
html = html.replace(/\s*<\/body>/, '\n    <script src="lib/fichas.js"></script>\n  </body>')

writeFileSync(join(destino, 'lib', 'fichas.js'), js)
writeFileSync(join(destino, 'lib', 'fichas.css'), css)
writeFileSync(join(destino, 'index.html'), html)
for (const f of readdirSync(origen)) {
  if (/\.(png|webmanifest)$/.test(f)) copyFileSync(join(origen, f), join(destino, f))
}
console.log(`index.html + lib/fichas.js (${(js.length / 1024).toFixed(0)} KB) + lib/fichas.css -> ${destino}`)
