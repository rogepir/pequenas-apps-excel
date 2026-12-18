# Contratación de personal · altas, finiquitos y cambios

**El problema.** Cada vez que alguien entra, se va o cambia de centro o de jornada, sus datos tienen que llegar
a quien hace los contratos y las nóminas. Se escriben a mano, de un Excel a otro, y los errores se descubren
tarde: la letra del DNI que no cuadra, un IBAN con una cifra cambiada, un documento caducado, una fecha de fin
anterior a la de inicio, un código postal que no es de esa provincia. Un dato mal pasado suele salir días
después, cuando ya hay que corregir un contrato.

**Qué hace.** Cuatro pantallas, todas con el mismo formulario: cada dato se comprueba al escribirlo y lleva un
semáforo (verde: correcto; ámbar: hay que revisarlo; rojo: falta o está caducado; gris: opcional y vacío).

1. **Alta.** Un trabajador, con todos sus datos y los del contrato, que se escriben a mano o se leen de fotos de
   sus documentos (ver «De la foto al Excel», más abajo). Al terminar se descarga un Excel de alta con una columna de
   comprobación.
2. **Finiquito.** Fecha y motivo de la baja, vacaciones pendientes y hasta varias líneas de conceptos
   (devengos y descuentos). Los totales del Excel son fórmulas.
3. **Movimientos.** Una ronda de hasta 10 personas, cada una con su motivo (alta, baja, cambio de jornada,
   cambio de centro…). Según el motivo solo se piden los datos que hacen falta.
4. **Trabajadores guardados.** La lista de personas que se han guardado, con búsqueda, los botones «Reingreso» y
   «Finiquito» (abren esa pantalla con los datos de la persona ya puestos) y la opción de borrar una o todas.

**Validaciones.** DNI y NIE (letra por módulo 23), IBAN (módulo 97), número de la Seguridad Social (12 cifras,
provincia y dígito de control), caducidad del documento (vigente, caduca en 30 días o menos, caducado,
permanente), código postal y provincia, fechas escritas `dd/mm/aaaa` (el fin no puede ser anterior al inicio y
el trabajador debe tener 16 años o más), y los obligatorios de cada motivo. Siempre se puede generar el Excel:
lo que no pasa la comprobación se deja en blanco y se cuenta en un resumen de avisos; la app no inventa ningún
dato.

**El Excel de la ronda.** Es un Excel nuevo, con una fila por movimiento. Las columnas de entrada van en azul;
las calculadas (responsable y código de coste del centro, edad, días de contrato, letra del DNI, estado del
documento y primer aviso) son fórmulas de verdad, que se recalculan si alguien cambia un dato a mano. Edades y
caducidades se miden a la «fecha de la ronda» y no a la de hoy, para que el resultado no cambie al abrirlo otro
día.

**Guardar trabajadores (opcional).** Para no volver a escribir los datos de una persona, la app puede
guardarlos en este mismo navegador, protegidos con una contraseña que eliges tú. Sin esa contraseña los datos
no se pueden leer, ni siquiera mirando dentro del navegador. No se guardan el IBAN ni el domicilio (en un reingreso hay que leerlos o escribirlos otra vez). Si se
pierde la contraseña no hay forma de recuperarlos: hay que borrar el guardado y empezar de nuevo. Si pasan 120
días sin abrirlo, se borra solo. Al cerrar la sesión, los formularios que se habían rellenado desde un
trabajador guardado se vacían; lo que se haya escrito a mano se queda.
Técnicamente: PBKDF2-SHA256 con 600.000 vueltas deriva una llave que envuelve una llave AES-GCM de 256 bits
al azar, con un IV nuevo en cada guardado; en `localStorage` solo hay texto cifrado (diseño en la cabecera de
`app/js/nucleo/almacen-cifrado.js`).

## De la foto al Excel

![El alta con los papeles de un caso de demo ya leídos: miniaturas y tipo de cada papel, lo que falta, y el formulario rellenado con la marca «leído del documento», el recorte de la foto junto a cada dato, el BIC y el titular junto al IBAN, y apellidos y nombre en ámbar](captura.png)

Lo normal es que los papeles de una persona lleguen como fotos hechas con el móvil: el DNI sacado sobre la mesa, algo torcido; el
certificado del banco con poca luz; el papel de la Seguridad Social del revés, o todo junto en un PDF escaneado.
Hoy alguien lo copia a mano a un Excel. Con esta app el recorrido es:

1. **Llegan los papeles.** Se sueltan en la pantalla de Alta (o se eligen del disco), de uno en uno o todos a la vez,
   como fotos o como PDF (hasta 20 páginas por PDF). Cada foto o página sale con su miniatura, el tipo de papel que
   la app ha reconocido y una barra de avance.
