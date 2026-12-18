# Arquitectura · Movimientos de personal

Todo cuelga de un único objeto `App` (más el kit `Kit` de `comun/`). Sin servidor ni compilación: se abre
`index.html` con doble clic. El orden de carga de los scripts es el de dependencias.

```
js/nucleo/      lógica pura, sin DOM (se prueba en Node)
  constantes    límites de las reglas M-01…M-12, en un solo sitio
  parecido         ratio de Ratcliff/Obershelp (como difflib) y «la más parecida»: base de la geografía y el callejero
  fechas · identificadores · direccion      leer y comprobar un dato (DNI/NIE, IBAN, NUSS, CP, provincia, fechas)
  campos · especificacion                   qué datos hay y cuáles pide cada pantalla / cada motivo
  validacion    comprueba un valor según su tipo y le da color de semáforo
  armado        formulario ──▶ datos tipados para el Excel (+ avisos)    observaciones · finiquito
  trabajadores  colección de trabajadores guardados (funciones puras)
  cifrado       Web Crypto: PBKDF2, AES-GCM, llaves y IV (no conoce localStorage)
  almacen-cifrado   cifrado + localStorage + sesión (la llave solo vive en memoria)
  formulas-excel · excel-comun · excel-listas · excel-avisos     piezas de los Excels
  ronda-columnas · excel-ronda · excel-ficha · excel-finiquito   un libro de ExcelJS por pantalla
  --- lectura de documentos (todo puro; el motor y el canvas están en pantalla/) ---
  texto-ocr        limpia y busca en el texto del OCR: O↔0, I↔1, S↔5…, frases con errata, valor tras su etiqueta
  lectura-nombres  trocear y repartir nombres (partículas, apellidos compuestos): lo usan permiso, resguardo, cotejo e identidad
  enderezado · renglones   las palabras con su caja ──▶ filas por posición y cabecera de la página (geometría, sin DOM);
                   las palabras en vertical van aparte, los renglones que se pisan no se juntan y una foto torcida se
                   mide con las propias palabras y se giran las coordenadas (la foto no se toca)
  caducidad        ¿está en vigor el documento? caducado / pronto (≤ 30 días) / vigente / a revisar, con su mensaje
  paises · nacionalidades   código de país de la MRZ (con reparación por distancia) ↔ nacionalidad
  mrz-lineas · mrz-formatos · mrz-datos · mrz-repara · mrz · nombres-mrz   la zona de lectura: líneas candidatas con su
                   puntuación, formatos (TD1, TD3, visado) y sus campos, dígitos de control, reparación por plantillas,
                   fachada `mrz` y cotejo de los nombres con el texto visible
  buscadores-banco · buscadores · buscadores-anverso   IBAN (país que no cierra otra palabra, extranjero en un renglón y a
                   revisar, dos cuentas a revisar, «E5» por «ES» a revisar) y NUSS (sin fechas pegadas, de 12 cifras exactas, con
                   etiqueta o suelto); DNI/NIE sin etiqueta; sexo y validez del anverso por su rótulo y su plausibilidad
  clasificador-tipos · -texto · -acumulador · -senales · -rotulos · -senales-papeles · clasificador   qué es la página, por puntos:
                   señales con peso, vetos, confianza y página doble (ver «El clasificador por puntos»); `ROTULO`
                   da el nombre de cada tipo para la pantalla y `TIPOS_DE_BANCO` agrupa certificado y app del banco
  lectura-campos   un trozo de texto ──▶ un dato, o '' si no pasa su comprobación (reutiliza identificadores y fechas)
  lectura-permiso · lectura-extranjeria · lectura-papeles   lo propio de cada papel: permiso (campos numerados),
                   resguardo y certificado UE, banco (IBAN, BIC, titular), Seguridad Social (NUSS) y nómina
  geografia · geografia-tabla · callejero · callejero-via · domicilio · domicilio-bloque · domicilio-sin-etiqueta ·
                   domicilio-papel · domicilio-final · resto-domicilio · contraste-domicilio · letras-de-la-calle ·
                   codigo-postal-leido · padron-contraste   el domicilio del reverso:
                   por geometría, con su código postal, población y provincia cuadrados con la tabla de GeoNames
                   y la calle corregida con el callejero (L-16 … L-18)
  cajas · cotejo   dónde está cada dato en la foto (cajas de palabras); si otro papel confirma a la persona (L-13, L-14)
  lectura-paginas  texto de una foto ──▶ { tipo, visual, descartados, notas, avisos, mrz, cotejo, cajas, ubicacion }
  identidad · identidad-documento   quién es la persona (MRZ > permiso > resguardo > certificado UE > texto), con su
                   origen y su cotejo; `identidad-documento` saca los datos de cada papel
  lectura-avisos   avisos (rojo, ámbar, información) y papeles que faltan, en funciones puras
  lectura-combinada  varias páginas ──▶ { valores, notas, avisos, mezcla, origenes, extras, faltantes } para el formulario
  orientacion · inclinacion   qué giro conserva la lectura (por las pistas de la geometría: texto tumbado, MRZ boca abajo);
                   cuántos grados está torcido el texto
  paginas-pdf · entrada-lectura   cuántas páginas de un PDF se leen y a qué escala; qué archivos entran en una tanda (límites)
  hoja-con-varios  una hoja con dos documentos (las dos caras juntas): dónde partirla, solo con prueba, y si partida se lee mejor
  rescate-numero · rescates   si falta la MRZ, el IBAN, el domicilio, el NUSS o el número de la calle: qué recortar y releer, y cómo aplicar lo releído
js/pantalla/    interfaz (DOM, eventos)
  ayudas · formulario · formulario-campo    piezas comunes (hoy, descargar, cargar un script, base64); campos con
                semáforo y aviso (`formulario-campo` pinta uno: marca, estado, origen y recorte)
  guardados     estado del guardado durante la sesión (une trabajadores y almacen-cifrado); al cerrar o borrar,
                avisa a los formularios rellenados desde un guardado para que se vacíen
  imagen-ocr · motor-ocr · pdf · lectura-demo    giro y recortes con canvas; tesseract.js; pdf.js (ver abajo)
  lectura · lectura-zona · lectura-tanda · lectura-filas · lectura-pagina · lectura-contexto · lectura-origen · lectura-resultado
                la lectura de documentos (ver abajo): zona de soltar y demo, tanda de archivos, una fila por página
  sesion · trabajadores    panel de contraseña y tabla de guardados, con «Reingreso» y «Finiquito» a un clic
  alta · finiquito · movimientos    una por pestaña         navegacion · principal    arranque
lib/ocr/        tesseract.js (de terceros, sin editar; LICENCIAS.md)       lib/demo/   imágenes de los casos de demo
lib/pdf/        pdf.js (de terceros, convertido a scripts normales; LICENCIAS.md)
lib/geo/        códigos postales de GeoNames (CC-BY 4.0, `window.GeoCodigos`) y callejero de demo (`window.CallejeroDatos`)
```

