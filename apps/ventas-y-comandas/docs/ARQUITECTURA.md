# Arquitectura · Motor RR

- Aplicación web local (HTML + CSS + JavaScript) que se abre por `file://` con doble clic en `index.html`. Sin servidor, sin backend y sin conexión. Scripts clásicos (sin `type="module"`), con variables globales por módulo (`COMUN`, `XIO`, `VEN`, `COR`, `COC`, `ESM`, `CAL`, `CON`, `HIS`, `LIM`, `ALMACEN`, `BR`…).
- Sistema visual propio: `css/brigada.css`, `js/brigada.js`, `js/brigada-datos.js`, más `css/tokens.css` (paleta y medidas), `css/ui.css` (carcasa y componentes) y `css/app.css` (formularios, diálogos, comanda e impresión, gráficos).
- Interfaz en catalán.

## Módulos

| Página                 | Script                                            | Función                                                                      |
| ---------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------- |
| index.html             | js/inicio.js                                      | Portada                                                                      |
| modulos/vendes.html    | modulos/vendes.js                                 | Números final de mes (desglose, acumulado del año de contrato y full Calcul) |
| modulos/menjador.html  | modulos/menjador.js                               | Comanda, hojas de cocina / comedor / bistec y vista previa A4                |
| modulos/esmorzar.html  | modulos/esmorzar.js                               | Extras de esmorzar y factura                                                 |
| modulos/historial.html | modulos/historial.js                              | Historial y comparativas                                                     |
| pruebas/pruebas.html   | pruebas/pruebas.js + pruebas/pruebas-seguridad.js | Pruebas de las reglas (107 casos)                                            |

## Lógica pura (sin DOM), la que se prueba

| Archivo             | Contiene                                                                                            | Reglas               |
| ------------------- | --------------------------------------------------------------------------------------------------- | -------------------- |
| comun-reglas.js     | SHA-256 propio, formato catalán y redondeo «al par», fechas locales, lectura de hojas Excel (`XIO`) | comunes              |
| vendes-reglas.js    | Auditoría de ventas y clasificación de correos                                                      | R-01…R-06            |
| cocina-reglas.js    | Comanda de cocina, comensales, tipos de plato, listas de comedor y bistec                           | R-20…R-24, R-80…R-85 |
| esmorzar-reglas.js  | Extras de esmorzar y precios                                                                        | R-30…R-38            |
| historial-reglas.js | Búsqueda, caducidad y comparativa                                                                   | R-50…R-54            |
| calcul-reglas.js    | Parámetros, Bonificació al client, menús de profesores y lectura del full Calcul                    | R-61, R-62, R-73     |
| contracte-reglas.js | Año de contrato (enero → diciembre), filas del full, acumulado                                      | R-70…R-72            |
| limites-reglas.js   | Topes de lo que se lee y de lo que se guarda, y limpieza de texto (constantes `LIM.MAX_…`)          | S-01…S-12            |

## Escritura, almacén y vistas

| Archivo                                                             | Función                                                                                      |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| zip-minimo.js                                                       | Crear y leer ZIP (almacenado; leer con `DecompressionStream('deflate-raw')`)                 |
| xlsx-demanda.js                                                     | Carga SheetJS solo cuando el usuario elige un Excel (ruta fija `lib/xlsx.full.min.js`)       |
| xlsx-escritura.js                                                   | Escritor propio de .xlsx con estilos, combinaciones, imágenes y gráficos nativos             |
| exportar-informes.js                                                | Diseño de los tres Excel que se exportan (ventas, factura, comparativa)                      |
| xlsx-parche.js                                                      | Cambia solo celdas concretas de un libro existente, sin tocar fórmulas ni formato (R-75)     |
| almacen-motor.js                                                    | Tarifario, correos (huellas) e historial en el navegador                                     |
| dialogos-motor.js, dialogos-menjador.js, pagina.js, graficos-svg.js | Diálogos `<dialog>`, utilidades de pantalla y gráficos SVG                                   |
| contracte-vista.js                                                  | Desglose del mes y acumulado del año de contrato                                             |
| fulls-vista.js                                                      | Hojas A4 (cocina, comedor, bistec), ajuste de letra y columnas y reparto en varios A4 (R-86) |