2. **La app los lee en el ordenador, sin internet.** Un motor de reconocimiento de texto (tesseract.js) que va dentro
   de la carpeta de la app. Nada sale de la página ni se guarda (ni en el navegador), y la política de seguridad de la
   página (CSP) impide cualquier conexión a la red. Para cada foto la app prueba el giro (derecha, del revés, de lado),
   la endereza si está torcida y decide qué papel es por sus palabras y sus campos, no por su diseño.
3. **Rellena el alta y marca qué revisar.** Cada dato rellenado lleva la marca «leído del documento», su semáforo de
   siempre y, junto a él, **el recorte de la foto de donde salió** y la frase de qué papel es. Un dato solo se rellena si
   pasa su comprobación; si no, el campo queda vacío y un aviso dice qué se leyó. Lo que se lee con dudas queda en
   ámbar con su motivo; un documento caducado da un aviso rojo. Lo escrito a mano no se pisa. Si en la misma tanda hay
   papeles de personas distintas, no se mezclan: no se rellena nada y se avisa.
4. **Dice qué falta.** Junto al resumen aparece «Falta: …» con lo que no se ha encontrado (el documento de identidad,
   su reverso, el papel de la Seguridad Social, el certificado del banco) o que está pero no se ha podido leer.
5. **Los datos quedan guardados, cifrados** si la persona lo pide: nada se guarda hasta que revisa y pulsa «Guardar
   trabajador» (ver «Guardar trabajadores»). El IBAN y el domicilio **no se guardan** (decisión consciente: son los datos
   más delicados), así que en un reingreso hay que volver a leerlos o escribirlos.
6. **Al final, el Excel.** Se descarga el Excel de alta con su columna de comprobación, como siempre.

### Qué lee

| Papel                                     | Qué saca                                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| DNI, NIE y tarjeta de residencia          | Apellidos, nombre, número, nacimiento, sexo, validez y nacionalidad; del reverso, el domicilio              |
| Pasaporte y certificado de la UE          | Lo mismo que el anverso (el certificado, con sus campos etiquetados); ninguno da el domicilio               |
| Zona de lectura (la de líneas con «<»)    | Se leen sus líneas con los dígitos de control; si fallan, se intenta repararlas; vale la que cuadra         |
| Permiso de conducir                       | Apellidos, nombre, nacimiento y número; su fecha de validez no es la del documento de identidad y no se usa |
| Resguardo o resolución de extranjería     | Nombre, número, nacimiento y nacionalidad; el nombre sale repartido y queda siempre en ámbar                |
| Certificado o captura de la app del banco | IBAN con su módulo 97, BIC y titular de la cuenta, con si coincide con la persona                           |
| Papel de la Seguridad Social              | Número de afiliación con su dígito de control, junto a una palabra que lo anuncie                           |
| Nómina                                    | Ningún dato propio: sirve para confirmar que el papel es de la misma persona                                |

- **Zona de lectura con controles.** En el DNI, la tarjeta, el pasaporte y el visado la app lee las líneas de abajo y
  comprueba sus dígitos de control. Con un error de lectura prueba a repararlas (letras y cifras por posición) y solo
  las usa si cuadran más controles. Una letra o cifra dudosa nunca se da por buena sin esa comprobación.
- **Domicilio comprobado.** Se lee por posición (no por el orden del texto) y se contrasta con una tabla de códigos
  postales, municipios y provincias de GeoNames: el código de otra provincia se descarta, una población con errata se
  corrige y lo que se deduce lleva su nota en ámbar. La calle se compara con un callejero **de demostración** (solo las
  calles inventadas de los documentos de muestra): con un callejero real habría que cargar otro, con el mismo formato.
- **Cotejo entre documentos.** Un dato de identidad queda «confirmado por N documentos» cuando otros papeles citan el
  mismo DNI o NIE y traen el nombre. Si el banco, la Seguridad Social o una nómina citan otro documento, o el titular de
  la cuenta no coincide con la persona, hay un aviso en ámbar. La identidad manda en este orden: zona de lectura con
  controles, permiso, resguardo, certificado de la UE, texto del documento.
- **Junto al IBAN**, además del recorte, la app enseña el BIC y el titular de la cuenta (coincide o no con la persona).
  Es información para quien revisa: no hay casilla nueva ni columna nueva en el Excel.

**Es una ayuda, no un sustituto de mirar.** La lectura se equivoca a veces y todo lo leído hay que revisarlo antes de
descargar el Excel.

### Cómo probarlo sin papeles reales

