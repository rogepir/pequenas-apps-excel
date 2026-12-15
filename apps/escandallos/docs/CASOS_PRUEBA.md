# Casos de prueba · Escandalls

Todos los datos son inventados. Los resultados esperados están escritos a mano o calculados a mano, nunca copiados de lo que devuelve el código.

## Dónde se ejecuta cada cosa

`pruebas/pruebas.html` (doble clic; todos en verde): **187 casos**. También se pueden lanzar sin abrir el navegador a mano:

```
NODE_PATH=<carpeta con node_modules de playwright-core> node --test pruebas/pruebas-navegador.test.js
```

(`pruebas-navegador.test.js` abre `pruebas.html` con playwright-core, lee la tabla de resultados y falla si algún caso falla o hay errores de consola.)

| Archivo                       | Casos | Qué cubre                                                                                                                                              |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pruebas.js`                  | 46    | Datos de prueba (D), un caso por regla (C), trampas (T), tarifa propia y producto primero (R-24…R-26), carga a demanda de SheetJS y arreglos de código |
| `pruebas-seguridad.js`        | 24    | `.json`, tarifa, .xlsx, historial y Excel interno hostiles                                                                                             |
| `pruebas-guardado.js`         | 11    | R-46 y R-47 contra un almacén falso                                                                                                                    |
| `pruebas-activacio.js`        | 33    | Reglas de la ronda, fechas, centros, ficha                                                                                                             |
| `pruebas-activacio-salida.js` | 41    | Filas de las dos hojas, nombre del archivo, texto sucio                                                                                                |
| `pruebas-excel-activacio.js`  | 32    | El .xlsx de activación con SheetJS                                                                                                                     |

`pruebas/datos-prueba.js` contiene la tarifa inventada que usan los casos D1 a D4.

## Datos de prueba (D)

| #   | Entrada                                                                           | Resultado esperado                                                          | Regla(s)   |
| --- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------- |
| D1  | 10 filas de tarifa inventada (duplicados, un precio ilegible, una fila «(blank)») | 9 productos, 5 proveedores, 1 precio a 0, 1 fila descartada; «arroz» a 15,4 | R-12, R-13 |
| D2  | Búsquedas por proveedor y por producto                                            | Sin acentos ni mayúsculas, ordenadas, con límite                            | R-14       |
| D3  | «arroz» en dos proveedores                                                        | 1 artículo, ofertas 15,4 y 16,35 (del más barato al más caro)               | R-26       |
| D4  | Presupuesto con las claves antiguas (sin `nom_tiquet` ni `visible_tiquet`)        | Se abre con valores por defecto                                             | R-16       |

## Un caso por regla (a mano)

| #   | Regla      | Entrada                                                                                | Esperado                                          |
| --- | ---------- | -------------------------------------------------------------------------------------- | ------------------------------------------------- |
| C1  | R-06       | 0,125 · 0,375 · 2,675 · 1,005 · 46,875                                                 | 0,12 · 0,38 · 2,67 · 1,00 · 46,88                 |
| C2  | R-06       | 1234567,891 y −2,5                                                                     | «1.234.567,89 €» y «-2,50 €»                      |
| C3  | R-01…R-05  | 2×10 € comida, 1×5 € material, 8 h × 25, 20 %, 10 PAX                                  | 20 · 5 · 200 · 225 · 270 · 45 · 27                |
| C4  | R-02       | Valores de fábrica                                                                     | 20 × 1,25 = 25 y 20 %                             |
| C5  | R-05       | PAX 0                                                                                  | Total/PAX = 0, sin división por cero              |
| C6  | R-11       | 120 €/millar; 250 €/millar y 200 uds                                                   | 12 €/centena, 0,12 €/ud; 50 € de las tres formas  |
| C7  | R-08       | BANDEJA BLANCA 18X18 CARTON, CONJUNTO 4 CUBIERTOS…, ACEITE DE OLIVA VIRGEN EXTRA 10ML… | Bandeja, Cubiertos, Aceite de oliva virgen extra… |
| C8  | R-09, R-10 | Ocultar y renombrar líneas                                                             | El total no cambia                                |
| C9  | R-10       | Dos formatos de servilletas                                                            | «Servilletas» una vez                             |
| C10 | R-12       | Tarifas con fechas distintas / misma fecha                                             | Gana la más reciente / la última fila             |
| C11 | R-13       | Precio vacío o «x»; «(blank)»                                                          | Precio 0 contado; fila descartada                 |
| C12 | R-14       | «agu», «cafe»                                                                          | Encuentra ÀGUES, CAFÈ                             |

## Casos trampa

| #   | Trampa                                                            | Entrada                                      | Comportamiento esperado                                             |
| --- | ----------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------- |
| T1  | Precio 0                                                          | Línea a 0 €                                  | Aviso R-17, no bloquea                                              |
| T2  | Doble conteo                                                      | Mismo producto dos veces                     | Aviso R-18                                                          |
| T3  | Sin PAX/horas; tarifa vieja                                       | —                                            | Avisos R-19, R-20                                                   |
| T4  | Cuadre                                                            | Total por dos caminos                        | Cuadra; si no, no se exporta                                        |
| T5  | Redondeo                                                          | 12 × 0,3333 € + 7 × 0,5 €                    | Aviso de redondeo; con importes redondos, ninguno                   |
| T6  | Números a mano                                                    | «12,5», «4.5», «1.000.5», vacío, «abc», «-3» | 12,5 · 4,5 · error · error · error · −3                             |
| T7  | Dato ilegible en un presupuesto guardado                          | Cantidad «mucho»                             | Error claro (no NaN)                                                |
| T8  | Archivo que no es un presupuesto                                  | `[]`, texto, `null`                          | Rechazado con mensaje                                               |
| T9  | HTML en cliente, evento, producto                                 | `<img onerror=…>`                            | Texto; sin elementos ni atributos peligrosos                        |
| T10 | Privacidad del tiquet                                             | 80 uds a 3 €, 8 h, beneficio                 | El tiquet no muestra cantidades, precios, mano de obra ni beneficio |
| T11 | Excel: fórmula en texto                                           | Cliente `=HYPERLINK("http://example.com/x")` | Va como texto                                                       |
| T12 | Horas negativas, PAX «abc», cantidad inválida, precio 0 en manual | —                                            | Campos en rojo, export bloqueado / línea rechazada                  |
| T13 | Excel sin hoja BBDD como tarifa                                   | Un .xlsx cualquiera                          | «El fitxer no té el full 'BBDD'…»                                   |

## Tarifa propia y producto primero

| Prueba    | Regla | Entrada                                                                        | Resultado esperado                                                           |
| --------- | ----- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| R-26 (C1) | R-26  | «lomo» con LOMO DE CERDO en 3 proveedores (precios distintos y uno sin precio) | 1 artículo; ofertas de la más barata a la más cara, la «sense preu» al final |
| R-26 (C2) | R-26  | «LÓM» (acento y mayúsculas)                                                    | LOMBARDA y LOMO DE CERDO, por orden alfabético                               |
| R-26 (C3) | R-26  | límite 1; texto sin coincidencias                                              | 1 resultado; lista vacía                                                     |
| R-25 (C4) | R-25  | Tarifa A → B (1 precio cambia, 1 nuevo, 1 desaparece)                          | cambian 1 · nuevos 1 · desaparecen 1 · iguales 3                             |
| R-25 (C5) | R-25  | Sin tarifa anterior                                                            | todo nuevo                                                                   |
| R-24 (C6) | R-24  | Tarifa con índice de proveedor roto, precio «abc», vacía, null                 | se rechaza; la buena se acepta                                               |
| R-24 (T1) | R-24  | La tarifa con el formato de la carpeta                                         | válida                                                                       |

## Seguridad (`pruebas-seguridad.js`)

Cubre: «0x10» como precio, negativos y 1e308, columna nueva delante del Excel (se lee por cabecera), filas TOTAL/SUBTOTAL/SUMA, caracteres invisibles, nombres de 5.000 letras, un código `__proto__`, `.json` raros (no se abren vacíos), copia del historial abierta como presupuesto, historial corrupto, texto que empieza por `=` (va con `quotePrefix`), precio 5e-324 (suelo de 1e-6).

## Guardar solo con «Desa» (R-46, R-47)

| Caso | Hago                                                                          | Debe pasar                                                          |
| ---- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| a    | Escribo cliente, añado 2 líneas, edito una                                    | Historial **vacío**. Chip ámbar «Canvis sense desar»                |
| b    | Genero el Excel y pulso Imprimeix                                             | El historial sigue **vacío**; el mensaje avisa de que no está desat |
| c    | «Desa» → cambio el PAX → «Desa» ×3                                            | **1** elemento, con el último PAX, mismo id                         |
| d    | «Desa com a còpia»                                                            | **2** elementos; el primero intacto                                 |
| e    | «Buida-ho tot» y «Desa»                                                       | Es uno **nuevo** (no pisa el que se editaba)                        |
| f    | Guardo 3 veces con el historial en el tope de 500                             | Siguen 500                                                          |
| g    | Abro un .json de disco mientras trabajo con uno del historial, y pulso «Desa» | Se guarda como **nuevo**: el del historial no se pisa               |

## Activació de producte (R-27 … R-45)

Datos inventados (productos de prueba, centros `DEMO-01`…`DEMO-09`, ningún nombre de persona). Las pruebas cubren: tope de 20, repetidos, fechas (formatos, calendario, fin anterior a inicio, fin vacío = `-`), incluir/excluir sin defecto, una fila por producto, código de centro en todas las filas, centros, el centro recordado y el manipulado, nombre del archivo, ficha y precio 0, texto sucio (`=`, `+`, `@`, `<script>`, 201 letras), ronda siguiente vacía (R-28), `hayPendiente`, y el .xlsx (dos hojas de 9 y 6 columnas, solo texto, ni una fórmula en el XML, anchos, descarga con promesa que nunca rechaza). Los títulos de las hojas se comparan con la plantilla escrita a mano, salvo 2 pruebas cuyos títulos salen de las constantes.

## Prueba manual sugerida con los Excel de `demo/`

| Hago                                                                                              | Debe pasar                                                                                          |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Abrir `index.html` → Generador y buscar «lomo»                                                    | Salen artículos de la tarifa de demostración con sus proveedores, del más barato al más caro        |
| Añadir 4 líneas, 40 PAX, 6 h                                                                      | Totales en vivo; sin errores en rojo                                                                |
| «Genera l'Excel intern»                                                                           | Se descarga un `.xlsx`; se puede abrir con el de `demo/escandall_ejemplo_demo.xlsx` como referencia |
| Abrir «Activació de producte», elegir un centro, añadir un producto con fecha de inicio e INCLUIR | La ronda muestra 1 línea; «Genera l'Excel» descarga las hojas `Solicitud` y `Importación`           |
