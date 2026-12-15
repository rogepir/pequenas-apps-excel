# Bases de diseño · Fichas técnicas (demo)

**Fuente de verdad del diseño ya aplicado en `app/src/styles.css` y en los componentes.**
Si cambias un color, una forma o el aspecto de los alérgenos, cámbialo aquí también.

- Estilo: terracota sobre crema, con un color distinto por tipo de plato (sin azul).

## 1. Principios (no negociables)

1. **No inventa datos.** Lo que no consta se muestra como «—» o «Sin …»; nunca se supone.
2. **Cartel DEMO siempre visible**, sticky arriba: «DEMO: no usar para decisiones reales de alérgenos» (el texto viene de `datos/base.json → aviso`). Mostaza sobre marrón oscuro, con icono de aviso. No es rojo a propósito: no se confunde con un error.
3. **Alérgenos = «Contiene: …»**. Si no hay marcados: «Ningún alérgeno marcado en el Excel». **Nunca** «Sin alérgenos» ni «No contiene», ni verde, ni check. Se mantiene visible la frase del Excel (`textos.alergenos`). Ya no se muestra «Validación: Pendiente» (redundante para quien cocina).
4. **El color nunca es la única señal**: todo color va con texto o icono.
5. **Un color por tipo de plato**; el rojo no se usa para platos ni dietas.
6. Táctil ≥ 48 px en botones de acción (44 px en chips), contraste AA (texto de alérgenos ~16:1).
7. Sin degradados, sombras ni fotos de stock; los iconos son Lucide (`src/iconos.jsx`), nunca emojis.

## 2. Tokens

Están en `:root` de `styles.css`.

| Token                        | Valor                 | Uso                                                          |
| ---------------------------- | --------------------- | ------------------------------------------------------------ |
| `--noche`                    | `#3A1A0D`             | Cartel DEMO                                                  |
| `--acento`                   | `#A8431F`             | Acción y cabeceras de lista y de «elegir centro» (terracota) |
| `--acento-hondo`             | `#7F3016`             | Botón del centro sobre la franja terracota                   |
| `--acento-claro`             | `#FBEEE6`             | Bandas informativas, chip «Con fichas»                       |
| `--tinta`                    | `#2A1F19`             | Texto y bloque de alérgenos                                  |
| `--suave`                    | `#5A4D44`             | Texto secundario                                             |
| `--crema`                    | `#FAF6F1`             | Fondo de la app                                              |
| `--borde` / `--borde-fuerte` | `#E6DCCF` / `#D9CCBB` | Tarjetas / botones secundarios                               |
| `--mostaza`                  | `#F2C14E`             | Cartel DEMO, iconos de alérgeno, foco del teclado            |

### Color por tipo de plato

Se aplica con el atributo `data-tipo="Primero"` (o Segundo, Guarnición, Postre, Otros) en cualquier elemento. Dentro, `var(--t)` es el color fuerte y `var(--tt)` el tinte. Un tipo desconocido cae en gris.

| Tipo       | `--t`     | `--tt`    |
| ---------- | --------- | --------- |
| Primero    | `#7A5200` | `#FDF0D0` |
| Segundo    | `#8F3416` | `#FBE3D9` |
| Guarnición | `#2B6A36` | `#E1F1E3` |
| Postre     | `#7B2F6E` | `#F6E4F2` |
| Otros      | `#4A5259` | `#ECEEF0` |

Dónde se usa: loseta y etiqueta en la lista, chips de tipo seleccionados, cabecera de la ficha (fondo `--t`), cuadradito de cada bloque, cabecera de la tabla de ingredientes, siglas de los centros (color por id, fijo).
Las baldosas de energía (`#FDF0D0`/`#5C3D00`) y sal (`#F6E4F2`/`#5A2150`) y la etiqueta de técnica (`#E2F1CF`/`#2B5A12`) tienen color propio, no dependen del tipo.

## 3. Alérgenos (lo más delicado)

- Bloque propio `.alergenos-bloque`: borde de 2 px en tinta, barra superior **oscura** con «ALÉRGENOS» y triángulo mostaza. Es lo único oscuro de la ficha.
- Cada alérgeno es un chip lleno en tinta, texto blanco, triángulo mostaza (`.alergenos li`), agrupados por «Declaración obligatoria», «Otros alérgenos» y «Otras presencias».
- Sin marcados: `.ninguno`, borde **punteado gris**, icono de información, sin color de «OK».
- No existe estado «No contiene». No añadir uno.

## 4. Tipografía y forma

