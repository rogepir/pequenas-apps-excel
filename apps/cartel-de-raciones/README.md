# Cartel de raciones

Prepara cada día el cartel A4 de raciones de un comedor a partir de la rotación de menús, que vive en un Excel.

## El problema

El menú de un comedor rota cada pocas semanas y se guarda en un Excel con bloques «SETMANA 1», «SETMANA 2»… puestos lado a lado. Cada día alguien tiene que mirar qué semana toca, copiar los platos en un cartel, acordarse de cuánto se sirve de cada uno y ajustar la letra para que todo quepa en una hoja. Es un trabajo pequeño, pero se repite cada día y es fácil equivocarse de semana.

## Qué hace

1. **Lee la rotación.** Encuentra los bloques de semana por su etiqueta (aunque estén en otra fila o con mayúsculas y espacios distintos) y avisa de lo que descarta: celdas «NADA», errores de Excel, filas de total, servicios que no conoce. Recuerda la rotación en el navegador.
2. **Propone el día.** Con la fecha de hoy calcula qué semana de la rotación toca (hay que indicar una vez qué lunes fue qué semana). Sábado y domingo proponen el lunes siguiente.
3. **Prepara el cartel.** Salen los primeros y los segundos del día (hasta tres por columna) con una ración sugerida que se puede cambiar. La letra es la mayor que cabe y es la misma para todos los platos. «Imprimir / Desar PDF» saca una sola hoja A4 apaisada.

La interfaz está en catalán.

![La aplicación con el cartel del martes 15 de diciembre de 2026](captura.png)

## Cómo probarla

No hay que instalar nada ni tener conexión.

1. Abre `index.html` con doble clic (Chrome o Edge) y entra en «Cartell de racions».
2. Arrastra a la zona punteada `demo/rotacio_5_setmanes.xlsx` (o haz clic y elígelo).
3. Cambia **Setmana** y **Dia**: el formulario se rellena con los platos de esa semana y el cartel se redibuja.

`demo/rotacio_casos_rars.xlsx` está sucio a propósito (etiquetas en minúsculas, celdas vacías, un `#N/A`, un servicio desconocido, una fila de total, varias hojas…) para ver los avisos. `demo/RESULTADOS_ESPERADOS.md` dice qué debe salir con cada semana y día.

## Los datos son inventados

Los platos, la rotación y el centro («Centro Demo») son inventados. Las raciones y los gramajes de la pantalla «Gramatges» son orientativos y genéricos. La aplicación no maneja precios ni datos de personas.

## Estructura de carpetas

| Carpeta                  | Qué hay                                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.html`, `modulos/` | Portada y páginas (cartel, gramajes) con su lógica: `rotacio-reglas.js` (leer la rotación y calcular la semana), `racions-reglas.js` (ración sugerida), `cartel-reglas.js` (cajas y tamaño de letra), `cartel-dibujo.js` (SVG), `cartel.js` (pantalla) |
| `js/`, `css/`            | Código y estilos comunes de la interfaz (sistema visual propio)                                                                                                                                                                                        |
| `datos/`                 | Fondo vectorial del cartel, anchos de letra de Poppins y tabla de gramajes                                                                                                                                                                             |
| `lib/`                   | SheetJS (leer Excel) y la fuente Poppins, copias locales con su licencia (`lib/LEEME.md`)                                                                                                                                                              |
| `demo/`                  | Excels de demostración y resultados esperados                                                                                                                                                                                                          |
| `docs/`                  | Reglas de negocio, arquitectura, casos de prueba, limitaciones, instrucciones de uso                                                                                                                                                                   |
| `pruebas/`               | `pruebas.html` (casos de las reglas) y `ejecutar-pruebas.js` (las ejecuta en un Chrome sin ventana)                                                                                                                                                    |
| `herramientas/`          | `generar_demo.py`, que genera los Excels de `demo/` y `RESULTADOS_ESPERADOS.md`                                                                                                                                                                        |

El código son scripts clásicos (sin módulos, sin compilar) que comparten unas pocas variables globales (`BR`, `ROTACIO`, `RACIONS`, `CARTEL`…), de modo que funciona abriendo los archivos con `file://`. Más detalle en `docs/ARQUITECTURA.md` y `docs/REGLAS_NEGOCIO.md`.

## Pruebas

En el navegador: abre `pruebas/pruebas.html` con doble clic; todos los casos deben salir en verde.

Desde la consola (necesita Node y `playwright-core`, y Chrome instalado; si no está en `/usr/bin/google-chrome`, indica dónde con `CHROME_PATH`):

```
cd apps/cartel-de-raciones
node pruebas/ejecutar-pruebas.js
```

Abre `pruebas.html` y falla si algún caso no pasa; después carga los dos Excels de `demo/` en la pantalla del cartel y comprueba platos y avisos contra `RESULTADOS_ESPERADOS.md`.

Para regenerar los Excels de demostración (necesita Python y `openpyxl`), desde la raíz del repositorio: `python3 apps/cartel-de-raciones/herramientas/generar_demo.py`.

## Librerías de terceros

SheetJS Community Edition 0.20.3 (Apache-2.0) y Poppins (SIL OFL 1.1), incluidas en `lib/`; la app nunca las pide a Internet.

Desarrollado con ayuda de IA.
