# Arquitectura · Racions Menjador

- Tipo: aplicación web local (HTML + CSS + JavaScript), se abre por `file://`. Sin servidor ni backend. Scripts clásicos (sin `type="module"`).
- Sistema visual: Brigada Web v2 (motor común: `css/brigada.css`, `css/tokens.css`, `css/ui.css`, `js/brigada.js`, `js/brigada-datos.js`, `js/iconos.js`, `js/pasos.js`) + `css/app.css` (tipografía Poppins, cartel, impresión).
- Interfaz en catalán.

## Módulos

| Página                 | Script                                      | Función                                                                                                   |
| ---------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| index.html             | js/inicio.js                                | Portada                                                                                                   |
| modulos/cartel.html    | modulos/cartel.js + modulos/xlsx-demanda.js | Rotación → platos → comprobar → cartel/impresión. `xlsx-demanda.js` carga SheetJS solo al elegir un Excel |
| modulos/gramatges.html | modulos/gramatges.js                        | Consulta de las dos tablas de gramajes                                                                    |
| pruebas/pruebas.html   | pruebas/pruebas.js                          | Casos de prueba (`CASOS_PRUEBA.md`)                                                                       |

Lógica pura (sin DOM), la que se prueba. Reglas y su mapa a funciones: `REGLAS_NEGOCIO.md`.

| Archivo                   | Contiene                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------- |
| modulos/racions-reglas.js | Ración sugerida por palabras clave                                                      |
| modulos/rotacio-reglas.js | Lectura de la rotación, platos del día, semana/día por ancla, validación de lo guardado |
| modulos/cartel-reglas.js  | Geometría de cajas, ajuste del texto, fecha en catalán, modelo del cartel               |
| modulos/cartel-dibujo.js  | Pinta el modelo como SVG (único archivo que toca el DOM del cartel)                     |

## Datos fijos (`datos/*.js`, `window.X = …`)

| Archivo             | Qué es                                                                              | Origen                   |
| ------------------- | ----------------------------------------------------------------------------------- | ------------------------ |
| cartel-fondo.js     | Fondo vectorial (ondas y bandas de color liso) como trazados SVG, eje Y hacia abajo | Dibujo propio de la demo |
| poppins-metricas.js | Ancho de avance de cada carácter de Poppins (en unidades de la fuente)              | Tipografía Poppins       |
| gramatges.js        | Gramajes orientativos y raciones del desplegable                                    | Datos genéricos          |

## Flujo de datos

Excel elegido por el usuario → SheetJS (en memoria) → `ROTACIO.graelles` → `ROTACIO.llegeix` → rotación `{semana: {día: {primers, segons}}}` → formulario (raciones sugeridas) → `CARTEL.disposicio` (modelo con coordenadas) → `CARTEL_SVG.crear` (SVG) → `window.print()` → el usuario imprime o «Guardar como PDF».

## Cómo se dibuja el cartel

`cartel-reglas.js` calcula la geometría en puntos PDF (eje Y hacia arriba) y mide el texto con la suma de anchos de avance de Poppins, sin kerning. El SVG tiene `viewBox` 842,25 × 595,5 y se imprime a A4 apaisado sin márgenes.
**Cuidado al tocar `app.css`:** el navegador no debe aplicar kerning a los textos del cartel (`font-kerning: none`), o los anchos medidos no coinciden con los dibujados.

## Librerías (`lib/`)

SheetJS CE 0.20.3 (Apache-2.0) y Poppins Regular/Medium/SemiBold/Bold (SIL OFL 1.1, subconjunto latino en .woff de `@fontsource/poppins`). Versión, licencia, origen y SHA-256 de cada una: `lib/LEEME.md`. Las tipografías se cargan con `@font-face` desde `css/app.css` (ruta relativa, `font-src 'self'`).

## Carga a demanda de SheetJS

`lib/xlsx.full.min.js` pesa unos 880 KiB y el Excel es opcional, así que `modulos/cartel.html` no la lista entre sus `<script>`. La carga la hace `modulos/xlsx-demanda.js` (`window.XLSX_DEMANDA`):

- Al abrir la pantalla no se pide nada. Al elegir un Excel, `cartel.js` llama a `XLSX_DEMANDA.promesa()` y lee el archivo a la vez.
- Es un `<script>` clásico creado una sola vez (`onload`/`onerror`). Si se piden dos archivos seguidos, o a la vez, se reutiliza.
- Si la carga falla (carpeta incompleta), se muestra un mensaje en rojo bajo la zona de carga y se retira el script, de modo que una nueva elección reintenta.
- Mientras se carga y se lee, la zona de carga lleva `aria-busy="true"` y el texto «Llegint «archivo»…», y no admite otro archivo hasta terminar.
- Seguridad de esa ruta fija: `PERMISOS_Y_ARCHIVOS.md`.

## Impresión

`css/app.css` (`@media print`): `@page cartel { size: 297mm 210mm; margin: 0 }` aplicada solo a la página del cartel (`.pagina-cartel { page: cartel }`), y solo se imprime la tarjeta del cartel. Gramatges, Proves y la portada no usan esa página: se imprimen en A4 vertical con la hoja de impresión del motor (`css/ui.css`). El SVG llena la hoja a sangre; `print-color-adjust: exact` hace que las bandas de color salgan aunque el diálogo tenga desmarcado «gráficos de fondo». El nombre propuesto al guardar el PDF sale del título de la página, que `cartel.js` cambia a `Racions AAAA-MM-DD` mientras imprime. Lo que una impresora real no imprime del borde: `LIMITACIONES.md`.

## Seguridad

- CSP en cada página (`connect-src 'none'`, sin scripts externos ni en línea). El único `<script>` creado desde JS es el de `xlsx-demanda.js`.
- DOM sin `innerHTML`: formularios con `BR.el`; el SVG con `createElementNS` y `textContent`. `cartel-dibujo.js` rechaza atributos `on*` y `style`. El identificador de espacio de nombres SVG se compone allí para que un buscador de URLs no lo confunda con un recurso externo; no genera ninguna petición.
- Lo leído de `localStorage` se valida antes de usarse y el Excel se comprueba antes de abrirse; los errores de la librería (en inglés) nunca llegan tal cual a la persona. Reglas: R-02 y R-10.

## Diseño (Brigada Web v2)

Sistema visual común del autor. Orden de carga: `css/brigada.css` → `css/tokens.css` → `css/ui.css` → `css/app.css` (acento de la app: **verde azulado**, clase `app--racions` en el `<body>`). `js/iconos.js` (iconos SVG propios) se carga justo después de `brigada.js`, que reinicia `window.BR`. `js/pasos.js` es la barra de pasos: cada módulo le dice en qué paso está según su estado real.
Carcasa de cada página: barra lateral (`.rail`: nombre de la app, módulos en «Treball» y «Consulta», «Sense connexió»), cabecera (`.cab`: migas, título = contexto real, fecha) y contenido en tarjetas. Pasos de «Cartell de racions»: Rotació i dia → Plats i racions → Comprovar → Cartell. En impresión la carcasa desaparece y sale solo el cartel.