## Datos de demostración (`datos/*.js`, `window.X = …`)

| Archivo          | Qué es                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| correus-base.js  | 4 huellas SHA-256 de correos **inventados** (`persona1@demo.example`…); la lista guarda huellas, nunca correos |
| tarifari-base.js | 39 precios **inventados** de extras de esmorzar                                                                |
| platos-base.js   | Tipo (1r / 2n) de 5 platos genéricos del archivo de pedidos de ejemplo                                         |

## Flujo de datos

Excel elegido por el usuario → `PAG.leer` (en memoria) → `XIO.abrir` (SheetJS) → reglas puras → pantalla → exportación (`xlsx-escritura.js`, `Blob` y descarga) → ficha en el historial (`ALMACEN.hist`: cifras en `localStorage`, copia del Excel en IndexedDB salvo el de esmorzar).

## Excel con estilo, gráficos y parche sin librerías

SheetJS CE lee y escribe datos, pero no escribe estilos ni gráficos. Los tres Excel exportados se generan con código propio (ZIP + XML de Office Open, gráficos nativos de línea y columnas). El full anual se **parchea**: se descomprime, se cambian solo las 4 celdas de cifras del mes y se vuelve a comprimir, con el libro marcado para recalcular al abrir. Las columnas se localizan por la cabecera de la fila de títulos y la fila de cada mes por su etiqueta («Octubre 2026», «Set 2026 (del 10)»…), no por una letra o un número fijo.

Los identificadores de espacio de nombres (Office Open, SVG) no son direcciones que se visiten: se componen en el código para que un auditor de URLs no los confunda con un recurso externo. No generan ninguna petición.

## Librerías (lib/)

| Archivo                       | Versión | Licencia   | SHA-256                                                            |
| ----------------------------- | ------- | ---------- | ------------------------------------------------------------------ |
| xlsx.full.min.js (SheetJS CE) | 0.20.3  | Apache-2.0 | `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41` |

SheetJS solo se usa para **leer** Excel. Detalles de origen en `lib/LEEME.md`.

## Seguridad

- CSP en cada página (`default-src 'none'`, `connect-src 'none'`, sin scripts externos ni en línea).
- DOM sin `innerHTML` con datos: `BR.el` y `textContent`. Lo leído de un Excel o del navegador se valida antes de usarse.
- Lectura segura: un Excel con más de 50.000 filas, 300 columnas o 2.000 partes, o que descomprimido pase de 100 MB por parte, se rechaza con un mensaje antes de leerlo (S-01, S-02). Las cantidades, fechas y precios absurdos no se cuentan y se avisan (S-06…S-10).
- Con la vista previa de impresión abierta, el resto de la página queda inerte (`fondoInerte` en `menjador.js`): el Tab no se escapa detrás de ella.
- Impresión: se rellena un bloque propio con `textContent` y se imprime con `window.print()`.

## Presentación

| Archivo                                                             | Qué es                                                                                                                                        |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `css/brigada.css` → `css/tokens.css` → `css/ui.css` → `css/app.css` | En este orden: base, paleta y medidas (acento verde azulado, clase `app--motor` en el `<body>`), carcasa y componentes, y lo propio de la app |
| `js/iconos.js`                                                      | Iconos SVG propios (`BR.icono`, `data-ico`); se carga justo después de `brigada.js`                                                           |
| `js/pasos.js`                                                       | Barra de pasos: `PASOS.pon(actual, notas)`; cada módulo dice en qué paso está según su estado real                                            |
| `img/firma-rr.svg`                                                  | Firma con las iniciales «RR» (sin otros datos)                                                                                                |

Carcasa de cada página: barra lateral (módulos agrupados en «Treball» y «Consulta», «Sense connexió»), cabecera (migas, título = contexto real, archivo cargado, fecha) y contenido en tarjetas. En impresión la carcasa desaparece (`@media print`) y sale solo el cartel / tiquet / hojas A4. Las hojas A4 de la comanda son papel: blanco y negro, no siguen el tema de pantalla.
