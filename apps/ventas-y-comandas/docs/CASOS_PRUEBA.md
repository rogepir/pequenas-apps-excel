# Casos de prueba · Motor RR

Se ejecutan abriendo `pruebas/pruebas.html` en el navegador (107 casos; todos deben salir en verde) o, sin abrir nada, con el ejecutor de línea de comandos:

```
NODE_PATH=/ruta/a/node_modules node apps/ventas-y-comandas/pruebas/pantalla-pruebas.prueba.js   # pruebas.html en Chrome
NODE_PATH=/ruta/a/node_modules node apps/ventas-y-comandas/pruebas/pantalla-demo.prueba.js      # app completa con los Excel de demo/
```

Ambos usan `playwright-core` y un Chrome instalado, y fallan si alguna prueba falla o si hay errores de consola o peticiones de red.

Dos clases de pruebas:

- **A mano**: el resultado esperado está calculado a mano (tabla de abajo), nunca copiado de lo que devuelve el código. Los números salen de pensar la regla, no de ejecutar el programa. Todos los datos son inventados.
- **De pantalla con Excel de demo**: `herramientas/generar_excels.py` crea los archivos de `demo/` y, a la vez, calcula con otro código (no con el de la app) lo que debe salir con cada uno: `demo/RESULTADOS_ESPERADOS.md` (para leer) y `demo/esperado.json` (para `pantalla-demo.prueba.js`).

## A mano

| ID  | Regla     | Entrada                                                                     | Resultado esperado                                                                                     |
| --- | --------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| C1  | Formato   | 1234,5 · −0,001 · 0                                                         | `1.234,50 €` · `0,00` · `0,00 €`                                                                       |
| C2  | Redondeo  | 0,125 · 2,675 · 46,875 · 1,005                                              | 0,12 · 2,67 · 46,88 · 1,00 (la mitad exacta va al par; 2,675 y 1,005 están algo por debajo en binario) |
| C3  | SHA-256   | «abc» y «»                                                                  | Valores de referencia publicados (`ba7816bf…`, `e3b0c442…`)                                            |
| C4  | R-03      | `USUARI@RESI.DEMO.EXAMPLE` · `x@cole.demo.example`                          | Residència / Col·legi, ambos conocidos                                                                 |
| C5  | R-03      | Correo en la lista (con mayúsculas y espacio) · correo ausente              | Residència conocido · Col·legi desconocido                                                             |
| C6  | R-01/R-02 | Venta «Menú completo», 1 ud, −5 €, correo de la residencia                  | Total 5 · 1 menú · 1 comensal Residència                                                               |
| C7  | R-04      | Venta de 5 € + devolución de 5 €                                            | 0 € neto · 0 menús · 1 comensal                                                                        |
| C8  | R-01      | Solo una fila «Rechazado» y una de «Aigua»                                  | Error «cap no s'ha pogut interpretar»                                                                  |
| C9  | R-02      | «Medio menú» de un colegio y un «Entrepà» de la residencia                  | El medio menú entra en Cole; el bocadillo en su cajón                                                  |
| C10 | R-03      | Correo `persona@otro.example` sin clasificar                                | Col·legi y consta en «correus desconeguts»                                                             |
| C11 | R-05      | Venta sin fecha                                                             | Suma al total; 0 días en el libro mayor                                                                |
| C12 | R-06      | 5 comensales el 30/04, 3 y 4 el 01 y 02/05                                  | Mayo (7 > 5)                                                                                           |
| C13 | R-21      | `Bistec (x3)`, `Bistec x3`, `(x3)`, `Pollastre (x0)`                        | 3 raciones · 1 · 1 · 1                                                                                 |
| C14 | R-20      | Bistec (x3) + Bistec a las 13:30, una Sopa cancelada, Sopa a las 14:00      | 13:30 → Bistec = 4; 14:00 → Sopa = 1; total 5                                                          |
| C15 | R-22      | Horas «tarde» y vacía, mismo plato                                          | Grupo «Hora no reconeguda», 2 raciones, 2 avisos                                                       |
| C16 | R-20      | Todo cancelado                                                              | Error «No hi ha cap comanda activa»                                                                    |
| C17 | R-24      | «Bistek» (2) renombrado a «Bistec» (3)                                      | Un solo plato con 5 y las dos observaciones                                                            |
| C18 | R-31/R-35 | `LLET + PA + FORMATGE` · `… + IOGURT`                                       | 0 extras · 1 extra (IOGURT)                                                                            |
| C19 | R-35      | `CEREALS + LLET + CACAU` · `2 GALETES` · `… + GALETA`                       | 0 · 0 · extra GALETA                                                                                   |
| C20 | R-38      | `TE + PA + FILLA`                                                           | 0 extras, 1 FILLA                                                                                      |
| C21 | R-30      | `FORMATGET` con FORMATGE 1 y FORMATGET 2 · `IOGURT` sin precio (genérico 3) | 2 reconocido · 3 (genérico) no reconocido                                                              |
| C22 | R-32      | Abril 2026 · febrero 2028                                                   | 30 d, 4,2857 sem. · 29 d, 4,1429 sem.                                                                  |
| C23 | R-33/R-34 | IOGURT diario + 2 XOCOLATINA, abril 2026, genérico 1                        | 30 + 2 × 1 × 4,2857 = 38,57 €; IOGURT no reconocido                                                    |
| C24 | R-36      | Hoja sin residentes                                                         | Error que lista las pestañas                                                                           |
| C25 | R-61/R-62 | 80/10 Cole y 20/40 Resi; tarifas 1 / 2 y equivalencia 0,5                   | Bonificación 100 + 100 = 200 € · profesores 80 + 5 = 85                                                |
| C26 | R-61      | Mes sin cifras                                                              | Bonificación y profesores vacíos                                                                       |
| C30 | R-51      | Buscar «maig»; módulo ventas; «JUNY»                                        | 2 informes (más reciente primero) · 2 · 1                                                              |
| C31 | R-50      | A 20/11/2027, informes del 19 y 21/11/2026                                  | Caduca solo el del 19                                                                                  |
| C32 | R-52      | Detalle · «AAAA-MM-DD a …» · «Maig 2026» · vacío                            | (2026,3) · (2026,5) · (2026,5) · nada                                                                  |
| C33 | R-54      | 100→110 · 100→90 · 0→5                                                      | +10 % · −10 % · sin variación                                                                          |
| C34 | R-50      | 0 · 500 · 2048 bytes                                                        | — · 500 B · 2 KB                                                                                       |