## Flujo de datos

```
persona escribe ─▶ formulario ─▶ armado.evaluar ─▶ validacion ─▶ identificadores / fechas / direccion
                       ▲                │                          (estado + mensaje + semáforo)
                       │                ▼
                 rellena con         armado.alta / filaDeRonda / datosFiniquito
              un guardado abierto           │  (una celda ilegible queda vacía y se avisa)
                       ▲                    ▼
   guardados ◀─ almacen-cifrado     excel-ficha / excel-ronda / excel-finiquito ─▶ ExcelJS ─▶ descarga
   (memoria)      ◀─ cifrado                 (fórmulas reales; la fecha de referencia va en el libro)
```

Reglas de dependencia: `nucleo` solo usa `Kit.texto`, `Kit.fechas` y `Kit.excelBrigada`; `pantalla` usa
`nucleo` y `Kit.pantalla`; `comun` no conoce la app. Lo genérico (fechas del calendario, tarjetas de resumen del
Excel) está en el kit; lo que es de esta app (DNI, NUSS, motivos de movimiento) no.

## Lectura de documentos (fotos ──▶ formulario de Alta)

```
fotos y PDF (soltar / elegir / demo) ─▶ lectura ─▶ entradaLectura.admitir (límites, tipo)  ─▶  cola, de una en una:
   PDF: pdf.abrir ─▶ paginasPdf.plan (hasta 20; se salta la digital sin datos) ─▶ pdf.pagina(n) = PNG a 2× (lado mayor ≤ 2000 px): una fila por página
   foto: imagen-ocr.abrir (JPG, PNG, WEBP, GIF, BMP; lado mayor ≤ 2000 px)
        ▼
   lecturaPagina.leer  (por página)
     imagen-ocr.preparar(imagen, giro)   gira (0, 180, 90, 270), mide la inclinación (nucleo/inclinacion) y endereza
     motor-ocr.leer                      tesseract.js en un worker local ─▶ texto + confianza + palabras con su caja
        ▼   (si el texto no parece un documento: siguiente giro; gana orientacion.elegir)
     lecturaPaginas.leer(texto, hoy, {archivo, pagina, palabras, ancho, alto})   clasifica y extrae: { tipo, clasificacion, visual, mrz, cajas, … }
     rescates.planDe(lectura)            ¿falta la MRZ, el IBAN, el domicilio o el NUSS de lo que podría dar esta página?
        └─▶ banda de la MRZ (recortada por sus cajas o, sin ellas, el 40 % inferior) o 4 franjas con solape del 15 %,
            releídas a 2× ─▶ rescates.conBanda / conFranjas
 al terminar cada página:
   lecturaResultado.aplicar:  lecturaCombinada.combinar(todas las páginas listas) ─▶ { valores, notas, avisos, mezcla, origenes, extras, faltantes }
        ▼
   formulario.leer(valores, notas)       escribe sin pisar lo tecleado a mano; marca «leído del documento»
   «Falta: …»                            los `faltantes` del núcleo, junto al resumen de la lectura
   lecturaOrigen.calcular ─▶ formulario.ponerOrigenes   «Origen: …» y un canvas con el recorte de la foto junto a cada campo;
                                         junto al IBAN, además, el BIC y el titular de la cuenta (coincide / no coincide)
 Cancelar: marca las filas que faltan y descarta lo que el motor esté leyendo (no se puede abortar tesseract); lo leído se queda.
```

