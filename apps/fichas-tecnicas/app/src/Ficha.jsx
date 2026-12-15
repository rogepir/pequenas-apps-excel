import { useEffect, useState } from 'react'
import { Abajo, Alerta, Atras, Imagen, Info, Reloj } from './iconos.jsx'
import { entero, escalar, peso, MAX_PERSONAS } from './personas.js'

// «¿Para cuántas personas?»: el número se comparte entre fichas (lo guarda App), así se cocina para N en todas.
function Personas({ personas, setPersonas }) {
  const [texto, setTexto] = useState(String(personas))
  useEffect(() => {
    if (entero(texto) !== personas) setTexto(String(personas))
  }, [personas]) // solo cuando cambia personas (no texto): a propósito
  const poner = (n) => {
    setPersonas(n)
    setTexto(String(n))
  }
  return (
    <div className="personas">
      <label htmlFor="personas">¿Para cuántas personas?</label>
      <div className="paso">
        <button
          type="button"
          aria-label="Una persona menos"
          disabled={personas <= 1}
          onClick={() => poner(personas - 1)}
        >
          −
        </button>
        <input
          id="personas"
          type="number"
          inputMode="numeric"
          min="1"
          max={MAX_PERSONAS}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
            const n = entero(e.target.value)
            if (n) setPersonas(n)
          }}
          onBlur={() => setTexto(String(personas))}
        />
        <button
          type="button"
          aria-label="Una persona más"
          disabled={personas >= MAX_PERSONAS}
          onClick={() => poner(personas + 1)}
        >
          +
        </button>
      </div>
    </div>
  )
}

const num = (n, dec = 0) => (typeof n === 'number' ? n.toLocaleString('es-ES', { maximumFractionDigits: dec }) : '—')
const pct = (f, dec = 1) => (typeof f === 'number' ? `${num(f * 100, dec)} %` : '—')
const capital = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : '—')
const GRUPOS = { obligatorio: 'Declaración obligatoria', otros: 'Otros alérgenos', presencias: 'Otras presencias' }
const nombreNutri = (n) => n.replace('Energia', 'Energía').replace('Acidos', 'Ácidos')
const decimales = (unidad) => (unidad === 'g' ? 2 : 0)
// un valor real pero minúsculo (0,003 g de sal) no se muestra como «0»: parecería «sin nada»
const dec = (n, unidad) => (unidad === 'g' && n > 0 && n < 0.01 ? '< 0,01' : num(n, decimales(unidad)))

const SEMAFORO = [
  ['energia', 'Energía (kcal)'],
  ['proteinas', 'Proteínas'],
  ['lipidos', 'Lípidos totales'],
  ['ags', 'Ácidos grasos saturados'],
  ['hc', 'Hidratos de carbono'],
  ['azucares', 'HC simples (azúcares)'],
  ['fibra', 'Fibra'],
  ['sal', 'Sal'],
  ['salSinSal', 'Sal (sin la sal como ingrediente)'],
]
// Mismos umbrales que la leyenda del Excel: menos del 7,5 % = baja, hasta el 20 % = media, más = alta.
const nivel = (f) => (f < 0.075 ? 'baja' : f <= 0.2 ? 'media' : 'alta')
const REPARTO = [
  [
    'Reparto energético',
    [
      ['fibra', 'Fibra'],
      ['hc', 'Hidratos de carbono'],
      ['lip', 'Lípidos'],
      ['prot', 'Proteínas'],
    ],
  ],
  [
    'Perfil lipídico',
    [
      ['ags', 'Saturados (AGS)'],
      ['agm', 'Monoinsaturados (AGM)'],
      ['agp', 'Poliinsaturados (AGP)'],
    ],
  ],
  [
    'Perfil de hidratos de carbono',
    [
      ['almidon', 'Almidón'],
      ['azucares', 'Azúcares'],
    ],
  ],
]

const Desplegable = ({ titulo, children }) => (
  <details className="desplegable">
    <summary>
      <span>{titulo}</span>
      <Abajo size={20} />
    </summary>
    <div className="cuerpo-bloque">{children}</div>
  </details>
)

