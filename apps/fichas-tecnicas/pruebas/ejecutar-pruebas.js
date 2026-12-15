// Prueba de pantalla de las fichas técnicas, con Chrome sin ventana (playwright-core).
// Abre demo-web/index.html como archivo (file://), igual que haría quien lo abre con doble clic, y comprueba
// la lista, la búsqueda, los filtros, la ficha, la calculadora de personas y que no se salga nada de la
// pantalla en móvil. Antes ejecuta las pruebas de personas, del worker y del generador de datos.
//
//   NODE_PATH=/ruta/a/node_modules node pruebas/ejecutar-pruebas.js
//   CAPTURAS=1 ...   además guarda captura.png (escritorio) y captura-movil.png
//   CHROME_PATH=...  ruta de Chrome si no es /usr/bin/google-chrome
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')

const RAIZ = path.resolve(__dirname, '..')
const PAGINA = pathToFileURL(path.join(RAIZ, 'demo-web', 'index.html')).href
let fallos = 0
const ok = (cond, texto) => {
  console.log((cond ? '  ok   ' : '  FALLA ') + texto)
  if (!cond) fallos++
}

function pruebasSueltas() {
  console.log('Pruebas sin navegador')
  const lanzar = (cmd, args, carpeta) => {
    try {
      execFileSync(cmd, args, { cwd: path.join(RAIZ, carpeta), stdio: 'pipe' })
      ok(true, `${cmd} ${args.join(' ')}`)
    } catch (e) {
      ok(false, `${cmd} ${args.join(' ')}\n${e.stdout || ''}${e.stderr || ''}`)
    }
  }
  lanzar('node', ['src/personas.test.mjs'], 'app')
  lanzar('node', ['worker/index.test.mjs'], 'app')
  lanzar('python3', ['generar_datos_demo.py', '--test'], 'script')
}

async function sesion(browser, ancho, alto) {
  const ctx = await browser.newContext({
    viewport: { width: ancho, height: alto },
    deviceScaleFactor: ancho < 600 ? 2 : 1,
  })
  const pagina = await ctx.newPage()
  const problemas = []
  pagina.on('console', (m) => m.type() === 'error' && problemas.push('consola: ' + m.text()))
  pagina.on('pageerror', (e) => problemas.push('error: ' + e.message))
  pagina.on(
    'request',
    (r) =>
      !r.url().startsWith('file:') && !r.url().startsWith('data:') && problemas.push('petición externa: ' + r.url()),
  )
  await pagina.goto(PAGINA)
  return { pagina, problemas }
}

const textoDe = (pagina) => pagina.locator('body').innerText()
const nombres = (pagina) => pagina.locator('.plato .nombre').allInnerTexts()

