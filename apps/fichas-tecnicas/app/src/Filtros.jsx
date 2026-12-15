import { SIN_FILTROS, contarActivos } from './filtros.js'
import { Abajo } from './iconos.jsx'

const Chip = ({ activo, onClick, tipo, children }) => (
  <button
    type="button"
    className={'chip' + (activo ? ' on' : '')}
    data-tipo={tipo}
    aria-pressed={activo}
    onClick={onClick}
  >
    {children}
  </button>
)

export default function Filtros({ f, setF, tipos, abierto, setAbierto }) {
  const n = contarActivos(f)
  const nPanel = n - Number(f.tipo !== null) // el tipo ya se ve en la fila de chips
  const cambiar = (c) => setF({ ...f, ...c })
  const textura = (t) =>
    cambiar({ texturas: f.texturas.includes(t) ? f.texturas.filter((x) => x !== t) : [...f.texturas, t] })

  return (
    <section className="filtros">
      <div className="filtros-cab">
        <button type="button" className="abrir" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
          Filtros{nPanel > 0 && <span className="num">{nPanel}</span>}
          <Abajo size={18} />
        </button>
        <Chip activo={f.tipo === null} onClick={() => cambiar({ tipo: null })}>
          Todos
        </Chip>
        {tipos.map((t) => (
          <Chip key={t} tipo={t} activo={f.tipo === t} onClick={() => cambiar({ tipo: t })}>
            {t}
          </Chip>
        ))}
        {n > 0 && (
          <button type="button" className="limpiar" onClick={() => setF(SIN_FILTROS)}>
            Quitar filtros
          </button>
        )}
      </div>
      {abierto && (
        <div className="filtros-panel">
          <fieldset>
            <legend>Gluten</legend>
            <Chip activo={f.gluten === 'todos'} onClick={() => cambiar({ gluten: 'todos' })}>
              Todos
            </Chip>
            <Chip activo={f.gluten === 'sin'} onClick={() => cambiar({ gluten: 'sin' })}>
              Sin gluten
            </Chip>
            <Chip activo={f.gluten === 'con'} onClick={() => cambiar({ gluten: 'con' })}>
              Con gluten
            </Chip>
          </fieldset>
          <fieldset>
            <legend>Alérgenos</legend>
            <Chip activo={f.lactosa} onClick={() => cambiar({ lactosa: !f.lactosa })}>
              Sin lactosa
            </Chip>
            <Chip activo={f.huevo} onClick={() => cambiar({ huevo: !f.huevo })}>
              Sin huevo
            </Chip>
            <Chip activo={f.pescado} onClick={() => cambiar({ pescado: !f.pescado })}>
              Sin pescado ni marisco
            </Chip>
          </fieldset>
          <fieldset>
            <legend>Textura</legend>
            <Chip activo={f.texturas.includes('Fácil masticación')} onClick={() => textura('Fácil masticación')}>
              Fácil masticación
            </Chip>
            <Chip activo={f.texturas.includes('Triturado')} onClick={() => textura('Triturado')}>
              Triturado
            </Chip>
          </fieldset>
        </div>
      )}
    </section>
  )
}