El botón «Probar con documentos de demo» de la pantalla Alta carga uno de ocho casos: limpio, torcido, del revés,
oscuro y muy comprimido, como enviado desde el móvil, pasaporte caducado, permiso con nómina y captura de la app del banco,
resguardo de extranjería, y certificado de la UE con un PDF escaneado de dos páginas. Los mismos archivos están en
`demo/documentos/`, y `demo/documentos/RESPUESTAS.md` dice qué debe leerse de cada uno (y qué no debe rellenarse).
Todos son inventados: llevan la marca «MUESTRA · DOCUMENTO FICTICIO», una silueta en lugar de foto y ningún diseño
oficial. Esos mismos archivos se pueden soltar en la pantalla a mano, igual que fotos tuyas (no salen de tu equipo).

### Límites, sin adornos

- **Está en desarrollo.** La lectura se ha probado con los documentos inventados de este repositorio, no con
  documentos reales, y no está probada al 100 %: es una propuesta, no una herramienta de producción.
- **Es lectura de texto, no magia.** Con fotos muy oscuras, borrosas o muy comprimidas se lee peor: en el pasaporte
  oscuro de la demo el motor tiene un 42 % de confianza y casi todo sale de la zona de lectura con notas en ámbar. Una
  foto recta, cercana y con luz se lee mucho mejor. Con poca confianza, lo más honesto es repetir la foto.
- **Resultados no idénticos entre equipos.** El reconocimiento de texto no es determinista del todo entre versiones del
  motor ni entre equipos: si se actualiza tesseract.js hay que volver a pasar las pruebas de pantalla.
- **PDF con límites.** Se leen hasta 20 páginas de cada uno (se salta la digital cuyo propio texto demuestra que no aporta nada); los que traen imágenes JPEG 2000 o JBIG2, o tipografías
  que piden tablas de caracteres que no se incluyen, pueden salir en blanco (ver `app/lib/pdf/LICENCIAS.md`).
- **Domicilio.** Solo se lee del reverso del documento de identidad. La tabla de códigos postales no trae todos los
  municipios ni los códigos más nuevos: lo que no conoce se deja como se leyó, sin ámbar. El callejero es de
  demostración. El número, el piso y la puerta no se comprueban.
- **Solo español, 134 países.** El motor usa el idioma español, y la tabla de nacionalidades de la zona de lectura tiene
  134 países: un código que no está queda sin rellenar.
- **Papeles que se reconocen pero no se leen.** El visado y el volante de empadronamiento se identifican (para no
  confundirlos con otra cosa) y se ignoran; también las solicitudes, los antecedentes y los mensajes de texto.
- **Peso.** El motor y el idioma español ocupan unos 6,6 MB (`app/lib/ocr/`), el lector de PDF 1,9 MB (`app/lib/pdf/`) y
  las imágenes de demo unos 6,3 MB (`app/lib/demo/`, que solo se cargan al pulsar el botón de demo). Sin eso, la app pesa
  menos de 1 MB. La primera lectura tarda unos segundos más porque arranca el motor; después, unos segundos por foto
  (más si hay que probar varios giros).
- **Navegadores.** Se ha probado solo en Chrome. El motor necesita WebAssembly con SIMD (Chrome 91, Firefox 89,
  Safari 16.4 o posteriores); Firefox y Safari no se han probado. Con doble clic funciona en Chrome; si en tu
  navegador la lectura no arranca, la propia pantalla lo dice en una frase y la solución es servir la carpeta: desde
  la raíz del repositorio, `python3 -m http.server` y abrir `http://localhost:8000/apps/movimientos-de-personal/app/index.html`.
  El resto de la app no lo necesita.

### Atribución