- **Plus Jakarta Sans** (400/600/700/800, alojada en la propia app con `@fontsource`; reserva `Segoe UI`, `system-ui`). **IBM Plex Mono** solo para ración, tabla de ingredientes y cifras de energía/sal.
- Texto 16 px mínimo en móvil. Título de ficha 26/800, tarjeta 16/700, etiquetas 12–13/700 en mayúsculas con tracking.
- Radios: tarjetas 18 · botones, buscador y campos 12 · chips 999 · losetas 14. Espaciado 4·8·12·16·24. Bordes de 1,5 px, sin sombras.
- La tira de 5 colores (`.tira`) bajo el cartel DEMO es el rasgo distintivo de la app.

## 5. Estructura y comportamiento

- **Móvil**: cabecera terracota con el botón del centro («Tu centro · Cambiar») y buscador blanco; fila con botón «Filtros» + chips de tipo con desplazamiento horizontal; lista de tarjetas; ficha en una columna. Con la ficha abierta se oculta la cabecera.
- **Escritorio (≥ 1024 px)**: lista fija a la izquierda (420 px) y ficha a la derecha. La lista no se desmonta al abrir una ficha, así que conserva búsqueda y filtros. En móvil la lista se oculta (`hidden`) pero tampoco se destruye.
- **Elegir centro**: franja terracota con título y buscador; filas con siglas de color. Primero los centros con fichas.
- **Sin comparaciones entre centros**: no se muestra «Distinta en otro centro», «Igual en N centros» ni versiones. Dos fichas del mismo centro con el mismo nombre se distinguen en la lista con «Con: ingrediente».
- **Filtros**: el tipo está en la fila de chips; el panel desplegable lleva gluten, alérgenos y textura. Un filtro «sin» solo deja pasar lo que el Excel confirma; los demás se cuentan en el aviso `.duda`.

## 6. Archivos

| Archivo                                  | Qué contiene                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `app/src/styles.css`                     | Todos los estilos y tokens                                                    |
| `app/src/iconos.jsx`                     | Iconos Lucide usados (Alerta, Info, Pin, Cubiertos…)                          |
| `app/src/App.jsx`                        | Cartel + tira, cabecera con centro, `.cuerpo` con lista y ficha               |
| `app/src/CentroSelector.jsx`             | Pantalla «Elegir centro»                                                      |
| `app/src/ListaPlatos.jsx`, `Filtros.jsx` | Lista de tarjetas y filtros                                                   |
| `app/src/Ficha.jsx`                      | Ficha: cabecera, versiones, alérgenos, ingredientes, energía/sal, elaboración |

## 7. Pendiente y límites conocidos

- Las fuentes van dentro de la app (paquetes `@fontsource`): no se piden a ningún servidor y funcionan sin conexión.
- Los nombres de centro y de ingredientes salen tal como vienen de los datos: limpiarlos es trabajo del script que genera los datos, no del CSS.
- Aún no hay: pantalla de carga con animación de comida, estado de error/sin conexión propio, comparación entre versiones («Ver diferencias»), barra de navegación inferior, favoritos, fotos. El hueco de foto gris se mantiene.
- Dos centros pueden salir con el mismo color de siglas (se asigna por id). Solo es orientativo, el nombre es lo que identifica.
- Falta probar a 360×740 y 768 px en un dispositivo real.

## 8. Ficha completa

- **Siempre a la vista:** cabecera (tipo, nombre, tipo de alimento, ración, comensal, temporada), alérgenos, ingredientes (con código de producto, bruto y neto y las dos notas fijas del Excel), elaboración con técnica, tiempo y conservación, observaciones (si hay) y las dos baldosas de energía y sal.
- **Desplegables** (nativos `<details>`, cerrados): información nutricional completa (por plato, por 100 g y % IDR; el % IDR solo existe en el Excel para energía y proteínas, el resto sale «—»), semáforo nutricional (con leyenda y CDO), reparto de calorías y dietas permitidas.
- **Semáforo:** escala de un solo color (terracota) en tres intensidades (baja, media, alta) con la palabra siempre escrita. No usa verde/rojo para no sugerir «bueno/malo» (la fibra alta no es mala).
- Los textos fijos del Excel (`textos` en `datos/base.json`) los escribe el script que genera los datos.
- **«≈»:** va delante de la sal cuando es aproximada (el Excel traía 0 g) y se explica en una nota dentro de «Información nutricional completa». Un valor real minúsculo se muestra «< 0,01», nunca «0».
- **¿Para cuántas personas?** (`Personas` en `Ficha.jsx`): campo numérico con − y + de 48 px encima de la tabla de ingredientes. Multiplica bruto y neto; desde 1.000 g pasa a kg. Con más de 1 persona sale la frase fija sobre sal, especias y aceite de fritura. Nutrición y alérgenos no cambian (son por plato).