- **Las imágenes no se guardan.** Viven en memoria (`File`, miniatura con `URL.createObjectURL`, un `<canvas>`, las
  páginas de un PDF como `Blob`) hasta que se quitan («Quitar las fotos» revoca las URL y tira los recortes, y lo leído
  se queda); nada va a `localStorage` ni al guardado cifrado, que sigue guardando solo los 14 datos de siempre.
- **PDF.** `lib/pdf/` trae pdf.js 6.5.438 (Apache-2.0, versión «legacy», ≈ 1,9 MB). Los `.mjs` originales no cargan desde
  `file://`: `herramientas/preparar_pdf.py` hace la librería un script normal (`window.PdfJs`) y guarda el worker como texto
  (`window.PdfFuentes.worker`); `pantalla/pdf.js` los carga con las mismas ayudas que el OCR (`ayudas.cargarScripts` y
  `urlDeScript`), arranca un worker **normal** desde un `Blob` (uno de módulo no arranca desde un `Blob` en `file://`) y dibuja
  cada página en un canvas (`disableWorkerRendering`, sin `eval`, sin fuentes ni WebAssembly extra). Un worker por PDF, que
  se termina al acabar. Lo que no se incluye (JPEG 2000, JBIG2, CMaps) está en `lib/pdf/LICENCIAS.md`.
- **Límites (L-03).** `entradaLectura.LIMITE`: 20 archivos, 30 MB por archivo, 120 MB por tanda, 30 páginas por tanda y 20
  por PDF (de un PDF digital se salta la página cuyo propio texto demuestra que no aporta nada: `paginasPdf.sePuedeSaltar`); lo que sobra no se lee y se dice por qué en `#lectura-limites`.
