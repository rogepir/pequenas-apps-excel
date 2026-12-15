# Arquitectura · Escandalls

- Tipo: aplicación web local (HTML + CSS + JavaScript), se abre por `file://`. Sin servidor ni backend. Scripts clásicos (sin `type="module"`). Interfaz en catalán.
- Sistema visual: Brigada Web v2 (`css/brigada.css` → `tokens.css` → `ui.css` → `app.css`; `js/brigada.js`, `brigada-datos.js`, `iconos.js`, `pasos.js`). Acento de la app: **verde azulado**, clase `app--escandalls` en el `<body>`. Solo cambia la presentación: ningún `*-reglas.js` depende del diseño.

## Páginas

| Página                   | Scripts propios                                                                | Función                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.html`             | `js/inicio.js`                                                                 | Portada (cifras del historial y los ajustes del navegador)                                                                                             |
| `modulos/escandall.html` | `escandall.js`, `xlsx-demanda.js` y los de abajo                               | Pantalla única: 1 Dades → 2 Productes → 3 Línies → 4 Resum i exportació. Franja fija del total (ver «Diseño»)                                          |
| `modulos/activacio.html` | `activacio.js`, `activacio-buscar.js`, `xlsx-demanda.js`, `activacio-excel.js` | «Activació de producte»: 1 Tria el producte → 2 Omple les dades → 3 Revisa la ronda → 4 Genera l'Excel. Misma tarifa y mismo buscador que el generador |
| `pruebas/pruebas.html`   | `pruebas.js`, 5 archivos de pruebas más y `datos-prueba.js`                    | **187 casos** (ver `CASOS_PRUEBA.md`)                                                                                                                  |

Las cuatro páginas llevan la misma CSP, byte a byte (`connect-src 'none'`).

## Lógica pura (sin DOM; la que se prueba)

| Archivo                       | Contiene                                                                                                         | Reglas                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `calculo-reglas.js`           | Totales, redondeo y formato, lectura de números, `CALC.positivo`                                                 | R-01…R-06, R-15            |
| `tiquet-reglas.js`            | Nombres cortos, sugerir material, nombres para el cliente                                                        | R-07…R-10                  |
| `unidades-reglas.js`          | Millar → centenas / unidades                                                                                     | R-11                       |
| `limites-reglas.js` (`LIM`)   | Topes de lo que se lee y se guarda, limpieza de texto, comprobación del .xlsx antes de abrirlo                   | «Topes», D-03, D-04        |
| `tarifa-reglas.js`            | Importar la tarifa (ETL), «base de datos» en memoria, búsquedas, validar, sanear y comparar tarifas              | R-12…R-14, R-22, R-24…R-26 |
| `almacen-reglas.js`           | Guardar/abrir presupuestos (JSON) con validación                                                                 | R-16                       |
| `comprobaciones-reglas.js`    | Avisos y cuadres                                                                                                 | R-17…R-21                  |
| `guardado-reglas.js`          | Cuándo hay algo sin guardar y qué se dice al guardar                                                             | R-46, R-47                 |
| `excel-interno.js`            | Diseño de la hoja del Excel interno y su nombre de archivo                                                       | Excel                      |
| `activacio-reglas.js` (`ACT`) | Ronda de hasta 20 productos, fechas, incluir/excluir, centros, ficha, filas de las dos hojas, nombre del archivo | R-27…R-45                  |

Escritura y vistas: `activacio-excel.js` (`ACX`, escribe el .xlsx de activación con SheetJS), `activacio-buscar.js` (`ACT_SEL`, el hilo Proveïdor → Producte de esa pestaña sobre `TARIFA` y `BUSCADOR`), `activacio.js`, `tarifa-almacen.js` (tarifa propia en IndexedDB), `ajustes-historial.js` (ajustes e historial en `localStorage`), `xlsx-escritura.js` + `zip-minimo.js` (escritor propio de .xlsx), `tiquet-vista.js`, `buscador.js`, `dialogos.js` (**no está en esta copia**, ver `LIMITACIONES.md`), `dialogos-config.js`, `escandall.js`.
Mapa regla → archivo y función: `REGLAS_NEGOCIO.md`.

## Datos fijos (`datos/*.js`, `window.X = …`)

| Archivo     | Qué es                                                                                                   | Origen                                                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `tarifa.js` | Tarifa de demostración: 151 productos, 9 proveedores («Proveedor A» … «Proveedor I»), precios inventados | Se genera con `herramientas/generar-demo.js` a partir de `demo/tarifa_compras_demo.xlsx`, con el mismo código que la app (`tarifa-reglas.js`) |

## Flujo de datos

- **Generador:** tarifa (`datos/tarifa.js`, o el Excel que elige el usuario) → búsqueda en memoria → línea (cantidad × precio de la unidad elegida) → `CALC.calcular` → resumen, avisos, cuadres → Excel interno (`EXC.hoja` → `XLSXW.crear` → descarga) y tiquet del cliente (`TV.crear` → imprimir / «Guardar como PDF»). Un presupuesto entra en el historial del navegador **solo con «Desa»** (R-46); se puede descargar como `.json`.
- **Activació:** tarifa → misma búsqueda → ficha → línea de la ronda (`ACT.anadir`, hasta 20) → `ACT.generar` (dos hojas, ronda siguiente vacía) → `ACX.descargar` (SheetJS a demanda) → solo entonces la pantalla toma la ronda vacía (R-28). La ronda vive en la memoria de la pestaña; lo único que se recuerda es el código de centro del último centro.

## Excel con estilo sin librerías

SheetJS CE lee y escribe datos pero **no escribe estilos**. El Excel interno necesita colores, fuentes, bordes y formatos, así que `xlsx-escritura.js` genera el `.xlsx` directamente (ZIP sin compresión + XML de Office Open). Una hoja, textos como cadenas en línea (nunca fórmulas; los que empiezan por `= + - @` llevan `quotePrefix`). Se comprobó que SheetJS lo lee de vuelta; **no se ha abierto en Excel real**.
Los identificadores de espacio de nombres del formato (`http://schemas.openxmlformats.org/…`) y del SVG no son direcciones que se visiten; se componen en el código para que el auditor de URLs no los confunda con un recurso externo.

## Librería (`lib/`)

| Archivo                         | Versión | Licencia   | SHA-256                                                            |
| ------------------------------- | ------- | ---------- | ------------------------------------------------------------------ |
| `xlsx.full.min.js` (SheetJS CE) | 0.20.3  | Apache-2.0 | `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41` |

Se usa para **leer** el Excel de tarifas y para **escribir** el Excel de «Activació de producte» (solo texto). Más detalles y licencia en `lib/LEEME.md` y `lib/xlsx-LICENSE.txt`.

## Carga a demanda de SheetJS

La librería pesa unos 900 KiB y no hace falta para el uso diario: la tarifa sale de `datos/tarifa.js`. Las páginas **no la listan** en sus `<script>`: la crea un único cargador, `xlsx-demanda.js` (`XLSX_DEMANDA`), con su ruta fija escrita en el propio archivo (`'../lib/xlsx.full.min.js'`). Lo piden dos pantallas:

- Configuració (`escandall.html`): al elegir el Excel de tarifas, que pide la librería y lee el archivo a la vez (`Promise.all`).
- Activació (`activacio.html`): `activacio-excel.js` (`ACX.cargarLibreria`) le pide la librería al pulsar «Genera l'Excel». `activacio-excel.js` no crea ningún `<script>`; solo reexpone `crea`, `RUTA` y `cargarLibreria` con los nombres que ya usaban sus pruebas.
- Es un `<script>` clásico creado una sola vez (`onload`/`onerror`; sin `import()`, sin `fetch`) y reutilizado. Si la carga falla (carpeta incompleta), se dice («No s'ha pogut carregar lib/xlsx.full.min.js…»), se retira el script y una nueva petición reintenta; en la activación la ronda **no se pierde**.
- `pruebas.html` carga la librería con un `<script>` normal para las pruebas del Excel de activación, y prueba `xlsx-demanda.js` con un `document` de mentira (no descarga nada).

## Seguridad

- CSP en cada página (`connect-src 'none'`, sin scripts externos ni en línea) con 4 directivas más que la norma (`object-src`, `frame-src`, `base-uri`, `form-action`: todas `'none'`). El único `<script>` creado desde JS es el de `xlsx-demanda.js` (ver `PERMISOS_Y_ARCHIVOS.md`).
- DOM sin `innerHTML`: `BR.el` y `textContent`. Lo leído del navegador o de un archivo (historial, presupuestos, tarifa, Excel) se valida antes de usarse; los archivos hostiles dan un mensaje en catalán y no cuelgan el navegador.

## Diseño (Brigada Web v2)

Carcasa de cada página: barra lateral (`.rail`: «Treball» y «Consulta», «Sense connexió»), cabecera (`.cab`: migas, título = contexto real, fecha), barra de pasos (`PASOS.pon(actual, notas)`, según el estado real) y contenido en tarjetas. En impresión desaparece todo menos el tiquet (`@media print`, A4, 56 pt de margen arriba y abajo en cada hoja).

- **Franja fija del total** (`#kpis`, `position: sticky; top: 0`, en `css/app.css`): en el generador, TOTAL grande + Total/PAX, Línies y Avisos; en «Activació», sus cuatro indicadores. La cabecera (`.cab`) deja de ser fija en las dos pantallas para no gastar ~130 px de alto. Por debajo de 900 px de ancho la franja deja de ser fija. `h2[id^="t-"]` lleva `scroll-margin-top` para que al saltar a un paso la franja no tape el título.
- **Foco y contraste:** el foco lo da el motor (`css/ui.css`): `:focus-visible` con un contorno sólido de 3 px, que no se puede tapar con la sombra propia de un componente (el anillo antiguo era una sombra y `.br-btn` la anulaba). En el bloque «8» de `app.css` solo quedan dos excepciones propias (el título del diálogo y el fondo de un campo en error) y los ajustes de contraste de texto.
- Activació de producte: su CSS está al final de `css/app.css`, bloque «9».
