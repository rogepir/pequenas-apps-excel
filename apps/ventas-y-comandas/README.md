# Ventas y comandas · Motor RR

Herramienta para el cierre mensual de ventas de un comedor, la comanda diaria de cocina y los extras de desayuno por residente.

## El problema

Un comedor con dos tipos de cliente (una residencia y un colegio) trabaja con tres Excel que salen de otros programas (las ventas del mes, los pedidos del día y la guía de servir de cada planta) y con una hoja anual de contabilidad. Cada mes hay que separar las ventas de cada cliente, calcular los extras de desayuno que se facturan a cada residente y llevar cuatro cifras a la hoja del año sin romper sus fórmulas. Cada día hay que preparar la comanda de cocina por franja horaria. Hecho a mano lleva horas y se cuelan errores de importe.

## Qué hace

1. **Números final de mes.** Lee el Excel de ventas (las columnas no son fijas: las localiza por contenido), separa ingresos y comensales de Residència y Col·legi, calcula el «Bonificació al client» y los menús de profesores, y enseña el acumulado del año de contrato (de enero a diciembre). Con la hoja anual cargada, enseña el «antes → después» y descarga una copia con solo las cuatro celdas del mes cambiadas. Exporta un informe en Excel con gráficos.
2. **Menús menjador.** Con el Excel de pedidos del día, agrupa las raciones por hora y por plato, deja ajustar cantidades y nombres, y prepara tres hojas A4 (cocina, comedor y bistec) cuya letra se ajusta sola para que quepan en una página.
3. **Números esmorzar.** Con la guía de servir y un tarifario de precios, calcula los extras de desayuno de cada residente, avisa de los productos que no reconoce y exporta la factura.
4. **Historial i comparatives.** Guarda en el navegador solo las cifras de cada cierre y las compara mes a mes.

La interfaz está en catalán. Nada sale del ordenador: no hay servidor ni conexión.

![Cierre de ventas con los datos de demostración](captura.png)

## Cómo probarla

No hay que instalar nada.

1. Abre `index.html` con doble clic (Chrome o Edge).
2. Entra en «Números final de mes» y arrastra a la vez `demo/V1_Ventas_noviembre_2026.xlsx` y `demo/C1_Calcul_2026_hasta_octubre.xlsx`.
3. Prueba también «Menús menjador» con `demo/P2_Pedidos_viernes_con_bistec.xlsx` y «Números esmorzar» con `demo/G1_Guia_de_servir_noviembre_2026.xlsx`.

`demo/RESULTADOS_ESPERADOS.md` dice qué debe salir con cada archivo. Los hay sucios a propósito (un mes que cruza el cambio de año, cancelados, devoluciones, correos desconocidos, platos sin tipo, horas ilegibles, productos sin precio).

## Los datos son inventados

Los nombres, correos, centros («Centre Demo»), precios y cifras de los Excel y del código son inventados y no se parecen a los de ningún comedor real. Los archivos de `demo/` imitan exportaciones típicas de programas de gestión y se pueden regenerar con `herramientas/generar_excels.py`.

## Estructura de carpetas

| Carpeta                  | Qué hay                                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `modulos/` | Portada y páginas de cada herramienta; las reglas de cálculo están en los `*-reglas.js`, sin tocar la pantalla, y las pantallas en `vendes.js`, `menjador.js`, `esmorzar.js`, `historial.js` |
| `js/`, `css/`            | Código y estilos comunes de la interfaz (sistema visual propio)                                                                                                                              |
| `datos/`                 | Tarifario de extras, lista de correos (solo huellas) y tipos de plato, todos de demostración                                                                                                 |
| `lib/`                   | SheetJS 0.20.3 (leer Excel), copia local con su licencia (`lib/LEEME.md`)                                                                                                                    |
| `demo/`                  | Excel de demostración y resultados esperados                                                                                                                                                 |
| `docs/`                  | Ficha del problema, reglas de negocio, arquitectura, casos de prueba, limitaciones, permisos e instrucciones de uso                                                                          |
| `pruebas/`               | `pruebas.html` (casos de las reglas) y los ejecutores `pantalla-*.prueba.js`                                                                                                                 |
| `herramientas/`          | Generador de los Excel de `demo/` (Python con `openpyxl`)                                                                                                                                    |

El código son scripts clásicos (sin módulos ni compilación) que comparten unas pocas variables globales, de modo que funciona abriendo los archivos con `file://`. Más detalle en `docs/ARQUITECTURA.md` y `docs/REGLAS_NEGOCIO.md`.

## Pruebas

En el navegador: abre `pruebas/pruebas.html` con doble clic; los 107 casos deben salir en verde.

Desde la consola (necesita Node, `playwright-core` y Chrome instalado):

```
node pruebas/pantalla-pruebas.prueba.js   # ejecuta pruebas.html y falla si alguna prueba falla
node pruebas/pantalla-demo.prueba.js      # carga los Excel de demo/ en cada pantalla y compara con demo/esperado.json
```

Las cifras de `esperado.json` las calcula el generador de la demo con su propio código, no con el de la app. Para regenerar los Excel: `python3 herramientas/generar_excels.py`.

## Limitaciones

Los Excel que escribe la app (informe, factura, comparativa y hoja anual actualizada) se han comprobado leyéndolos con otras librerías, pero no se han abierto en Excel. Probado en Chrome; otros navegadores, no. Más en `docs/LIMITACIONES.md`.