- **Rescates (L-05, L-06).** Solo si falta el dato. `rescates.planDe` decide (puro, probado en Node); `lectura-pagina.js`
  recorta con `imagen-ocr.recortar`, relee a 2× y `rescates.conBanda` / `conFranjas` aplican el resultado: nunca cambian
  lo ya leído, y la MRZ solo se sustituye si cuadran más controles. Las cajas de lo rescatado se pasan a la página entera.
- **Hoja con varios documentos.** Si la hoja ya leída es un documento de identidad y `hojaConVarios.proponer` encuentra un
  hueco grande con una cara distinta a cada lado (anverso y reverso, dos reversos…), `lectura-pagina.js` recorta cada
  trozo de la imagen ya enderezada y lo lee como si fuera su propio archivo (sin volver a partir); cada parte queda en
  su fila («parte 1 de 2»). Si `leeMejorPartida` dice que así se lee peor (menos texto de fiar o se pierde la MRZ), se
  queda la hoja entera.
- **Cancelar (L-04).** Cooperativo: una bandera y un contador de generación. La página que estaba en el motor termina en
  segundo plano y su resultado se tira; lo nuevo se pone en cola detrás (`cola` no se reinicia, así el motor nunca lee dos
  páginas a la vez).
- **Recorte y origen (L-19).** `lectura-origen.calcular` toma `origenes[dato]` de `combinar` y la caja de la fuente
  (`caja` en píxeles de la imagen leída) y recorta de la imagen que se le dio al motor (`imagen-ocr.recortesDe`); sin
  caja solo hay texto. Si la persona cambia el dato a mano, el recorte se quita.
- **Funciona con doble clic.** Desde `file://` no se puede pedir un worker ni un `.wasm`, así que `lib/ocr/` guarda
  el worker, el núcleo WASM y el idioma como texto dentro de `.js` normales (`window.OcrFuentes`). `motor-ocr.js` los
  carga con `<script>` la primera vez que hace falta (con `ayudas.cargarScript`), hace un `Blob` y se lo da al motor;
  el worker 7.0.0 tiene un fallo con el idioma en memoria y `motor-ocr.parchearWorker` cambia en ejecución esa
  única expresión (probado contra el worker real en `pruebas/motor-ocr.test.js`); la CSP admite solo
  `'self'`, `blob:` (el worker) y `wasm-unsafe-eval` (compilar el núcleo), y sigue sin red (`connect-src 'none'`).
  Si el motor no arranca, `motor-ocr` devuelve una frase para la persona (y, en `file://`, la de `python3 -m http.server`).
- **Las fotos de demo** son `.js` con las imágenes en base64 (`lib/demo/`, solo se cargan al pulsar el botón) porque
  desde `file://` ni se pueden pedir con `fetch` ni dibujar en un canvas sin «contaminarlo». El caso 8 lleva además un
  PDF (`data:application/pdf`), que se lee igual que uno subido. Los genera `herramientas/generar_documentos.py`.
- **No mezclar personas.** Si dos fotos de identidad (o una y la MRZ comprobada de otra) tienen DNI/NIE distintos,
  `combinar` no rellena nada, avisa en rojo (`mezcla: true`) y la pantalla vacía lo que una lectura anterior había
  puesto (`formulario.vaciarLeidos`, lo escrito a mano se queda).
- **No inventar (O-01):** `lectura-campos` solo da un dato si pasa la misma comprobación que el formulario;
  si no, va a `descartados` y el aviso cuenta qué se leyó. Las correcciones de confusiones (O↔0…) solo se hacen donde
  toca una cifra o una letra, sin probar combinaciones.

### Los papeles, el cotejo y el origen de cada dato (L-07 … L-15)

