# Ficha del problema · Motor RR

Todos los datos de este repositorio (Excel de demo, correos, precios, nombres de residentes y de centros) son inventados. La app se escribió pensando en una cocina de colectividades con dos tipos de cliente (una residencia y un colegio), y aquí aparecen como «Residència» y «Col·legi» de un «Centre Demo».

## El problema

La cocina trabaja con tres Excel que salen de otros programas (el programa de ventas, el programa de pedidos y una guía de servir de la residencia) y con un full anual de contabilidad. Cada mes hay que auditar las ventas separando Residència y Col·legi, calcular los extras de desayuno que se facturan a cada residente, preparar cada día la comanda de cocina y llevar cuatro cifras al full de contabilidad. Hecho a mano da errores de importe (se factura de más o de menos) y lleva horas. Si sale mal: facturas equivocadas, un plato que no se pide o un full con fórmulas rotas.

## Cómo se hace con la app

1. **Números final de mes**: se sube el Excel de resultados del programa de ventas; la app separa ingresos y comensales de Residència y Col·legi y exporta un informe.
2. **Menús menjador**: se sube el Excel de pedidos del día; sale la comanda por franja horaria, se ajusta a mano y se imprime.
3. **Números esmorzar**: se elige el mes y se sube la guía de servir; se calcula el extra de cada residente y se exporta la factura.
4. **Calcul del año de contrato** (enero → diciembre): de las ventas del mes salen sencers y mitjos de Cole y Resi, el «Bonificació al client» y los menús de profesores, con el acumulado del año; se actualiza el full de contabilidad (4 cifras por mes) sin tocar fórmulas. Está dentro de «Números final de mes».
5. **Historial i comparatives**: todo lo generado queda guardado y se compara mes a mes.

## Entradas

| Archivo                                      | Frecuencia | Hoja / columnas clave                                                                                                                                                                                | Rarezas                                                                           |
| -------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Resultados del programa de ventas (`.xlsx`)  | Mensual    | Pestaña que contiene «Datos»; sin columnas fijas: código de centro `DEMO01`, correo, importes, producto                                                                                              | Ventas en negativo, devoluciones en positivo, fechas como texto o número          |
| Pedidos diarios (`.xlsx`)                    | Diaria     | Primera hoja: Comensal, Email, Menú, Hora entr., Estado, Observ.                                                                                                                                     | «Cancelado», hora vacía, `Plato (x3)`                                             |
| Guía de servir (`.xlsx`)                     | Mensual    | Una hoja por planta (`Planta 1`…`Planta 4`): RESIDENT, DIETA, ESMORZARS, XOCOLATINA, BOLLITO, PASTA                                                                                                  | Cabecera que no está en la primera fila; texto libre de esmorzar con abreviaturas |
| Calcul del año de contrato (`Calcul_….xlsx`) | Anual      | Primera hoja: meses en la columna B (con año; septiembre dos filas), cifras en C–F (localizadas por las cabeceras «Sencers Cole», «Mitjos Cole», «Sencers Resi», «Mitjos Resi»), parámetros en G6–G8 | Fórmulas y formato que no se pueden romper                                        |

## Salidas

| Documento              | Formato              | Para qué                |
| ---------------------- | -------------------- | ----------------------- |
| Informe de vendes      | `.xlsx` con gráficos | Archivo interno         |
| Comanda de cocina      | Impresión A4         | Se cuelga en cocina     |
| Factura de esmorzars   | `.xlsx`              | Se envía para facturar  |
| Full anual actualizado | `.xlsx`              | Se envía a contabilidad |
| Comparativa            | `.xlsx` con gráficos | Seguimiento mes a mes   |

## Fuente que manda

Lo que viene del Excel original manda sobre todo lo demás; lo escrito en pantalla (correcciones de platos, clasificación de correos, precios del tarifario) manda sobre lo automático. Tarifa de retorno y equivalencia: las del propio full anual.

## Periodo y unidades

Mensual: los extras de desayuno se multiplican por los días y semanas del mes elegido. La comanda es diaria. El full anual es del **año de contrato**, de enero a diciembre: una fila por mes.

| Concepto            | Unidad            | Conversión                                  |
| ------------------- | ----------------- | ------------------------------------------- |
| Menú sencer / mitjà | Unidad vendida    | 1 mitjà = 0,5 sencers (editable en el full) |
| Extra diario        | Ración por día    | × días del mes                              |
| Extra semanal       | Unidad por semana | × días ÷ 7                                  |

## Ejemplos validados a mano (precios inventados)

| #   | Situación             | Datos                                                       | Resultado correcto  |
| --- | --------------------- | ----------------------------------------------------------- | ------------------- |
| 1   | Bonificació al client | 100 sencers + 50 mitjos, tarifas 1 / 2                      | 100 + 100 = 200 €   |
| 2   | Extras de esmorzar    | IOGURT diario + 2 XOCOLATINA, abril 2026, precio genérico 1 | 30 + 8,57 = 38,57 € |

## Casos trampa que contempla

| Trampa                                                  | Respuesta                                | Regla |
| ------------------------------------------------------- | ---------------------------------------- | ----- |
| Devoluciones                                            | Restan dinero y unidades, no comensales  | R-04  |
| Nombres con precio parecido (FORMATGE / FORMATGET)      | Gana el nombre más largo                 | R-30  |
| Cambio de mes / bisiesto                                | Los días del mes elegido (feb 2028 = 29) | R-32  |
| Fila TOTAL dentro de los datos                          | No se cuenta                             | D-01  |
| Excel: hoja equivocada, `.xls`, archivo que no es Excel | Mensaje claro, nunca un informe vacío    | D-02  |
| Texto con `<script>` o `=fórmula`                       | Siempre texto                            | D-03  |
| Dietas / alergias                                       | Se leen, pero no cambian el precio       | R-36  |