## Datos sucios y casos trampa

| ID  | Trampa                        | Entrada                                                   | Resultado esperado                                                     |
| --- | ----------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- |
| T1  | D-03 texto con HTML o fórmula | Plato `<img src=x onerror=alert(1)>` y observación `=1+1` | Se guardan tal cual como texto; no aparece ninguna imagen en la página |
| T2  | D-01 fila TOTAL               | Guía con residente y fila TOTAL                           | 1 residente                                                            |
| T3  | Pedido sin nombre             | Menú de solo espacios + Sopa                              | 1 ración (R-23)                                                        |
| T4  | Tarifario con precio ilegible | `'0,5'`, `'abc'`, 3                                       | Solo se conserva 3 (R-30)                                              |

Si un día se descubre un caso que da mal, se añade aquí con su resultado a mano **antes** de arreglarlo.

## Año de contrato, hojas de comedor y de bistec

| ID      | Regla | Entrada                                                                                   | Resultado esperado                                                                                                          |
| ------- | ----- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| C35–C37 | R-70  | 31/12/2026 y 01/01/2027; septiembre; etiquetas                                            | 31/12/2026 = contrato 2026 «Desembre»; 01/01/2027 = 2027 «Gener»; septiembre es una sola fila                               |
| C38–C40 | R-70  | «Fecha Entrega» ≠ fecha de contabilización; sin esa columna; devolución y venta sin fecha | manda la entrega; sin columna se usa la mayor fecha; la devolución resta; sin fecha se cuenta aparte                        |
| C41–C44 | R-73  | Lectura del full Calcul (año, parámetros, filas y cifras); archivo que no es el Calcul    | año 2026; columnas de cifras C–F localizadas por cabecera; filas del mes por su etiqueta; error que explica qué se esperaba |
| C45–C47 | R-72  | set 258/124 + octubre 355/142 (sencers/mitjos)                                            | 613 sencers, 266 mitjos, 1145 € de retorno (tarifas 1 / 2), 568 menús de profesores; al aplicar noviembre sube a 3 meses    |
| C48–C50 | R-74  | Selección por defecto; septiembre; solo las filas del año del full                        | mes principal marcado; septiembre las dos mitades; el resto no se escribe                                                   |
| C51–C52 | R-81  | «30/9/2026 14:00:00», «2026-11-27 13:00», «tarde»; 27/11/2026                             | fechas ISO / nada; 27/11/2026 es viernes, 26 y 25 no                                                                        |
| C53     | R-80  | Comensal sin nombre                                                                       | «nom.cognom@…» → «Nom Cognom»                                                                                               |
| C54–C55 | R-80  | Tickets con varios platos, un cancelado y (x2)                                            | 5 comensales; el cancelado no cuenta; Pollo (x2) = 2                                                                        |
| C56–C58 | R-82  | Tipo por nombre sin acentos; sugerencia; platos sin tipo                                  | «Arroz con pollo» → 1r, «Pollo con arroz» → 2n; «Paella» sin tipo se pregunta una vez                                       |
| C59     | R-83  | Franja de las 14:00                                                                       | 2n: Bistec 1 y Pollo 1; altres: Flan; el de 0 raciones no sale                                                              |
| C60–C61 | R-84  | Comedor 13:00; horas                                                                      | Àlex, Anna, Berta por orden; «Hora no reconeguda» la última                                                                 |
| C62–C63 | R-85  | Bistec por hora; qué es bistec                                                            | 13:00 Àlex; 14:00 Nom Cognom (el flan no sale); bistec/bistek/bisté sí, pollo no                                            |
| C64     | R-24  | Corregir el nombre de un plato                                                            | cambia también en la lista de comensales de esa hora (y solo en esa hora)                                                   |
| C65     | —     | 5/3/2026 09:05:03 y 25/12/2026 23:59:59                                                   | `05/03/2026`, `2026-03-05`, `09:05`, `2026-03-05T09:05:03`; `25/12/2026`, `2026-12-25`, `23:59`, `2026-12-25T23:59:59`      |
| C66     | —     | Columnas 1, 26, 27, 52, 53, 702, 703 y sus letras                                         | A, Z, AA, AZ, BA, ZZ, AAA, y lo mismo al revés                                                                              |
| C67     | —     | Tipos de plato `primer`, `segon`, `altre`                                                 | etiquetas «1r», «2n», «Altres», en ese orden                                                                                |