- **Papeles que se leen:** DNI/NIE (anverso y reverso), pasaporte, permiso de conducción, resguardo o resolución de
  extranjería, certificado de ciudadano de la UE, certificado y captura de la app del banco, Seguridad Social y nómina.
  El permiso se reconoce por sus campos numerados (`1.` apellidos, `2.` nombre, `3.` nacimiento, `5.` número), porque
  el OCR no lee su título (letras blancas sobre color). Da apellidos, nombre, nacimiento y DNI; el `4b` caduca el
  permiso, no el documento de identidad, y no se toma. El resguardo escribe «nombre y apellidos» en una frase: se
  reparte con las partículas (de, del, la, van…) pegadas al apellido siguiente, con tres o más bloques los dos
  últimos son los apellidos, con dos lo es el último, con una sola palabra no se reparte (aviso) y siempre queda en ámbar. El
  certificado de la UE trae sus campos etiquetados. Ni el resguardo ni el certificado dan domicilio (aviso `info`).
  La nómina no da ningún dato: solo cita a quién pertenece y sirve para el cotejo.
- **Prioridad de identidad (L-12):** DNI/NIE de la MRZ con sus controles > permiso > resguardo > certificado UE > texto del
  documento de identidad > MRZ sin comprobar > el que solo cita el banco o la Seguridad Social (con nota). Para el resto
  de datos manda el documento de identidad; los demás papeles solo entran donde él falta, y si dicen otra cosa se añade
  la nota «El papel «X» dice «Y»: revísalo.» (esa nota no la quita ningún cotejo).
- **Cotejo (L-13, L-14):** otro documento confirma un dato de identidad si cita el mismo DNI/NIE y trae todas las piezas
  del nombre (de 4 letras o más, sin partículas, sin tildes ni espacios y con las confusiones del OCR igualadas). Un
  documento no se confirma a sí mismo y el anverso y el reverso cuentan como uno. Con dos documentos distintos el dato
  queda `confirmado` y pierde sus notas de duda, salvo las «fijas» (el reparto del resguardo). El titular del certificado
  o de la app del banco se compara solo por el nombre: si no coincide, aviso ámbar; si coincide, solo se apunta.
- **BIC y NUSS (L-15):** el BIC (patrón de 8 u 11 caracteres, solo de banco español: país `ES`) no tiene casilla en el
  formulario ni en el Excel: sale en `extras.bic` y `origenes.iban.bic`, y la pantalla lo enseña junto al IBAN (con el
  titular de la cuenta y si coincide con la persona) como información. El NUSS se busca junto a su ancla («afiliación», «NUSS»), con separadores `/ - . espacio` entre
  los grupos, y de varias ventanas de 12 dígitos gana la de control válido; una línea con «tarjeta sanitaria» no es un NUSS.

**Origen de cada dato (para `pantalla/lectura.js`).** `lecturaPaginas.leer(texto, hoy, origen)` acepta como tercer
argumento `{ archivo, pagina, palabras }`: `archivo` y `pagina` (desde 1) son el sitio de la foto o de la página del PDF
en la lista, y `palabras` las del motor con su caja, `{ text, bbox: { x0, y0, x1, y1 } }` (vale también `{ texto, caja }`),
en píxeles de la imagen que se le dio al motor. Sin `origen` todo sigue funcionando (el archivo es la posición en la
lista y no hay cajas). Cada página lleva `cajas` (`{ dato: caja }` y `mrz`) y `combinar` devuelve:

```
origenes[dato] = {                       // dato: apellidos, nombre, dni, nacimiento, nacionalidad, iban, nuss…
  fuentes:      [{ tipo, rotulo, archivo, pagina, via: 'texto'|'mrz'|'referencia', caja }],   // de dónde sale
  confirmadoPor:[{ tipo, rotulo, archivo, pagina, via, caja }],                                // quién más lo dice
  confirmado:   true | false,            // lo dicen al menos 2 documentos distintos
  texto:        'Resguardo de extranjería (archivo 1) · confirmado por 3 documentos',
  // solo en `iban`: titular: { texto, coincide } | null, bic: 'DEMOESMMXXX' | ''
}
extras = { bic }                          // lo leído que el formulario no tiene
```

