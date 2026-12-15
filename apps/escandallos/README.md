# Presupuestos de catering · Escandalls

Calcula el presupuesto de un evento de catering y prepara los dos documentos que salen de él. Incluye una segunda pestaña para pedir que se active o se retire un producto en un centro.

## El problema

Cada evento (pica-pica, bocadillos, aperitivos…) necesita un presupuesto rápido. Se monta a partir de una tarifa de compras de miles de filas: hay que buscar proveedor y producto, apuntar la cantidad, sumar la mano de obra y añadir el beneficio. Si se hace a mano es fácil cobrar de menos o enseñar al cliente lo que no debe (precios de compra, margen). Y para pedir a compras que active un producto en un centro hay que rellenar a mano un Excel con una plantilla fija, con riesgo de equivocar una fecha o repetir un producto.

## Qué hace

1. **Generador de escandalls.** Se escriben los datos del evento (cliente, fecha, comensales, horas de mano de obra) y se añaden productos buscando en la tarifa; también se puede empezar por el producto y ver qué proveedor lo tiene más barato. Los totales se calculan en vivo (comida, material, mano de obra, coste, beneficio, total y total por comensal) y la app avisa de precios a 0, productos repetidos o descuadres.
2. **Dos documentos.** Un **Excel interno** con todo el detalle y un **tiquet para el cliente** (imprimible o en PDF) sin precios unitarios, mano de obra ni beneficio, con el total sin IVA.
3. **Activació de producte.** Se elige un producto de la tarifa, las fechas, incluir o excluir y el centro; se arma una ronda de hasta 20 productos y se descarga el Excel con las dos hojas de la plantilla.

La interfaz está en catalán. Todo se ejecuta en el navegador, sin red.

![El generador con cuatro líneas y la vista previa del tiquet](captura.png)

## Cómo probarla

No hay que instalar nada ni tener conexión.

1. Abre `index.html` con doble clic (Chrome o Edge). Entra en «Generador d'escandalls» o «Activació de producte».
2. La app arranca con una tarifa de demostración (`datos/tarifa.js`: 151 productos de «Proveedor A» a «Proveedor I»). Prueba, por ejemplo, a buscar «lomo» o «croqueta».
3. En `demo/` hay tres Excel para comparar:
   - `tarifa_compras_demo.xlsx`: una tarifa con el formato que lee la app (hoja `BBDD`, 10 columnas), sucia a propósito: dos tarifas del mismo producto, precios a 0 o escritos como texto, una fila «(blank)», filas vacías y una fila de TOTAL.
   - `escandall_ejemplo_demo.xlsx`: el Excel interno de un escandall de ejemplo.
   - `activacion_ejemplo_demo.xlsx`: el Excel de una ronda de activación de 5 productos.

**Limitación importante.** En esta copia falta `modulos/dialogos.js` (no estaba en la carpeta de origen, pero las páginas lo cargan). Sin él funcionan la búsqueda, el cálculo, el Excel interno, el tiquet y toda la pestaña de activación, pero no los botones «Edita», «Tiquet», «Historial» ni «Configuració» (que es donde se carga una tarifa desde Excel), ni los diálogos de confirmación. Está explicado en `docs/LIMITACIONES.md`.

## Los datos son inventados

Clientes, proveedores, productos, precios, la tarifa de mano de obra (20 € × 1,25 = 25 €/h) y los centros (`DEMO-01` a `DEMO-09`) son inventados. Los precios no corresponden a ninguna tarifa real.

## Estructura de carpetas

| Carpeta                  | Qué hay                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`, `modulos/` | Portada y páginas (generador, activación). La lógica sin pantalla está en los `*-reglas.js`; la pantalla en `escandall.js` y `activacio.js` |
| `js/`, `css/`            | Código y estilos comunes de la interfaz                                                                                                     |
| `datos/`                 | `tarifa.js`: la tarifa de demostración                                                                                                      |
| `demo/`                  | Excel de ejemplo                                                                                                                            |
| `lib/`                   | SheetJS 0.20.3 (leer y escribir Excel), copia local con su licencia (`lib/LEEME.md`)                                                        |
| `pruebas/`               | Pruebas de las reglas (`pruebas.html`) y su lanzador desde la terminal                                                                      |
| `herramientas/`          | Scripts que generan `demo/` y `datos/tarifa.js`                                                                                             |
| `docs/`                  | Reglas de negocio, funcionalidades, arquitectura, limitaciones, permisos y casos de prueba                                                  |

## Pruebas

Abre `pruebas/pruebas.html` con doble clic: salen 187 casos, todos en verde. Desde la terminal, con `playwright-core` y Chrome instalados:

```
NODE_PATH=<carpeta con node_modules de playwright-core> node --test pruebas/pruebas-navegador.test.js
```

El lanzador abre `pruebas.html` sin pantalla y falla si algún caso falla o aparece un error de consola.

## Regenerar los datos de demostración

```
python3 herramientas/generar_tarifa_demo.py   # crea demo/tarifa_compras_demo.xlsx
node herramientas/generar-demo.js             # crea datos/tarifa.js y los otros dos Excel
```

## Notas

- El Excel interno se escribe con código propio (SheetJS no escribe estilos) y no se ha abierto en Excel real.
- Desarrollo con IA.