R-86 (ajuste a un A4) no tiene prueba unitaria porque depende del tamaño real de la página: se comprueba abriendo `demo/P3_Pedidos_dia_grande_90_por_turno.xlsx` (cada hoja cabe en un A4 con la letra reducida; con listas aún mayores se reparte en varios A4 y avisa).

## Lectura segura (`pruebas/pruebas-seguridad.js`)

Pruebas de las reglas S-01…S-12: topes de archivo y de hoja, texto de celda, errores de Excel (`#N/A`…), filas TOTAL, importes minúsculos o con espacio, fechas imposibles, multiplicadores y cantidades gigantes, precios fuera de rango, nombres de descarga y límites de lo que se guarda.

## Mensajes ante archivos que no son los esperados

Archivo de texto renombrado `.xlsx` · Excel sin pestaña «Datos» · `.xls` · pedidos todo cancelados · Excel que no es una guía de servir. Cada uno muestra un mensaje en catalán que dice qué pasa y qué se ha encontrado.

## Archivos de demo (`demo/`)

| Archivo                                                    | Para qué                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `V1_Ventas_noviembre_2026`, `V2_…enero…`, `V3_…diciembre…` | Ventas de un mes normal, de un enero que cruza el cambio de año y con rezagos |
| `C1_Calcul…`, `C2_Calcul…`                                 | Hoja anual del año de contrato a medias y vacía                               |
| `P1_Pedidos…` … `P4_Pedidos…`                              | Comanda normal, de viernes con bistec, de 90 por turno y con casos raros      |
| `G1_Guia_de_servir…`, `G2_Guia_de_servir…`                 | Guía de servir de un mes, y con productos FILLA                               |

Qué debe salir con cada uno: `demo/RESULTADOS_ESPERADOS.md`.