`caja` es null si el papel no trajo palabras o no se encontró el dato en ellas. `ROTULO` (en `clasificador`) da el
nombre de cada tipo; `pantalla/lectura-filas.js` lo usa para el rótulo de cada fila.

### El clasificador por puntos y la zona de lectura

- **Clasificador.** `clasificador.clasificar(texto, { hoy, ancho, alto, palabras })` suma señales con peso (la
  MRZ con controles pesa 10, un IBAN o un NUSS válidos 5 y 8, los rótulos hasta 4, los títulos más si están en la
  cabecera), aplica vetos (el IBAN de una nómina no hace un certificado; un SMS no es un papel de la Seguridad
  Social; una MRZ validada no se descarta…) y devuelve `{ tipo, mejor, puntos, confianza, nivel, motivo, doble,
evidencias, vetos, indicios, geometriaUsada }`. `confianza = mín(1, P1/10) · mín(1, (P1 − P2)/4)`; alta ≥ 0,60, media
  ≥ 0,30. Con un rival que no es anverso/reverso del mismo papel y menos de un punto de ventaja, la página es «otro». Una página
  con ≥ 4 puntos por cada lado (sin título ni forma) es **doble** y se leen los lectores de anverso y reverso. Las
  `palabras` con su caja dan la cabecera (30 % superior o letra grande) y `ancho`/`alto` el aspecto de tarjeta.
  Tipos nuevos: `VISADO`, `EMPADRONAMIENTO` (se reconoce, sin lector) y `DESCARTABLE` (solicitudes, antecedentes, SMS).
  Con las erratas propias de tesseract se tolera una letra mal leída en los términos de 5 letras o más.
- **Zona de lectura.** `mrz.estudiar(texto, hoy)` (memoria por texto) puntúa las líneas, elige la TD1 de tres líneas, la
  repara por plantillas (letras y cifras por posición) o lee un TD3 o un visado; `esCreible` decide si se usa. Los
  separadores `<` leídos como K se arreglan con el texto visible (`nombresMrz.depurar`); el NIE con la inicial
  mal leída se deduce de su letra. El país se repara contra la tabla de `paises`.
- **Buscadores.** Sin depender de la etiqueta, y solo si pasan su comprobación: IBAN de cualquier país con su largo, NUSS
  suelto (hay contexto de la Seguridad Social y un solo candidato válido, también en nóminas y páginas cortas),
  DNI/NIE con guiones o puntos. Del anverso, el sexo y la validez por su rótulo (en español, catalán e inglés) con
  cifras mal leídas, y la validez solo si es plausible (±15 años de hoy, un año después del nacimiento).
- **Caducidad y faltantes.** `caducidad.evaluar` da el estado y su frase (año ≥ 9000, 31/12/1999 y < 2006 son «a
  revisar»); `combinar` devuelve `faltantes: [{ clave, texto }]` con los papeles que no están (identidad, reverso, Seguridad
  Social, IBAN) o que están y no se leen, aparte de los `avisos`.
- **Orientación y rescates.** `orientacion.siguienteGiro` prueba solo de lado si el texto está tumbado (cajas más altas que
  anchas) y solo del revés si la MRZ está por encima del resto; `esSuficiente` corta con una MRZ o tres indicios de una
  página bien orientada. `rescates.bandaDeMrz` recorta por las cajas de la MRZ con un margen del alto de una línea.

### El domicilio: geometría, geografía y callejero (L-16 … L-18)

```
reverso ─▶ domicilio.leer(página, líneas del texto, palabras con caja)
   lecturas = [líneas por geometría (renglones.lineasVisuales), líneas del texto]   ─▶ extraer ─▶ gana la de más datos reconocidos
   extraer:  etiqueta («domicilio», «domicili», «address»…, por parecido) ─▶ bloque ─▶ repartir (cp, calle, población, provincia)
             sin etiqueta: encima o debajo del «lugar de nacimiento»;  campos con etiqueta propia («población»…) mandan
   ▼
   geografia.revisar({cp, poblacion, provincia})    tabla de GeoNames: cuadra / corrige / deduce / descarta, con notas ámbar
   ▼
   callejero.corregir(calle, códigos postales)       la vía existe en ese código (parecido ≥ 0,86) o se deja como se leyó
   ▼
   página: visual + crudos (lo leído) + notas (ámbar) + comprobado (qué se comprobó, para el origen del dato)
```

