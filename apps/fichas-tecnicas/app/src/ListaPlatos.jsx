import { useMemo, useState } from 'react'
import { norm, ORDEN_TIPO } from './util.js'
import { SIN_FILTROS, contarActivos, pasa } from './filtros.js'
import Filtros from './Filtros.jsx'
import { Cubiertos, Siguiente } from './iconos.jsx'

// Para dos fichas del mismo centro con el mismo nombre: el ingrediente más pesado que la otra no lleva.
function distintivo(f, mismas) {
  const otros = new Set(mismas.filter((x) => x !== f).flatMap((x) => x.ingredientes.map((i) => i.codigo)))
  const propio = f.ingredientes
    .filter((i) => !otros.has(i.codigo) && typeof i.bruto === 'number')
    .sort((a, b) => b.bruto - a.bruto)[0]
  return propio?.nombre ?? null
}

// Prepara una vez las fichas del centro y el texto donde se busca.
function fichasDelCentro(fichas, centroId) {
  const del = fichas.filter((f) => f.centros.includes(centroId))
  const porNombre = {}
  for (const f of del) (porNombre[norm(f.nombre) + '|' + f.tipo] ??= []).push(f)
  return del
    .map((f) => {
      const mismas = porNombre[norm(f.nombre) + '|' + f.tipo]
      return { f, nombreN: norm(f.nombre), distintivo: mismas.length > 1 ? distintivo(f, mismas) : null }
    })
    .sort(
      (a, b) =>
        ORDEN_TIPO.indexOf(a.f.tipo) - ORDEN_TIPO.indexOf(b.f.tipo) || a.f.nombre.localeCompare(b.f.nombre, 'es'),
    )
}

// Todas las palabras escritas deben aparecer en el nombre o en algún ingrediente.
function buscar({ f, nombreN }, palabras) {
  if (palabras.length === 0) return { ok: true }
  const ings = f.ingredientes.map((i) => ({ nombre: i.nombre, n: norm(i.nombre) }))
  let porIngrediente = null
  for (const w of palabras) {
    if (nombreN.includes(w)) continue
    const i = ings.find((x) => x.n.includes(w))
    if (!i) return { ok: false }
    porIngrediente ??= i.nombre
  }
  return { ok: true, porIngrediente }
}

export default function ListaPlatos({ fichas, centroId, abiertoId, onAbrir }) {
  const [q, setQ] = useState('')
  const [f, setF] = useState(SIN_FILTROS)
  const [abierto, setAbierto] = useState(false)
  const todos = useMemo(() => fichasDelCentro(fichas, centroId), [fichas, centroId])
  const tipos = ORDEN_TIPO.filter((t) => todos.some((p) => p.f.tipo === t))
  const palabras = norm(q).split(/\s+/).filter(Boolean)

  const porTexto = todos.map((p) => ({ p, r: buscar(p, palabras) })).filter((x) => x.r.ok)
  const resultado = porTexto.filter((x) => pasa(x.p.f, f))
  // fichas que se verían si no hubiera dudas: se avisa de cuántas se quedan fuera por eso
  const porDuda = porTexto.filter((x) => !pasa(x.p.f, f) && pasa(x.p.f, f, false)).length
  const buscando = palabras.length > 0 || contarActivos(f) > 0

  return (
    <main className="lista">
      <div className="buscador">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Busca un plato o un ingrediente"
          aria-label="Buscar plato o ingrediente"
        />
      </div>
      <Filtros f={f} setF={setF} tipos={tipos} abierto={abierto} setAbierto={setAbierto} />
      <p className="contador" aria-live="polite">
        {buscando ? `${resultado.length} de ${todos.length} platos` : `${todos.length} platos`}
      </p>
      {porDuda > 0 && (
        <p className="duda">{porDuda} ficha(s) no se muestran porque el Excel no confirma que cumplan el filtro.</p>
      )}
      <ul>
        {resultado.map(({ p, r }) => (
          <li key={p.f.id}>
            <button
              className={'plato' + (p.f.id === abiertoId ? ' sel' : '')}
              data-tipo={p.f.tipo}
              onClick={() => onAbrir(p.f.id)}
            >
              <span className="loseta">
                <Cubiertos size={24} />
              </span>
              <span className="txt">
                <span className="nombre">{p.f.nombre}</span>
                <span className="linea">
                  <span className="tipo">{p.f.tipo}</span>
                </span>
                {p.distintivo && <span className="coincide">Con: {p.distintivo}</span>}
                {r.porIngrediente && <span className="coincide">Lleva: {r.porIngrediente}</span>}
              </span>
              <Siguiente size={22} />
            </button>
          </li>
        ))}
        {resultado.length === 0 && <li className="vacio">Ningún plato coincide con la búsqueda y los filtros.</li>}
      </ul>
    </main>
  )
}
