# Ficha del problema · Racions Menjador

## El problema

Cada día el comedor necesita un cartel A4 apaisado con los platos del día (1 a 3 primeros y 1 a 3 segundos) y la ración de cada uno (p. ej. «2 cullerades»). La rotación de menús está en un Excel por semanas; hacer el cartel a mano es lento y la ración se decide siempre igual según el tipo de plato. La app propone los platos del día desde la rotación, sugiere la ración y genera el cartel listo para imprimir. Si sale mal: un cartel con una ración equivocada o con un plato que no toca se pone delante de los comensales.

**Quién y cuándo:** cocina, cada día lectivo antes del servicio.
**Hoy se hace así:** abrir la app, cargar la rotación una vez, comprobar plato y ración del día (propuestos), comprobar la fecha e imprimir.
**Errores que ya han pasado:** los que cubren las pruebas: `CASOS_PRUEBA.md`.

## Entradas y salidas

|         | Qué                                                     | Quién / para quién | Detalle                                                                                                                                                                                                                 |
| ------- | ------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrada | Rotación de menús (.xlsx/.xlsm), al cambiar la rotación | Cocina             | Bloques «SETMANA n» lado a lado; cada bloque: día, servicio (PRIMERO/SEGUNDO/PLANXA/VERDURA), plato. Rarezas: hojas sueltas de pruebas, platos «NADA», más de 3 platos por columna, etiquetas con espacios o minúsculas |
| Salida  | Cartel de raciones, A4 apaisado, PDF o impreso          | Comensales         | Pared del comedor                                                                                                                                                                                                       |

## Fuente que manda

La rotación (Excel) propone; lo escrito en el formulario manda. La ración sugerida es solo una ayuda editable.

## Periodo y calendario

Lunes a viernes. Sábado y domingo proponen el lunes siguiente. La semana de rotación se calcula desde un ancla del calendario («el lunes 07/09 es la semana 3») y cicla; no depende de cuántas veces se abra la app. Festivos: no se tienen en cuenta.

## Unidades

| Concepto           | Unidad                                  | Conversión                                                                            |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------- |
| Ración             | Texto libre («2 cullerades», «1 tall»…) | Tabla de gramajes calculados: líquido 150 g/cullerada, sólido 90–100 g, estofado 80 g |
| Medidas del cartel | Puntos PDF (1/72")                      | A4 apaisado = 842,25 × 595,5 pt                                                       |

## Ejemplos validados a mano

| #   | Situación | Datos                                                          | Resultado        | Validado |
| --- | --------- | -------------------------------------------------------------- | ---------------- | -------- |
| 1   | Normal    | «Crema de carbassa», PRIMERO                                   | 2 cullerades     | A mano   |
| 2   | Incómodo  | Ancla lunes 07/09/2026 = semana 3, 5 semanas; fecha 05/10/2026 | Semana 2 (cicla) | A mano   |

## Casos trampa que aplican

Qué hace la app en cada uno. Las reglas completas están en `REGLAS_NEGOCIO.md`.

| Trampa                                                              | Qué hace la app                                        | Regla |
| ------------------------------------------------------------------- | ------------------------------------------------------ | ----- |
| `#N/A` en el Excel                                                  | El plato no sale; se avisa                             | D-02  |
| Fila TOTAL / SUMA / RESUM                                           | No sale como plato; se avisa                           | D-04  |
| Etiquetas con espacios o minúsculas; cabeceras que cambian de sitio | Se leen igual; se buscan por etiqueta, no por posición | R-02  |
| Varias hojas, cambia la buena                                       | Manda la de más días                                   | R-02  |
| Semana que cruza meses / fin de semana                              | Fin de semana → lunes                                  | R-04  |
| Archivo de otro periodo                                             | No aplica: la rotación es cíclica                      | —     |
| Dinero, dietas, alergias, personas                                  | No aplican: la app no maneja ninguno                   | —     |
