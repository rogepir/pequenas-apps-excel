import { useMemo, useState } from 'react'
import { norm, ORDEN_TIPO } from './util.js'
import { Siguiente } from './iconos.jsx'

// Siglas del centro ("Residencia Los Almendros" → "RL"); el color sale del id, así que no cambia nunca.
const siglas = (nombre) =>
  nombre
    .split(/[\s-]+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
const colorDe = (id) => ORDEN_TIPO[[...id].reduce((s, ch) => s + ch.charCodeAt(0), 0) % ORDEN_TIPO.length]

export default function CentroSelector({ centros, actual, onElegir, onCancelar }) {
  const [q, setQ] = useState('')

  const lista = useMemo(() => {
    const f = norm(q.trim())
    return (
      centros
        .filter((c) => norm(c.nombre).includes(f))
        // primero los que tienen fichas, luego por orden alfabético
        .sort((a, b) => Number(b.tieneFichas) - Number(a.tieneFichas) || a.nombre.localeCompare(b.nombre, 'es'))
    )
  }, [centros, q])

  return (
    <section className="selector" aria-label="Elegir centro">
      <div className="hero">
        <h1>¿En qué centro trabajas?</h1>
        <p>Verás las fichas de tu centro. Podrás cambiarlo cuando quieras.</p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar centro…"
          aria-label="Buscar centro"
          autoFocus
        />
      </div>
      <ul>
        {lista.map((c) => (
          <li key={c.id}>
            <button
              className={'centro-fila' + (c.id === actual ? ' activo' : '')}
              data-tipo={c.tieneFichas ? colorDe(c.id) : undefined}
              onClick={() => onElegir(c.id)}
            >
              <span className="siglas" aria-hidden="true">
                {siglas(c.nombre)}
              </span>
              <span className="txt">
                <span className="nombre">{c.nombre}</span>
                <span className={c.tieneFichas ? 'con' : 'sin'}>
                  {c.tieneFichas ? 'Con fichas' : 'Sin fichas cargadas'}
                </span>
              </span>
              {c.id === actual ? <span className="tu">Tu centro</span> : <Siguiente size={22} />}
            </button>
          </li>
        ))}
        {lista.length === 0 && <li className="vacio">Ningún centro coincide.</li>}
      </ul>
      {onCancelar && (
        <div className="pie-selector">
          <button className="cancelar" onClick={onCancelar}>
            Volver
          </button>
        </div>
      )}
    </section>
  )
}
