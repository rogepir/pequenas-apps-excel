# Ficha del problema · Escandalls

> Ficha deducida del código de la app. Todos los datos de ejemplo de esta carpeta son inventados.

## El problema en 3–5 frases

Cada evento de catering (pica-pica, bocadillos, aperitivos, pasteles…) necesita un presupuesto rápido. Se monta con una tarifa de compras de miles de filas: se elige proveedor y producto, se indica la cantidad, se suma la mano de obra y un 20 % de beneficio. Salen dos documentos: un **Excel interno** con todo el detalle y un **tiquet para el cliente** sin precios unitarios, sin mano de obra y sin beneficio, con el total **sin IVA**. Si sale mal: se cobra de menos (pérdida) o de más (cliente enfadado), o el cliente ve lo que no debe (precios de compra, margen).

## Quién la usa y cuándo

| Persona / puesto                    | Cuándo                                      | Para qué                    |
| ----------------------------------- | ------------------------------------------- | --------------------------- |
| Cocina / responsable de operaciones | Cada vez que un cliente pide un presupuesto | Sacar el precio y el tiquet |

## Hoy se hace así (paso a paso)

1. Datos del evento (cliente, evento, fecha, comensales, horas de mano de obra).
2. Buscar proveedor y producto, cantidad; marcar si es material.
3. Revisar totales; generar Excel interno y PDF del cliente.
4. El presupuesto solo se guarda al pulsar «Desa» (R-46); generar el Excel o imprimir no lo archiva.

## Errores que ya han pasado

- Algunos Excel antiguos no sumaban la mano de obra al total: el cálculo sigue la regla confirmada (coste = productos + mano de obra).

## Entradas

| Archivo                               | Quién lo genera       | Frecuencia | Hoja / columnas clave                                                                                                                         | Rarezas                                                                                                                                                                                    |
| ------------------------------------- | --------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tarifa de compras (`.xlsm` o `.xlsx`) | Compras / proveedores | Anual      | Hoja `BBDD`, 10 columnas: COD_PROVEEDOR, PROVEEDOR, COD_ARTICULO, ARTICULO, COD_ART_PROV, ARTICULO_PROV, FECHA_DESDE, FECHA_HASTA, PRECIO, UM | Varias tarifas por producto (se usa la más reciente); algunos precios a 0; UM mezcladas (KG, KILOGRAMO, UN, UNIDAD, CAJA, PACK, MILLAR…); casi todas con FECHA_HASTA ya pasada (no se usa) |
| Presupuestos guardados (.json)        | La propia app         | A demanda  | JSON de la app                                                                                                                                | Los antiguos no tienen nombre de tiquet                                                                                                                                                    |

## Salidas

| Documento          | Para quién  | Formato          | Dónde se usa después |
| ------------------ | ----------- | ---------------- | -------------------- |
| Excel interno      | Uso interno | .xlsx con estilo | Archivo interno      |
| Tiquet del cliente | Cliente     | A4 / PDF         | Se envía al cliente  |

## Fuente que manda

La tarifa manda para los precios de producto; lo escrito en pantalla (cantidades, tipo, nombre en el tiquet) manda sobre el automático. Mano de obra y beneficio: los de Configuració. No hay periodo: un presupuesto por evento; la tarifa es anual.

## Unidades

| Concepto           | Unidad                                                               | Conversión                                                                                |
| ------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Producto de tarifa | La UM de la tarifa (kilogramo, unidad, caja, pack, estuche, docena…) | La cantidad se escribe en esa UM. Solo el MILLAR se convierte (centena ÷10, unidad ÷1000) |
| Mano de obra       | Horas totales (personas × horas)                                     | Tarifa 25 €/h (20 × 1,25, valores de demostración)                                        |

## Ejemplos validados a mano

| #   | Situación | Datos                                            | Resultado correcto                          | Cómo se comprueba           |
| --- | --------- | ------------------------------------------------ | ------------------------------------------- | --------------------------- |
| 1   | Normal    | 2 × 10 € comida + 1 × 5 € material + 8 h, 10 PAX | Coste 213,00 €, total 255,60 €, 25,56 €/PAX | Calculado a mano; prueba C3 |
| 2   | Incómodo  | 3 centenas de bandejas a 120 €/millar            | 36,00 € de línea                            | Calculado a mano; prueba C6 |

## Casos trampa que aplican