- **Geometría.** Las palabras del motor con su caja se agrupan en filas (`renglones.lineasVisuales`) y se lee también el
  texto del OCR; gana la lectura con más datos reconocidos (provincia, población y código postal que existen). Así una
  fila que el texto junta o parte mal se arregla con la posición. Sin cajas se usan solo las líneas del texto.
- **Etiqueta, bloque y descartes.** La etiqueta se reconoce por parecido (0,82; 0,85 si va pegada a otra palabra), con la
  M leída como W y 0/1 por o/i. El bloque son hasta 4 líneas hasta otra etiqueta (nacimiento, hijo/a de, equipo…); un
  país suelto, una hora, el código del equipo y las líneas de la MRZ se saltan; de la provincia se quitan las palabras con
  cifras. En la tarjeta de residencia (sin etiqueta) el domicilio va **hacia abajo** del lugar de nacimiento; en otros, encima.
- **Geografía.** `lib/geo/codigos-postales.js` (`window.GeoCodigos`, ≈ 121 KB) da por provincia (01–52) cada municipio con
  sus códigos postales. Un código de otra provincia que la leída se **descarta** (no se inventa). Una población con errata
  (parecido ≥ 0,86) se corrige con ámbar; un código que no es del municipio, o un municipio de otra provincia, da ámbar
  en los dos datos. Se **deduce** lo que falta si solo hay una posibilidad (el código de un municipio con uno solo, la
  población de un código con un solo municipio, la provincia), siempre con nota ámbar. Una población o un código que la tabla no
  conoce se deja como se leyó, sin nota: la tabla no es exhaustiva. Sin tabla cargada no se comprueba nada.
- **Callejero.** La calle (sin tipo, número, piso ni puerta) se compara con las vías de ese código postal, sin tildes ni
  artículo: con parecido ≥ 0,86 se da por buena y, si estaba escrita distinta, se corrige con el nombre del callejero
  (ámbar, «se leyó …»); por debajo **nunca** se cambia, y se avisa de la más parecida. Un nombre pegado con una cifra («PINAR1SECO») se
  arregla con ≥ 0,92. El número, el piso y la puerta no se comprueban (y se dice en el origen). Sin vías para ese código no
  se comprueba ni se avisa.
- **Formato del callejero** (`window.CallejeroDatos`): `{ vias: { '28912': ['CL|Prueba (de la)', 'AV|Ensayo (del)'] } }`:
  por código postal de 5 cifras, `TIPO|Nombre` con el artículo detrás entre paréntesis (como el INE). Para cargar otro
  se cambia en `index.html` `lib/geo/callejero-demo.js` por un archivo con ese formato (más datos en `lib/geo/LICENCIAS.md`).
- **Origen.** `comprobado[dato]` de la página («calle comprobada con el callejero…», «provincia comprobada con el código
  postal») lo añade `lecturaCombinada` al texto de `origenes[dato]`; las notas ámbar siguen su camino de siempre (`notas`).

## El guardado cifrado, en una frase por pieza

- `cifrado.js`: contraseña ─PBKDF2-SHA256 (600.000 vueltas, sal)▶ llave de envoltura ─▶ llave de datos AES-GCM
  (al azar, no extraíble) ─▶ datos con IV nuevo en cada guardado.
- `almacen-cifrado.js`: guarda el «sobre» en `localStorage` (solo parámetros públicos y datos cifrados), abre y
  cierra la sesión y borra el conjunto a los 120 días sin usarse.
- Detalle y revisión de seguridad: cabecera de `cifrado.js`.