export default function Ficha({ ficha: v, textos, personas, setPersonas, onVolver }) {
  const kcal = v.nutri[0].plato // fila «Energia (kcal)»
  const sal = v.nutri[12].plato // fila «Sal»
  const aprox = v.salAproximada ? '≈ ' : '' // el Excel traía 0 g de sal: el valor es una aproximación

  return (
    <article className="ficha" data-tipo={v.tipo}>
      <button className="volver" onClick={onVolver}>
        <Atras size={20} />
        Volver a la lista
      </button>

      <div className="foto" role="img" aria-label="Foto próximamente">
        <Imagen size={30} />
        Foto próximamente
      </div>

      <header className="cabeza">
        <span className="tipo">{v.tipo}</span>
        <h2>{v.nombre}</h2>
        {v.tipoAlimento && <p className="alimento">{v.tipoAlimento}</p>}
        <dl className="meta">
          <div>
            <dt>Ración</dt>
            <dd className="mono">{v.gramosRacion ? `${v.gramosRacion} g` : '—'}</dd>
          </div>
          <div>
            <dt>Comensal</dt>
            <dd>{capital(v.comensal)}</dd>
          </div>
          <div>
            <dt>Temporada</dt>
            <dd>{v.temporada}</dd>
          </div>
        </dl>
      </header>

      <section className="alergenos-bloque">
        <h3>
          <Alerta size={18} />
          Alérgenos
        </h3>
        <div className="cuerpo-al">
          {v.alergenosMarcados ? (
            <>
              <p className="contiene">Contiene:</p>
              {Object.entries(GRUPOS).map(([g, titulo]) => {
                const items = v.alergenos.filter((a) => a.grupo === g)
                return (
                  items.length > 0 && (
                    <div key={g} className="grupo">
                      <span className="grupo-titulo">{titulo}</span>
                      <ul className="alergenos">
                        {items.map((a) => (
                          <li key={a.nombre}>
                            <Alerta size={16} />
                            {a.nombre}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                )
              })}
            </>
          ) : (
            <p className="ninguno">
              <Info size={22} />
              Ningún alérgeno marcado en el Excel
            </p>
          )}
          {textos.alergenos && <p className="frase">{textos.alergenos}</p>}
        </div>
      </section>

      <section className="bloque">
        <h3>{personas === 1 ? 'Ingredientes por ración' : `Ingredientes para ${personas} personas`}</h3>
        <Personas personas={personas} setPersonas={setPersonas} />
        <table className="ingredientes">
          <thead>
            <tr>
              <th>Ingrediente</th>
              <th>Bruto</th>
              <th>Neto</th>
            </tr>
          </thead>
          <tbody>
            {v.ingredientes.map((i) => (
              <tr key={i.codigo + i.nombre}>
                <td>
                  {i.nombre}
                  <span className="cod">Cód. {i.codigo}</span>
                </td>
                <td>{peso(escalar(i.bruto, personas))}</td>
                <td>{peso(escalar(i.neto, personas))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {personas > 1 && (
          <p className="aviso-calc">
            <Info size={20} />
            Cantidades calculadas multiplicando la ración. Ajusta sal, especias y aceite de fritura según criterio de
            cocina.
          </p>
        )}
        <div className="notas-tabla">
          {textos.composicion && <p>{textos.composicion}</p>}
          {textos.notaSal && <p>{textos.notaSal}</p>}
        </div>
      </section>

      <section className="bloque">
        <h3>Elaboración</h3>
        <div className="cuerpo-bloque">
          {(v.tecnica || v.tiempo) && (
            <p className="tecnica">
              <Reloj size={16} />
              {[v.tecnica, v.tiempo && `${v.tiempo} min`].filter(Boolean).join(' · ')}
            </p>
          )}
          <p>{v.elaboracion ?? 'Sin elaboración en el Excel.'}</p>
          {textos.conservacion && (
            <p className="conserva">
              <Info size={20} />
              {textos.conservacion}
            </p>
          )}
        </div>
      </section>

      {v.observaciones.length > 0 && (
        <section className="bloque">
          <h3>Observaciones</h3>
          <div className="cuerpo-bloque">
            {v.observaciones.map((o) => (
              <p key={o}>{o}</p>
            ))}
          </div>
        </section>
      )}

      <section className="nutri" aria-label="Información nutricional">
        <div className="energia">
          <span className="et">Energía</span>
          <strong>{num(kcal)}</strong>
          <span className="un">kcal por plato</span>
        </div>
        <div className="sal">
          <span className="et">Sal</span>
          <strong>
            {aprox}
            {dec(sal, 'g')}
          </strong>
          <span className="un">g por plato{aprox && ' (aproximado)'}</span>
        </div>
      </section>

      <Desplegable titulo="Información nutricional completa">
        <table className="ingredientes">
          <thead>
            <tr>
              <th>Nutriente</th>
              <th>Por plato</th>
              <th>Por 100 g</th>
              <th>% IDR</th>
            </tr>
          </thead>
          <tbody>
            {v.nutri.map((n) => (
              <tr key={n.nombre} className={n.nombre.startsWith('De los cuales') ? 'sub' : undefined}>
                <td>
                  {nombreNutri(n.nombre.replace('De los cuales: ', ''))} <span className="u">{n.unidad}</span>
                </td>
                <td>
                  {n.nombre === 'Sal' && aprox}
                  {dec(n.plato, n.unidad)}
                </td>
                <td>
                  {n.nombre === 'Sal' && aprox}
                  {dec(n.g100, n.unidad)}
                </td>
                <td>{n.idr == null ? '—' : pct(n.idr, 0)}</td>
              </tr>
            ))}
            <tr className="sub">
              <td>
                Sal sin la sal como ingrediente <span className="u">g</span>
              </td>
              <td>
                {aprox}
                {dec(v.salSinSal.plato, 'g')}
              </td>
              <td>
                {aprox}
                {dec(v.salSinSal.g100, 'g')}
              </td>
              <td>—</td>
            </tr>
          </tbody>
        </table>
        {aprox && (
          <p className="nota">
            ≈ El Excel no trae la sal de esta ficha (pone 0 g). Es un valor aproximado, calculado con fichas parecidas.
          </p>
        )}
        {textos.idr && <p className="nota">{textos.idr}</p>}
        <p className="nota">«—» en % IDR: el Excel no da ese dato (solo lo da para energía y proteínas).</p>
      </Desplegable>

      <Desplegable titulo="Semáforo nutricional">
        <p className="nota">Porcentaje de lo que aporta el plato sobre la cantidad diaria orientativa (CDO).</p>
        <div className="semaforo">
          {SEMAFORO.map(([k, etiqueta]) => {
            const f = v.semaforo[k]
            const n = nivel(f)
            return (
              <div key={k} className="sem-fila">
                <span className="et">{etiqueta}</span>
                <span className={'nivel ' + n}>
                  {(k === 'sal' || k === 'salSinSal') && aprox}
                  {pct(f)} · {capital(n)}
                </span>
                <span className="barra">
                  <i className={n} style={{ width: Math.min(100, f * 100) + '%' }} />
                </span>
              </div>
            )
          })}
        </div>
        <ul className="leyenda">
          <li>
            <span className="nivel baja">Baja</span> {textos.baja}
          </li>
          <li>
            <span className="nivel media">Media</span> {textos.media}
          </li>
          <li>
            <span className="nivel alta">Alta</span> {textos.alta}
          </li>
        </ul>
        {textos.cdo && <p className="nota">{textos.cdo}</p>}
      </Desplegable>

      <Desplegable titulo="Reparto de calorías">
        {REPARTO.map(([titulo, filas]) => (
          <div key={titulo} className="reparto">
            <h4>
              {titulo} <span>% de las kilocalorías del plato</span>
            </h4>
            {filas.map(([k, etiqueta]) => (
              <div key={k} className="rep-fila">
                <span className="et">{etiqueta}</span>
                <span className="mono">{pct(v.reparto[k])}</span>
                <span className="barra">
                  <i style={{ width: Math.min(100, v.reparto[k] * 100) + '%' }} />
                </span>
              </div>
            ))}
          </div>
        ))}
      </Desplegable>

      <Desplegable titulo="Dietas permitidas">
        {v.dietas.length > 0 ? (
          <ul className="dietas">
            {v.dietas.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        ) : (
          <p>Ninguna dieta marcada en el Excel.</p>
        )}
      </Desplegable>
    </article>
  )
}
