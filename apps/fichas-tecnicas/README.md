# Fichas técnicas

Buscador de fichas técnicas de cocina pensado para el móvil. Quien está en la cocina elige su centro, busca un plato (o un ingrediente), filtra por alérgenos o textura y abre la ficha: alérgenos, ingredientes con peso bruto y neto, elaboración, información nutricional y semáforo.

## El problema

Las fichas técnicas viven en Excels, uno por plato, y en cocina nadie los abre desde el móvil con el delantal puesto. Esta app las convierte en datos y las enseña con letra grande, botones grandes y los alérgenos siempre a la vista.

## Qué hace

- **Elegir centro** y recordarlo. Cada centro descarga solo sus fichas.
- **Buscar** por nombre de plato o por ingrediente (sin acentos ni mayúsculas) y filtrar por tipo, gluten, lactosa, huevo, pescado o marisco y textura (fácil masticación, triturado). Un filtro «sin» solo deja pasar lo que la ficha confirma; si no lo confirma, la lista avisa de cuántas fichas se quedan fuera por esa duda.
- **Ficha completa**: alérgenos («Contiene: …», nunca «Sin alérgenos»), ingredientes, elaboración, energía y sal, tabla nutricional completa, semáforo nutricional, reparto de calorías y dietas permitidas.
- **«¿Para cuántas personas?»**: multiplica las cantidades de todos los ingredientes (pasa a kg desde 1.000 g).
- **Sin conexión**: la versión publicada se instala como app y funciona sin red.
- Sale siempre un cartel «DEMO: no usar para decisiones reales de alérgenos».

**Todos los datos de esta carpeta son inventados**: los centros, los 23 platos, los ingredientes, las cifras de nutrición y los textos legales de las fichas. No sirven para decidir nada sobre alérgenos de verdad.

## Cómo probarla

### Sin instalar nada

Abre **`demo-web/index.html`** con doble clic. Es un `index.html` con su script y su hoja de estilos en `demo-web/lib/` (el código de la app, React incluido, las tipografías y los datos van dentro), sin servidor ni internet. Probado con Chrome desde `file://`.

Elige «Residencia Los Almendros» o «Colegio Río Claro» (los otros tres centros están sin fichas a propósito). Cosas para probar:

- Busca «perejil» o «lenteja».
- Abre el panel «Filtros» y pulsa «Sin gluten» y luego «Sin pescado ni marisco»: algunas fichas se quedan fuera por tener solo «trazas» y la lista lo avisa.
- Abre las «Croquetas caseras», cambia «¿Para cuántas personas?» a 25 y mira los ingredientes.
- Abre «Lentejas estofadas»: la sal lleva «≈» porque esa ficha traía 0 g de sal y se aproxima.
- Abre «Filete de pollo a la plancha»: «Ningún alérgeno marcado».

### Con servidor (versión instalable y sin conexión)

```
cd app
npm ci
npm run dev        # para tocar código: http://localhost:5173
npm run build      # genera app/dist/
npm run preview    # prueba la versión construida: http://localhost:4173
```

Esta versión carga los datos con `fetch` y registra un service worker, así que necesita un servidor (`npm run preview` basta). Un `index.html` de `dist/` abierto con doble clic no funciona: Chrome no deja cargar módulos ni archivos locales desde `file://`. Por eso existe la otra construcción:

```
cd app
npm ci
npm run build:archivo   # deja index.html y lib/ (más los iconos) en ../demo-web/
```

### Con contraseña (opcional)

`app/worker/index.js` es un worker de Cloudflare que pide una contraseña antes de servir nada. La contraseña no está en el código: es un secreto llamado `CLAVE_ACCESO`. Para probarlo en local, copia `app/.dev.vars.example` como `app/.dev.vars` (la contraseña de la demo es **`demo`**, a propósito evidente) y ejecuta `npx wrangler dev` tras `npm run build`. `wrangler.jsonc` no contiene cuentas, dominios ni identificadores.

## Carpetas

```
demo-web/             La demo lista para abrir con doble clic (index.html + lib/)
app/                  La aplicación (React + Vite)
  src/                Componentes, lógica de filtros y calculadora, estilos
  src/datos/          base.json (centros y textos fijos) y un JSON por centro (generados)
  worker/             Puerta con contraseña para Cloudflare, con su prueba
  public/             Iconos, manifiesto, service worker
  script/             unir-en-un-html.mjs: prepara la construcción «archivo» para abrirla con doble clic
script/               Generador de datos de la demo (Python) y los platos inventados
pruebas/              Prueba de pantalla con Chrome sin ventana
DISENO_BASES.md       Colores, alérgenos y componentes: léelo antes de tocar estilos
DECISIONES.md         Decisiones de diseño y de datos
captura.png           Captura de escritorio
captura-movil.png     Captura de móvil
```

## Regenerar los datos de la demo

```
python3 script/generar_datos_demo.py          # escribe app/src/datos/
python3 script/generar_datos_demo.py --test   # comprueba las reglas y que los JSON están al día
```

Los platos están en `script/catalogo_demo.py`. El generador calcula alérgenos, dietas, estado de los filtros (con / sin / duda), tabla nutricional, semáforo y reparto de calorías. Después hay que volver a construir (`npm run build:archivo`) para actualizar `demo-web/`.

## Pruebas

```
NODE_PATH=/ruta/a/playwright-core/node_modules node pruebas/ejecutar-pruebas.js
```

Necesita Chrome (`CHROME_PATH` si no está en `/usr/bin/google-chrome`) y `playwright-core`. Ejecuta, por este orden:

1. `app/src/personas.test.mjs`: la calculadora (parseo del número, kg desde 1.000 g, redondeos).
2. `app/worker/index.test.mjs`: la puerta con contraseña (sin cookie nada sale, contraseña mala o vacía, cookie falsa, retocada, de otro secreto o caducada, sin secreto configurado).
3. `script/generar_datos_demo.py --test`: reglas de filtros y datos al día.
4. La pantalla, abriendo `demo-web/index.html` por `file://` en escritorio (1300 px) y en móvil (390 px): centros, lista, búsqueda, filtros, ficha, calculadora, desplegables, botón atrás, centro recordado, sin desplazamiento horizontal, botones táctiles y ninguna petición externa. Con `CAPTURAS=1` además regenera las dos capturas.

Las dos primeras también se lanzan con `npm test` dentro de `app/`.

## Notas

- Escrito con ayuda de desarrollo con IA y revisado por el autor.
- Las fuentes (Plus Jakarta Sans e IBM Plex Mono, licencia OFL) vienen de los paquetes `@fontsource` y van dentro de la app; no se pide nada a ningún servidor. Los iconos son de Lucide (ISC).
- Limitaciones conocidas: no hay fotos de los platos (el hueco dice «Foto próximamente»), no se comparan fichas entre centros y los datos se cargan en la construcción: cambiar una ficha implica regenerar y volver a construir.