Los códigos postales, municipios y provincias con los que se contrasta el domicilio proceden de **GeoNames**
(<https://www.geonames.org>, «Postal Codes» de España), con licencia
[Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Se han quitado campos y lugares que
no son municipios y se han abreviado los rangos; el detalle está en `app/lib/geo/LICENCIAS.md`. Las licencias de
tesseract.js, de pdf.js y de sus datos están en `LICENCIAS.md` de `app/lib/ocr/` y de `app/lib/pdf/`.

**Cómo probarla.** Abre `app/index.html` con doble clic. No hace falta instalar nada ni tener conexión. Pulsa
«Probar con documentos de demo» en la pantalla Alta, o rellena el alta con los datos de `demo/CASOS_VALIDACION.md`
(hay DNI, IBAN y NUSS válidos, inválidos y de frontera) y fíjate en cómo cambia el semáforo; o abre
`demo/ejemplo_ronda_movimientos.xlsx`, que es el tipo de Excel que saca la pantalla Movimientos.

**Cómo está hecha.** HTML, CSS y JavaScript sin servidor, con el kit común del repositorio (`comun/`). Genera
los Excels en el propio navegador y la CSP de la página prohíbe cualquier conexión a la red. La lógica está en
`app/js/nucleo/` y se prueba en Node; la interfaz, en `app/js/pantalla/` (más detalle en `app/ARQUITECTURA.md`).

## El motor de lectura en C#

El motor de lectura lo escribí primero en C# (.NET 10), como proyecto personal. La app web de la carpeta `app/` es su
**traducción a JavaScript, regla a regla**. El código original del motor está en `motor-csharp/`, solo para leer: no se
puede abrir en el navegador ni se ha compilado aquí, y los modelos de reconocimiento de texto no se publican
(`motor-csharp/README.md` dice cuáles son). La app que se prueba es la de `app/`.

**Datos.** Todo es inventado: trabajadores («Persona 01», «Apellidos Demo 01»), centros («Centro Demo 1–8»),
responsables y códigos de coste. Los DNI/NIE, IBAN y NUSS se generan con su algoritmo para que cuadren, pero son
ficticios: los DNI empiezan por 0000, el banco del IBAN (9999) no es de ninguna entidad y los NUSS usan números
pequeños. No se puede garantizar que alguno coincida con uno real. Los importes del finiquito de ejemplo
(3.000 € y 800 €) son inventados y no se parecen a ningún salario ni coste real.

| Carpeta                                 | Qué hay                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `app/`                                  | La aplicación (`index.html`, `css/`, `js/nucleo/`, `js/pantalla/`)                             |
| `motor-csharp/`                         | Código original del motor de lectura (C#, .NET 10), solo para leer                             |
| `demo/ejemplo_ronda_movimientos.xlsx`   | Ronda de ejemplo de 5 personas, con fórmulas, un DNI mal y un documento a punto                |
| `demo/centros_demo.xlsx`, `listas.xlsx` | Centros y listas (motivos, categorías, convenios…) que usan la app y la ronda                  |
| `demo/CASOS_VALIDACION.md`              | Casos de DNI, IBAN, NUSS, caducidad, CP y fechas con el resultado esperado                     |
| `demo/documentos/`                      | Fotos y un PDF de documentos inventados (8 casos) y `RESPUESTAS.md` con lo leído               |
| `app/lib/`                              | Motor de lectura, lector de PDF y códigos postales (de terceros, con `LICENCIAS.md`) y la demo |
| `herramientas/generar_demo.py`          | Genera los Excels, los casos y `app/js/datos-demo.js` (semilla fija)                           |
| `herramientas/generar_documentos.py`    | Dibuja los documentos de muestra (Pillow, semilla fija) y sus respuestas                       |
| `herramientas/preparar_ocr.py`          | Copia a `app/lib/ocr/` lo que necesita el motor, desde una instalación de npm                  |
| `pruebas/`                              | Pruebas del núcleo (`node --test`) y de la pantalla con un Chrome real                         |

**Pruebas.** Desde la raíz del repositorio, después de `npm install`:

```
npm test                  # todas las pruebas de núcleo de todas las apps (node --test)
npm run test:pantalla     # pruebas de pantalla de todas las apps; necesita Chrome
```

Las de pantalla abren `app/index.html` en Chrome. Si Chrome no está en la ruta habitual, indica la tuya con la
variable `CHROME_PATH`: `CHROME_PATH=<ruta del ejecutable> npm run test:pantalla`. Solo esta app:
`node --test "apps/movimientos-de-personal/pruebas/*.test.js"`,
`node apps/movimientos-de-personal/pruebas/pantalla.prueba.js` y
`node apps/movimientos-de-personal/pruebas/pantalla-documentos.prueba.js` (esta lee las fotos de demo con el
motor de verdad, también desde `python3 -m http.server`, y tarda un minuto); `pantalla-papeles.prueba.js` y
`pantalla-pdf.prueba.js` cubren los papeles nuevos, el PDF y los recortes.

**Para regenerar la demo**, desde la misma carpeta: `python3 apps/movimientos-de-personal/herramientas/generar_demo.py`.
Reescribe los tres Excels, `CASOS_VALIDACION.md` y `app/js/datos-demo.js`. Después hay que recalcular las
fórmulas de `ejemplo_ronda_movimientos.xlsx` (abrirlo y guardarlo con LibreOffice sirve) para que lleve sus valores.
`captura.png` se rehace con `NODE_PATH=<carpeta con playwright-core>/node_modules node apps/movimientos-de-personal/pruebas/hacer-captura.js`
(Chrome, datos de demo, reloj simulado a 16/03/2026). Los documentos de muestra se regeneran con `python3 apps/movimientos-de-personal/herramientas/generar_documentos.py`
(necesita Pillow; reescribe `demo/documentos/`, `RESPUESTAS.md`, `app/js/datos-demo-casos.js` y
`app/lib/demo/datos-demo-documentos.js`). Pillow usa las tipografías del equipo, así que los píxeles pueden variar un
poco de un equipo a otro; lo que se lee debe seguir siendo igual.