async function recorrido(browser, ancho, alto, etiqueta, capturas) {
  console.log(`\nPantalla ${etiqueta} (${ancho} px)`)
  const { pagina, problemas } = await sesion(browser, ancho, alto)
  const movil = ancho < 1024

  // 1. elegir centro: solo inventados, con y sin fichas
  const t0 = await textoDe(pagina)
  ok(t0.includes('DEMO: no usar para decisiones reales de alérgenos'), 'el cartel DEMO está a la vista')
  ok(t0.includes('Residencia Los Almendros') && t0.includes('Colegio Río Claro'), 'salen los centros inventados')
  ok((await pagina.locator('.centro-fila').count()) === 5, 'hay 5 centros')
  ok((await pagina.locator('.centro-fila .sin').count()) === 3, 'tres centros sin fichas cargadas')
  await pagina.getByPlaceholder('Buscar centro…').fill('rio')
  ok((await pagina.locator('.centro-fila').count()) === 1, 'buscar «rio» encuentra «Río Claro» (sin acentos)')
  await pagina.locator('.centro-fila').first().click()

  // 2. lista del colegio
  await pagina.locator('.plato').first().waitFor()
  ok((await nombres(pagina)).length === 11, 'el colegio tiene 11 platos')
  ok(await pagina.getByText('11 platos', { exact: true }).isVisible(), 'el contador dice «11 platos»')
  const tipos = await pagina.locator('.plato .tipo').allInnerTexts()
  ok(tipos.indexOf('SEGUNDO') > tipos.lastIndexOf('PRIMERO'), 'la lista va por tipos: primeros antes que segundos')

  // 3. búsqueda por plato y por ingrediente
  await pagina.getByLabel('Buscar plato o ingrediente').fill('GARBANZOS')
  ok(
    JSON.stringify(await nombres(pagina)) === '["Garbanzos con espinacas"]',
    'buscar «GARBANZOS» (mayúsculas) encuentra el plato',
  )
  await pagina.getByLabel('Buscar plato o ingrediente').fill('perejil')
  const porIngrediente = await nombres(pagina)
  ok(
    porIngrediente.length === 1 && porIngrediente[0] === 'Patatas panadera',
    'buscar un ingrediente («perejil») encuentra el plato',
  )
  ok(await pagina.getByText('Lleva: Perejil').isVisible(), 'dice por qué coincide: «Lleva: Perejil»')
  await pagina.getByLabel('Buscar plato o ingrediente').fill('zzz')
  ok(await pagina.getByText('Ningún plato coincide').isVisible(), 'sin coincidencias sale un aviso')
  await pagina.getByLabel('Buscar plato o ingrediente').fill('')

  // 4. filtros: «sin» solo si la ficha lo confirma; las dudas se cuentan aparte
  await pagina.getByRole('button', { name: 'Filtros' }).click()
  await pagina.getByRole('button', { name: 'Sin gluten' }).click()
  const sinGluten = await nombres(pagina)
  ok(sinGluten.length === 5 && sinGluten.includes('Yogur natural'), 'Sin gluten deja 5 platos del colegio')
  ok(
    !sinGluten.includes('Pan de barra') && !sinGluten.includes('Croquetas caseras'),
    'el pan y las croquetas quedan fuera',
  )
  await pagina.getByRole('button', { name: 'Quitar filtros' }).click()
  await pagina.getByRole('button', { name: 'Sin pescado ni marisco' }).click()
  ok(
    await pagina.getByText('2 ficha(s) no se muestran porque el Excel no confirma').isVisible(),
    'avisa de las 2 fichas que quedan fuera por duda (trazas de pescado)',
  )
  await pagina.getByRole('button', { name: 'Quitar filtros' }).click()
  await pagina.getByRole('button', { name: 'Filtros' }).click() // cierra el panel
  ok((await nombres(pagina)).length === 11, 'quitar filtros devuelve los 11 platos')
  await pagina.locator('.chip', { hasText: 'Postre' }).click()
  ok(JSON.stringify(await nombres(pagina)) === '["Yogur natural"]', 'el chip «Postre» deja solo el yogur')
  await pagina.getByRole('button', { name: 'Todos', exact: true }).click()

  // 5. ficha con alérgenos
  await pagina.getByRole('button', { name: /Croquetas caseras/ }).click()
  const ficha = pagina.locator('article.ficha')
  await ficha.waitFor()
  ok((await ficha.locator('h2').innerText()) === 'Croquetas caseras', 'se abre la ficha de las croquetas')
  const alergenos = await ficha.locator('.alergenos li').allInnerTexts()
  ok(
    alergenos.includes('Cereales con gluten') && alergenos.includes('Huevo'),
    'la ficha enseña «Contiene: gluten, huevo…»',
  )
  ok(
    alergenos.some((a) => a.startsWith('Puede contener trazas de pescado')),
    'y las trazas aparecen aparte',
  )
  ok(!(await ficha.innerText()).includes('Sin alérgenos'), 'nunca dice «Sin alérgenos»')
  ok(await ficha.getByText('Cód. ').first().isVisible(), 'los ingredientes llevan código de producto')

  // 6. calculadora «¿Para cuántas personas?»
  const celdas = async () =>
    ficha.locator('table.ingredientes').first().locator('tbody tr').first().locator('td').allInnerTexts()
  ok((await celdas())[1].startsWith('90 g'), 'por ración: 90 g de leche')
  await pagina.getByLabel('¿Para cuántas personas?').fill('25')
  ok((await celdas())[1].startsWith('2,25 kg'), 'para 25 personas: 2,25 kg de leche (pasa a kg desde 1.000 g)')
  ok(
    await ficha.getByText('Cantidades calculadas multiplicando la ración').isVisible(),
    'sale la frase fija sobre sal y aceite',
  )
  await pagina.getByRole('button', { name: 'Una persona menos' }).click()
  ok((await celdas())[1].startsWith('2,16 kg'), '− baja a 24 personas: 2,16 kg')
  await pagina.getByLabel('¿Para cuántas personas?').fill('')
  ok((await celdas())[1].startsWith('2,16 kg'), 'un campo vacío no cambia las cantidades')
  await pagina.getByLabel('¿Para cuántas personas?').blur()

  // 7. desplegables: nutrición, semáforo, reparto, dietas
  await pagina.getByText('Información nutricional completa').click()
  ok(await ficha.getByText('Energía (kcal)').first().isVisible(), 'la tabla nutricional completa se despliega')
  await pagina.getByText('Semáforo nutricional').click()
  ok((await ficha.locator('.sem-fila').count()) === 9, 'el semáforo tiene 9 filas')
  ok(
    await ficha.locator('.leyenda').getByText('menos del 7,5 % de la CDO*').isVisible(),
    'la leyenda del semáforo sale con los umbrales',
  )
  await pagina.getByText('Dietas permitidas').click()
  ok(
    await ficha.locator('.dietas').getByText('Sin Marisco').isVisible(),
    'dietas permitidas: «Sin Marisco» para las croquetas',
  )

  // 8. volver: móvil con el botón de la página y atrás del navegador; escritorio la lista sigue a la vista
  if (movil) {
    ok(!(await pagina.locator('.col-lista').isVisible()), 'en móvil la lista se oculta al abrir la ficha')
    await pagina.goBack()
    await pagina.locator('.col-lista').waitFor({ state: 'visible' })
    ok(await pagina.locator('.plato').first().isVisible(), 'el botón «atrás» vuelve a la lista')
  } else {
    ok(await pagina.locator('.col-lista').isVisible(), 'en escritorio la lista sigue a la izquierda')
  }

  // 9. una ficha sin alérgenos marcados y una con sal aproximada
  await pagina.getByRole('button', { name: /Filete de pollo a la plancha/ }).click()
  ok(
    await ficha.getByText('Ningún alérgeno marcado en el Excel').isVisible(),
    'sin alérgenos: «Ningún alérgeno marcado en el Excel»',
  )
  if (movil) await pagina.goBack()
  await pagina.getByRole('button', { name: /Lentejas estofadas/ }).click()
  ok(
    await ficha.locator('.nutri .sal strong').getByText('≈').isVisible(),
    'la ficha con sal a cero lleva «≈» (sal aproximada)',
  )

  // 10. cambiar de centro: el personas se mantiene, el centro se recuerda y el que no tiene fichas lo dice
  if (movil) await pagina.goBack()
  await pagina.getByRole('button', { name: /Cambiar/ }).click()
  await pagina.getByRole('button', { name: /Escuela Infantil Girasol/ }).click()
  ok(await pagina.getByText('Sin fichas cargadas para este centro.').isVisible(), 'un centro sin fichas lo dice')
  await pagina.reload()
  ok((await textoDe(pagina)).includes('Escuela Infantil Girasol'), 'al recargar recuerda el centro elegido')
  await pagina.getByRole('button', { name: /Cambiar/ }).click()
  await pagina.getByRole('button', { name: /Residencia Los Almendros/ }).click()
  await pagina.locator('.plato').first().waitFor()
  ok((await nombres(pagina)).length === 14, 'la residencia tiene 14 platos')
  ok((await nombres(pagina)).includes('Pan de barra'), 'el pan de barra, compartido, sale también aquí')

  // 11. nada se sale de la pantalla
  const desborde = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ok(desborde <= 0, `sin desplazamiento horizontal (sobra ${desborde} px)`)
  await pagina.getByRole('button', { name: /Lentejas estofadas/ }).click()
  const desborde2 = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ok(desborde2 <= 0, `ni con la ficha abierta (sobra ${desborde2} px)`)
  const pequenos = await pagina.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent !== null && b.getBoundingClientRect().height < 40)
      .map((b) => b.textContent.trim()),
  )
  ok(pequenos.length === 0, `todos los botones miden 40 px o más de alto ${pequenos.join('|')}`)

  if (capturas) {
    await pagina
      .getByRole('button', { name: /Pollo guisado/ })
      .first()
      .click()
      .catch(() => {})
    await pagina.setViewportSize({ width: ancho, height: movil ? 1250 : 1500 }) // más alto: se ve media ficha
    await pagina.evaluate(() => window.scrollTo(0, 0))
    await pagina.screenshot({ path: path.join(RAIZ, movil ? 'captura-movil.png' : 'captura.png') })
  }
  ok(
    problemas.length === 0,
    'sin errores de consola ni peticiones externas' + (problemas.length ? ': ' + problemas.join(' / ') : ''),
  )
  await pagina.context().close()
}

;(async () => {
  pruebasSueltas()
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox'],
  })
  try {
    await recorrido(browser, 1300, 900, 'de escritorio', Boolean(process.env.CAPTURAS))
    await recorrido(browser, 390, 844, 'de móvil', Boolean(process.env.CAPTURAS))
  } finally {
    await browser.close()
  }
  console.log(fallos ? `\n${fallos} comprobaciones fallan` : '\nTodo en verde')
  process.exit(fallos ? 1 : 0)
})()
