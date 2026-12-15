import { useEffect, useState } from 'react'
import base from './datos/base.json'
import CentroSelector from './CentroSelector.jsx'
import ListaPlatos from './ListaPlatos.jsx'
import Ficha from './Ficha.jsx'
import { Alerta, Pin, Abajo } from './iconos.jsx'

// Un archivo por centro, con nombre único (hash): se descarga solo el elegido y el service worker no lo deja viejo.
const archivos = import.meta.glob(['./datos/*.json', '!./datos/base.json'], { query: '?url', import: 'default' })

function useFichas(centroId, tieneFichas) {
  const [r, setR] = useState({ id: null, fichas: null })
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    if (!centroId || !tieneFichas) return
    let vivo = true
    archivos[`./datos/${centroId}.json`]()
      .then((url) => fetch(url))
      .then((res) => {
        if (!res.ok) throw new Error(res.status)
        return res.json()
      })
      .then((d) => vivo && setR({ id: centroId, fichas: d.fichas }))
      .catch(() => vivo && setR({ id: centroId, fichas: null }))
    return () => {
      vivo = false
    }
  }, [centroId, tieneFichas, intento])
  const listo = r.id === centroId
  return {
    fichas: listo ? r.fichas : null,
    cargando: Boolean(tieneFichas) && !listo,
    reintentar: () => {
      setR({ id: null, fichas: null })
      setIntento((n) => n + 1)
    },
  }
}

const CLAVE = 'fichas-demo:centro'
const leer = () => {
  try {
    return localStorage.getItem(CLAVE)
  } catch {
    return null
  }
}
const guardar = (id) => {
  try {
    localStorage.setItem(CLAVE, id)
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

export default function App() {
  const [centroId, setCentroId] = useState(() => {
    const id = leer()
    return base.centros.some((c) => c.id === id) ? id : null
  })
  const [eligiendo, setEligiendo] = useState(centroId === null)
  const [fichaId, setFichaId] = useState(null)
  const [personas, setPersonas] = useState(1) // se mantiene al pasar de una ficha a otra; al recargar vuelve a 1
  const centro = base.centros.find((c) => c.id === centroId)
  const { fichas, cargando, reintentar } = useFichas(centroId, centro?.tieneFichas)
  const ficha = fichas?.find((f) => f.id === fichaId)

  // el botón "atrás" del móvil cierra la ficha en vez de salir de la app
  useEffect(() => {
    const alAtras = () => setFichaId(null)
    window.addEventListener('popstate', alAtras)
    return () => window.removeEventListener('popstate', alAtras)
  }, [])

  const abrir = (id) => {
    history.pushState({ ficha: id }, '')
    setFichaId(id)
    window.scrollTo(0, 0)
  }
  const elegir = (id) => {
    setCentroId(id)
    guardar(id)
    setEligiendo(false)
    setFichaId(null)
  }

  return (
    <>
      <div className="top">
        <div className="aviso" role="note">
          <Alerta size={16} />
          {base.aviso}
        </div>
        <div className="tira" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className={'app' + (ficha ? ' con-ficha' : '')}>
        {eligiendo ? (
          <CentroSelector
            centros={base.centros}
            actual={centroId}
            onElegir={elegir}
            onCancelar={centro ? () => setEligiendo(false) : null}
          />
        ) : (
          <>
            <header className="cabecera">
              <h1 className="solo-lectores">Fichas técnicas</h1>
              <button className="centro-actual" onClick={() => setEligiendo(true)}>
                <Pin size={22} />
                <span className="txt">
                  <span className="etiqueta">Tu centro</span>
                  <span className="nombre">{centro.nombre}</span>
                </span>
                <span className="cambiar">
                  Cambiar
                  <Abajo size={18} />
                </span>
              </button>
            </header>

            {!centro.tieneFichas ? (
              <p className="vacio">Sin fichas cargadas para este centro.</p>
            ) : cargando ? (
              <p className="vacio" role="status">
                Cargando fichas…
              </p>
            ) : !fichas ? (
              <div className="vacio" role="alert">
                <p>No se han podido cargar las fichas. Comprueba la conexión.</p>
                <button className="cancelar" onClick={reintentar}>
                  Reintentar
                </button>
              </div>
            ) : (
              <div className="cuerpo">
                {/* la lista se oculta, no se destruye: al volver conserva búsqueda y filtros (en escritorio queda a la vista) */}
                <div className="col-lista" hidden={!!ficha}>
                  <ListaPlatos fichas={fichas} centroId={centro.id} abiertoId={fichaId} onAbrir={abrir} />
                </div>
                {ficha ? (
                  <Ficha
                    ficha={ficha}
                    textos={base.textos}
                    personas={personas}
                    setPersonas={setPersonas}
                    onVolver={() => history.back()}
                  />
                ) : (
                  <p className="sin-ficha">Elige un plato de la lista para ver su ficha.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