| Trampa                                                              | Pregunta                                              | Respuesta                                                                                            | → Regla          |
| ------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------- |
| 1.1 Envase vs unidad / UM distinta                                  | ¿Una CAJA o un PACK se pide por cajas o por unidades? | No se convierte: la cantidad va en la UM de la tarifa (se muestra al lado)                           | R-11             |
| 1.1 Precio unitario derivado (÷10 / ÷1000)                          | ¿Cuántos decimales?                                   | Sin redondear; 3 en pantalla, 4 en Excel                                                             | R-06, R-11       |
| 1.2 ¿Redondear cada línea o el total?                               | ¿Qué manda?                                           | Se calcula sin redondear y se redondea al mostrar; se avisa de la diferencia de céntimos             | R-06, R-21       |
| 1.2 IVA                                                             | ¿Tipo y base?                                         | No se aplica IVA                                                                                     | R-04             |
| 1.3 Precio 0 o vacío                                                | ¿Gratis o falta el dato?                              | Nunca precio por defecto: aviso. Precio ilegible, negativo o absurdo también vale 0 y se cuenta      | R-13, R-17       |
| 1.3 Cambio de precio / tarifas caducadas                            | ¿FECHA_DESDE o FECHA_HASTA?                           | FECHA_DESDE más reciente; FECHA_HASTA no sirve (casi toda pasada). Aviso por tarifa de más de un año | R-12, R-20       |
| 1.1 Doble conteo                                                    | ¿Mismo producto dos veces?                            | Aviso                                                                                                | R-18             |
| 6 Excel: cabeceras que cambian, errores, hoja correcta, filas TOTAL | ¿Qué hoja manda?                                      | La hoja BBDD; cabeceras comprobadas (por nombre si están todas); filas TOTAL fuera                   | R-12, R-22, D-04 |
| 6 Texto con `<script>` o `=fórmula`                                 | —                                                     | Siempre texto                                                                                        | D-03             |
| Dietas, alergias, personas                                          | No aplican                                            | —                                                                                                    | —                |

## Dudas abiertas

- [ ] Comprobar con escandalls reales (que no forman parte de este repositorio) que los totales coinciden.
- [ ] Decidir si el redondeo por línea o por total es el que quiere administración (hoy se avisa de la diferencia de céntimos).

## Pestaña «Activació de producte» (F-2c)

**El problema en 3–5 frases.** Para que compras active (o retire) un producto en un centro hay que mandarle un Excel con una plantilla fija. Rellenarlo a mano, fila a fila, lleva tiempo y es fácil equivocar una fecha, olvidar el código de centro en alguna fila o repetir un producto. La pestaña lo monta desde la misma tarifa: se elige el producto, se ponen las fechas y la acción, y sale el Excel con las dos hojas. Se manda por rondas de hasta 20 productos.

**Quién y cuándo.** Cocina / responsable de operaciones, cuando un producto entra o sale de un centro.
**Entradas.** La tarifa (la de la carpeta o la propia del navegador) y lo que escribe la persona: fecha de inicio, de fin (opcional), incluir o excluir, centro.
**Salida.** `aaaa-mm-dd activacio productes.xlsx`, dos hojas: `Solicitud` (una fila por producto, 9 columnas) y `Importación` (solo los títulos, 6 columnas). Se descarga y la persona lo manda.
**Fuente que manda.** La tarifa para códigos, nombres y precio; lo escrito en pantalla para fechas, acción y centro. El centro sale de una lista de 9 (inventados: `DEMO-01` a `DEMO-09`), nunca de texto libre.

**Ejemplos validados a mano** (dados por el autor):

| #   | Situación | Datos                                                     | Resultado correcto                                                                                                               |
| --- | --------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Normal    | 3 productos, centro `DEMO-08`, inicio 04/12/2026, sin fin | 3 filas; `DEMO-08` y `Colegio Cumbres de Cartón (demo) DEMO-08` en las 3; fin `-`; archivo `2026-12-07 activacio productes.xlsx` |
| 2   | Incómodo  | Producto 21 en la misma ronda                             | No entra; la ronda sigue en 20; se avisa                                                                                         |
| 3   | Incómodo  | Fin con errata (`31/02/2027`)                             | Se rechaza; **no** se pone `-` (activaría el producto para siempre)                                                              |

**Casos trampa que aplican.** Precio 0 (aviso, no bloquea: R-41); producto repetido (R-37); fin anterior al inicio (R-31.1); texto de la tarifa que empieza por `=`, `+`, `-` o `@` (siempre texto: R-42); código de centro solo en la primera fila (R-34); centro guardado que ya no está en la lista (R-36).

**Dudas abiertas.** La plantilla vacía definitiva (títulos exactos de las columnas, y si fechas y códigos son texto). Hasta entonces los títulos son provisionales y la pantalla lo avisa siempre. Supuestas pendientes de confirmar: R-29, R-30.1, R-31.1, R-32.1, R-37, R-39, R-42, R-43 y R-45 (con R-40.1).
