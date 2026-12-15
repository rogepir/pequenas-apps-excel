# Casos de prueba · Racions Menjador

Se ejecutan en `pruebas/pruebas.html` (doble clic; todos en verde) o, sin abrir el navegador a mano, con `node pruebas/ejecutar-pruebas.js` (ver el README). Solo hay nombres de platos inventados, ningún dato personal. El resultado esperado de cada caso está calculado a mano, no copiado de lo que devuelve el código.

## Un caso por regla

| #   | Regla      | Entrada                                                    | Esperado                                                                                                        |
| --- | ---------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| C1  | R-01       | "Crema de carbassa", PRIMERO                               | 2 cullerades                                                                                                    |
| C2  | R-01       | "Lluç a la planxa", SEGUNDO                                | 1 tall                                                                                                          |
| C3  | R-01       | "Sopa de peix", PLANXA                                     | 1 unitat (la planxa manda)                                                                                      |
| C4  | R-01       | "Plat estrany": PRIMERO / SEGUNDO / POSTRES                | 2 cullerades / 1 unitat / vacío                                                                                 |
| C5  | R-06       | n = 3, 2, 1 filas                                          | 86,01 / 123,4 / 123,4 pt ((292,07 − 2·17,02)/3 = 86,01)                                                         |
| C6  | R-08       | 02/09/2026, 01/04/2027, 31/08/2026, 15/03/2026, 05/10/2026 | "2 de setembre de 2026", "1 d'abril de 2027", "31 d'agost de 2026", "15 de març de 2026", "5 d'octubre de 2026" |
| C7  | R-07       | 1 plato "Sopa"/"2 cullerades" en caja de 123,4 pt          | Cuerpo 42 (tope); con un nombre largo en otra caja, el común baja                                               |
| C8  | R-05       | 1 plato + 2 filas vacías o de espacios                     | 1 caja                                                                                                          |
| C9  | R-04       | Ancla lunes 07/09/2026 = sem. 3, 5 semanas                 | 23/09 → 5 · 05/10 → 2 · 07/09 → 3                                                                               |
| C10 | R-04       | 12/09/2026 (sáb), 13/09 (dom), 11/09 (vie)                 | 14/09 · 14/09 · 11/09                                                                                           |
| C11 | R-04       | Cambio de hora (23→30/03/2026)                             | La semana avanza 1 (no se desplaza)                                                                             |
| C12 | R-04       | Ancla lunes 02/11/2026 = sem. 2, 4 semanas; ocho fechas    | 2, 3, 4, 1, 2 (noviembre), 1 y 4 (antes del ancla), 2 (01/01/2027)                                              |
| C13 | R-01       | Seis platos inventados                                     | 2 cullerades, 3-4 cullerades, 1 pinça, 2 unitats, 1 tall, 2-3 cullerades                                        |
| C14 | R-05, R-08 | 2 + 2 platos, 24/11/2026                                   | 4 cajas, título, «RACIONS» y «24 de novembre de 2026» en el cartel                                              |

## Casos trampa

| #   | Trampa                                       | Entrada                               | Esperado                                                   |
| --- | -------------------------------------------- | ------------------------------------- | ---------------------------------------------------------- |
| T1  | Platos "NADA", "X", "-", vacío               | 6 filas de ese estilo                 | No salen                                                   |
| T2  | Etiquetas con minúsculas y espacios          | "setmana 2", " dilluns ", " primero " | Se reconocen                                               |
| T3  | Más de 3 platos (A1)                         | 4 primeros                            | Salen 3, el 4º se avisa                                    |
| T4  | Servicio desconocido (A2)                    | "POSTRES / Fruita"                    | Aviso, no se pierde en silencio                            |
| T5  | `#N/A` como plato (D-02)                     | "#N/A"                                | No sale; aviso                                             |
| T6  | Excel que no es rotación                     | Hoja sin SETMANA                      | Mensaje claro, no pantalla en blanco                       |
| T7  | Hoja vacía / filas nulas                     | `[[], [null, []]]`                    | Mensaje claro, sin romper                                  |
| T8  | `<img onerror=…>` y `=1+1` como plato (D-03) | Texto con HTML                        | Se pinta como texto, sin elementos ni atributos peligrosos |
| T9  | Nombre de 80 letras sin espacios             | "AAAA…"                               | Cuerpo mínimo 8 pt, no rompe                               |

**Seguridad y robustez** (ninguno toca un cálculo): T10 error de fórmula REAL de Excel (SheetJS lo da como número 42) · T10b los 7 códigos de error · T11 fórmula sin valor guardado · T12 filas TOTAL/SUBTOTAL/Suma/Resum (D-04) · T13 espacios invisibles, tabuladores y saltos de línea · T14 plato de 500 letras recortado sin partir un emoji · T15 topes de 30 platos y 60 semanas · T16 «SETMANA» con cifra desmesurada · T17/T17b hoja con celda en XFD1048576 y hoja normal · T18 archivo vacío, png, .xls, cortado, ZIP trampa, demasiadas partes · T19 lo guardado con forma cambiada (21 variantes) · T20 topes al leer lo guardado · T21 avisos guardados limpios · T22 ancla guardada inválida · T23 singular/plural del resumen · T24 aviso A6 y que no cambia el cartel · T25 texto rarísimo en el SVG.

**Carga a demanda de SheetJS** (6 casos con un `document` de mentira): sin petición mientras nadie la necesita · dos peticiones comparten un solo script · con la librería ya cargada no se crea otro · si el script falla, todos reciben el error, se retira y se puede reintentar · un script que carga sin dejar `XLSX` es un fallo · un único `<script>` clásico con ruta fija.

## Prueba con los Excels de demo (`pruebas/ejecutar-pruebas.js`)

Además de `pruebas.html`, el ejecutor abre `modulos/cartel.html` con Chrome, carga `demo/rotacio_5_setmanes.xlsx` y `demo/rotacio_casos_rars.xlsx` y comprueba, para varios días, que los platos del formulario coinciden con `demo/RESULTADOS_ESPERADOS.md`, que salen los avisos esperados (4 primeros, `#N/A`, servicio desconocido, fila de total, fórmula sin valor) y que no hay errores en la consola.
