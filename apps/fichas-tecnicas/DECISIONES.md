# Decisiones de diseño y de datos

Cosas que se decidieron al construir la app y que conviene no deshacer sin pensarlo.

## Qué se muestra

- **Una sola ficha por plato.** Si dos fichas de un mismo centro son idénticas, sale una. Si son parecidas pero no idénticas, son platos distintos y salen las dos (por ejemplo «lentejas estofadas» y «lentejas estofadas con chorizo»).
- Cuando el nombre se repite dentro de un centro, la lista añade debajo el ingrediente principal para distinguirlas («Con: …»).
- **No se compara entre centros.** Nada de «distinta en otro centro» ni «igual en N centros»: a quien cocina no le sirve y confunde. Una ficha que usan varios centros simplemente sale en cada uno (`centros` dentro de la ficha).
- Se mantiene siempre el cartel «DEMO: no usar para decisiones reales de alérgenos» y el texto «Ningún alérgeno marcado en el Excel» (nunca «Sin alérgenos»).

## Filtros

- Un filtro «sin gluten / lactosa / huevo / pescado» solo deja pasar lo que la ficha **confirma**: no lleva el alérgeno **y** marca la dieta correspondiente. Si no lo confirma (por ejemplo, solo trazas) el estado es `duda` y la ficha no entra; la lista avisa de cuántas se quedan fuera por eso.
- Las reglas están en `estado()` y `filtros()` de `script/generar_datos_demo.py` y se aplican en `app/src/filtros.js`.

## Calculadora «¿Para cuántas personas?»

- Multiplica bruto y neto de todos los ingredientes y pasa a kg desde 1.000 g. El número se mantiene al pasar de una ficha a otra y vuelve a 1 al recargar.
- Frase fija: «Cantidades calculadas multiplicando la ración. Ajusta sal, especias y aceite de fritura según criterio de cocina».
- Nutrición y alérgenos NO cambian (son por plato).

## Datos

- **Sal a cero es imposible.** Si una ficha trae 0 g de sal pero lleva sal, se aproxima y se marca «≈» en pantalla con una nota que lo explica. Un valor real minúsculo se muestra «< 0,01», nunca «0».
- El % IDR solo se rellena para energía y proteínas; en el resto sale «—».
- El semáforo usa un solo color en tres intensidades (baja, media, alta), siempre con la palabra escrita: no usa verde/rojo para no sugerir «bueno/malo».

## Publicación

- Los datos se descargan por centro (un JSON por centro, con nombre único) y la app se puede instalar y abrir sin conexión (service worker).
- Si se publica en un servidor, el worker de `app/worker/` pide una contraseña antes de servir nada. La contraseña es un secreto (`CLAVE_ACCESO`), nunca va en el código.
