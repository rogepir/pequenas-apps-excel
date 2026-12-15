# Pequeñas apps para limpiar Excels de trabajo

Soy responsable de cocina y operaciones en restauración colectiva. Buena parte del día se va en Excels que salen de
programas grandes: exportaciones de ventas, tarifas de compras, pedidos, planillas. Los programas grandes hacen
bien su trabajo, pero no resuelven los problemas pequeños de cada día: sacar cuatro cifras de un listado de
miles de filas, pasar un dato de un Excel a otro sin equivocarse, preparar un cartel o una comanda.

Estas apps hacen eso y nada más. Cada una coge un Excel sucio, lo limpia, explica lo que ha descartado y devuelve
algo útil. No son una plataforma ni sustituyen a ningún programa: son soluciones pequeñas para tareas concretas.
Las he hecho por mi cuenta, con desarrollo asistido por IA, y creo que cualquiera que conozca bien su trabajo puede
aprender a hacer herramientas así.

| App                                                       | Carpeta                   | Qué resuelve                                                                                                  | Se abre con           |
| --------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------- |
| [Presupuestos de catering](apps/escandallos/)             | `escandallos`             | Presupuestos de catering a partir de una tarifa de compras desordenada, y solicitud de activación de producto | `index.html`          |
| [Ventas y comandas](apps/ventas-y-comandas/)              | `ventas-y-comandas`       | Cierre de ventas del mes, comanda diaria de cocina y extras de desayuno                                       | `index.html`          |
| [Cartel de raciones](apps/cartel-de-raciones/)            | `cartel-de-raciones`      | El menú del día en un cartel A4, sacado de la rotación de menús                                               | `index.html`          |
| [Contratación de personal](apps/movimientos-de-personal/) | `movimientos-de-personal` | Altas, cambios de contrato y finiquitos leyendo DNI, NIE, pasaportes y permisos sin salir del ordenador       | `app/index.html`      |
| [Fichas técnicas](apps/fichas-tecnicas/)                  | `fichas-tecnicas`         | Recetas en el móvil: busca un plato, mira alérgenos y calcula cantidades                                      | `demo-web/index.html` |

En mi web portfolio se ven en uso todas menos Fichas técnicas. La web enseña además un Termómetro de Bitcoin, que es
otro proyecto mío y tiene su propio repositorio.

## Cómo probarlas

Cada app se abre con doble clic en el archivo de la tabla, en Chrome. No hace falta instalar nada ni tener
conexión: todo pasa en el propio navegador y ningún dato sale del ordenador. En la carpeta `demo/` de cada app hay
Excels de ejemplo para probarla.

Las interfaces de Presupuestos de catering, Ventas y comandas y Cartel de raciones están en catalán; el código y la
documentación, en castellano. Dentro de las apps, Presupuestos aparece como «Escandalls», Ventas y comandas como
«Motor RR» y Contratación de personal como «Movimientos de personal».

## Datos

Todo lo que hay aquí es inventado: personas, centros, proveedores, productos, correos, documentos y precios. Los
precios son números redondos a propósito, para que se vea a simple vista que no son reales. Esto es una versión de
demostración: no lleva datos ni plantillas de ninguna empresa.

## Cómo está hecho

HTML, CSS y JavaScript sin servidor. Fichas técnicas está hecha con React y se compila con Vite; la carpeta
`demo-web/` ya va compilada. El motor de lectura de Contratación de personal lo escribí primero en C# (.NET); ese código está en
`apps/movimientos-de-personal/motor-csharp/` y `app/` es su versión para navegador.
Cada app lleva su README con la estructura de carpetas y cómo pasar sus pruebas. Detalle en
[ARQUITECTURA.md](ARQUITECTURA.md).

```
npm install          # herramientas de desarrollo (lint, formato, pruebas de pantalla)
npm test             # pruebas de todas las apps (las de navegador usan Chrome; ruta con CHROME_PATH)
npm run lint
```

Los Excels de demo se generan con los scripts de `apps/<app>/herramientas/` (Python 3 y openpyxl).

## Licencia

Código bajo licencia MIT (ver [LICENSE](LICENSE)). Las librerías de terceros de cada carpeta `lib/` (SheetJS, ExcelJS,
tesseract.js, pdf.js, Poppins) mantienen su propia licencia, incluida junto a ellas.
