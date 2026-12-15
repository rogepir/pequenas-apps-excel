# Funcionalidades · Motor RR

## Números final de mes (`modulos/vendes.html`)

| Función                                                                                    | Reglas     |
| ------------------------------------------------------------------------------------------ | ---------- |
| Elegir el Excel de resultados de ventas (selector o arrastrar; `.xlsx`/`.xlsm`)            | —          |
| Separar ingresos y comensales de Residència y Col·legi                                     | R-01…R-06  |
| KPIs, avisos y libro mayor día a día                                                       | R-05       |
| Avisar de correos desconocidos y clasificarlos (lista editable, solo huellas SHA-256)      | R-03, R-08 |
| Desglose del mes (sencers/mitjos Cole y Resi), Bonificació al client y menús de profesores | R-70, R-71 |
| Acumulado del año de contrato (enero → diciembre) a partir del full Calcul                 | R-72       |
| Actualizar el full Calcul (solo las celdas del mes; fórmulas y formato intactos)           | R-73…R-75  |
| Exportar el informe Excel con gráficos                                                     | R-07       |
| Archivar en el historial con copia (en el navegador, máx. 12 meses)                        | R-50       |

## Menús menjador (`modulos/menjador.html`)

| Función                                                                                           | Reglas          |
| ------------------------------------------------------------------------------------------------- | --------------- |
| Comanda por franja horaria desde los pedidos, agrupada por tipo (1r / 2n / altres)                | R-20…R-23, R-83 |
| Ajustar cantidades (+/−), corregir nombres de plato (con fusión) y cambiar el tipo de cada plato  | R-24, R-82      |
| Avisos: hora no reconocida, multiplicadores, platos sin tipo                                      | R-21, R-22      |
| Hoja de comedor: una por hora, cada comensal con su 1r y su 2n                                    | R-80, R-84      |
| Hoja de bistec (sola los viernes; otros días con casilla)                                         | R-85            |
| Vista previa A4 antes de imprimir; la letra se ajusta sola para que cada hoja quepa en una página | R-86            |
| Elegir qué hojas imprimir; imprimir con el diálogo del navegador (o «Guardar como PDF»)           | —               |
| Guardar la comanda en el historial (solo el resumen)                                              | —               |

## Números esmorzar (`modulos/esmorzar.html`)

| Función                                                                | Reglas     |
| ---------------------------------------------------------------------- | ---------- |
| Elegir mes, año y precio genérico antes de cargar                      | R-30, R-32 |
| Detectar plantas y calcular extras diarios y semanales por residente   | R-31…R-37  |
| Buscar residente o palabra y filtrar por planta                        | —          |
| Productos no reconocidos → editor del tarifario (recalcula al guardar) | R-30       |
| Productos FILLA: se ven y no se cobran                                 | R-38       |
| Descargar la factura Excel                                             | R-39       |

## Historial i comparatives (`modulos/historial.html`)

| Función                                          | Reglas    |
| ------------------------------------------------ | --------- |
| Listar, buscar, descargar la copia y eliminar    | R-51      |
| Comparativa mes a mes con gráficos y variaciones | R-52…R-54 |
| Exportar la comparativa a Excel con gráficos     | —         |
| Borrado automático de lo que supere 12 meses     | R-50      |

## Otros

| Función                                                                                            | Notas                                     |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Portada con los módulos y las pruebas                                                              | `index.html`                              |
| Pruebas de las reglas                                                                              | `pruebas/pruebas.html` (107 casos)        |
| Lectura segura: topes de tamaño, avisos de filas ignoradas, importes, fechas y cantidades absurdas | S-01…S-12                                 |
| Excel de demostración inventados y su generador                                                    | `demo/`, `herramientas/generar_excels.py` |
