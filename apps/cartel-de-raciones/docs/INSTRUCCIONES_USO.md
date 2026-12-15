# Instrucciones de uso · Racions Menjador

**Qué hace:** prepara e imprime el cartel A4 de raciones del comedor.
**Quién la usa:** cocina.
**Necesita:** un ordenador con Chrome o Edge (ver `LIMITACIONES.md`). Sin Internet, sin instalar nada, sin administrador.

## La primera vez

1. Copia la carpeta `cartel-de-raciones` **entera** en Documentos (o donde quieras). No saques ni muevas nada de dentro.
2. Doble clic en `index.html`. Se abre en el navegador.
3. Verás la **portada**: saludo, fecha, dos cifras (la rotación cargada, que al principio pone «Cap», y el formato del cartel) y dos tarjetas: **Cartell de racions** y **Gramatges**. A la izquierda, una barra con las mismas herramientas. El bloque plegado «Altres eines» tiene las pruebas automáticas; no hace falta usarlo.
4. Pulsa **Cartell de racions**. Tiene una barra de 4 pasos (Rotació i dia → Plats i racions → Comprovar → Cartell): los hechos llevan un tic y, al pulsar uno, vas a su sección. **Gramatges** son dos tablas de consulta (genéricos y calculados); solo se leen. En una pantalla pequeña la barra lateral se reduce a iconos.

No sale nada de tu ordenador: todo ocurre dentro de la pestaña.

## Lo mínimo para sacar un cartel (sin Excel)

1. En **2 · Plats i racions**, escribe el plato en la primera fila de «1r plat» (hasta 3 filas) y su ración, escrita o elegida en el desplegable «Triar» de al lado (columna «Habituals»). Igual con «2n plat».
2. Mira la **Data del cartell**: viene con la de hoy. Cámbiala si el cartel es para otro día.
3. Mira **3 · Comprovar**. Si pone «✓ Tot a punt per imprimir», sigue.
4. En **4 · Cartell** verás el cartel. Pulsa **Imprimir / Desar PDF**.

**Las filas en blanco no salen en el cartel.** Con un solo plato ya sale un cartel. **Buidar** vacía los platos y pone la fecha de hoy.

## Con la rotación (Excel, opcional)

1. En **1 · Rotació de menús**, arrastra el Excel (`.xlsx` o `.xlsm`) a la zona punteada, o haz clic y elígelo. La primera vez dice «Llegint…» unas décimas; es normal. Si sueltas varios archivos, se lee solo el primero y la app lo dice. Al terminar, la pantalla indica **qué hoja del Excel ha leído y cuántas ha ignorado**; si la hoja leída está oculta, o hay rotación en más de una hoja, sale un aviso amarillo en «3 · Comprovar» (de varias hojas gana la que tiene más días: R-02). El nombre de la hoja no se recuerda al recargar la página.
2. La app propone la **semana y el día de hoy** (sábado y domingo, el lunes siguiente) y rellena platos y raciones. Si cambias **Setmana** o **Dia**, o vuelves a cargar el Excel, lo escrito (también lo escrito a mano) se sustituye por lo de la rotación. Puedes corregir cualquier plato o ración a mano.
3. La app recuerda en este navegador los **nombres de los platos** (nada más), así que la próxima vez ya está cargada. Si cambias la semana a mano, recuerda «esta semana es la que has elegido» y sigue contando sola cada lunes.
4. **Oblidar rotació** borra la rotación recordada (no la semana elegida).

El Excel necesita las cabeceras `SETMANA 1`, `SETMANA 2`… en las 10 primeras filas, y debajo los días (`DILLUNS`…`DIVENDRES`) con las filas `PRIMERO`, `SEGUNDO`, `PLANXA`, `VERDURA`. Se aceptan también PRIMER, SEGON y PLANCHA.

## Los avisos de «3 · Comprovar»

**En rojo = no se puede imprimir hasta arreglarlo:**

- «Cal escriure com a mínim el nom d'un plat.» Escribe al menos un plato.
- «La data no és vàlida.» Elige la fecha con el selector.

**En amarillo = se puede imprimir, pero conviene mirarlo.** La app no cambia nada por su cuenta (definición A1–A6: `REGLAS_NEGOCIO.md`, R-09).

| Aviso                                                                              | Qué significa                                                                                                                                                                        | Qué hacer                                                   |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| «… no té ració: el cartell sortirà sense ració» (A4)                               | Plato sin ración                                                                                                                                                                     | Escribir la ración, o dejarlo así si es lo que quieres      |
| «El dia triat té més de 3 plats en una columna; no hi caben: …» (A1)               | La rotación trae 4 o más platos en una columna; el cartel admite 3                                                                                                                   | Mirar cuáles quedan fuera y cambiarlos a mano si hace falta |
| «La data del cartell cau en … però la rotació mostra …» (A3)                       | Ej.: hoy es sábado, se propone el lunes pero la fecha sigue siendo sábado                                                                                                            | Cambiar la fecha o el día                                   |
| «N files de la rotació s'han ignorat o retallat: …» (A2, A5…)                      | Filas del Excel que no han entrado como plato. El motivo va entre paréntesis (abajo)                                                                                                 | Si falta un plato, escribirlo a mano                        |
| «… no cap a la caixa del cartell ni amb la lletra més petita: sortirà tallat» (A6) | El nombre es demasiado largo y se sale de su caja                                                                                                                                    | Acortarlo o separarlo con espacios                          |
| «Aquesta rotació no s'ha pogut recordar en aquest navegador»                       | La rotación funciona en esta sesión pero no se ha podido guardar (muy grande o navegador sin espacio). Si es la semana elegida lo que no se guarda, sale un aviso emergente parecido | Volver a cargar el Excel la próxima vez                     |

Motivos entre paréntesis en «files ignorades o retallades»:

- **servei desconegut:** servicio que la app no conoce (por ejemplo POSTRES). Solo se leen PRIMERO, PRIMER, VERDURA, SEGUNDO, SEGON, PLANXA y PLANCHA.
- **error de fórmula d'Excel:** la celda del plato era un error (`#N/A`, `#¡REF!`…). No sale en el cartel.
- **fila de total o resum:** la celda decía TOTAL, SUBTOTAL, SUMA o RESUM. No se toma como plato.
- **fórmula sense valor desat:** fórmula que nunca se calculó (el Excel lo hizo un programa). Abre el Excel, guárdalo y vuelve a cargarlo.
- **nom retallat a 120 caràcters:** el nombre era larguísimo y se ha recortado.
- **massa plats en un dia / massa setmanes:** más de 30 platos en un día o más de 60 semanas; lo que sobra no se lee.
- **full molt gran:** solo se leen las 2.000 primeras filas y 300 primeras columnas.

Los cuadres de abajo («Plats escrits = caixes dibuixades…») deben salir con ✓. Si no, **Imprimir** se desactiva.

## Imprimir

Pulsa **Imprimir / Desar PDF**. En el diálogo del navegador: elige la impresora, o «Desa com a PDF» (propone `Racions AAAA-MM-DD`). Papel **A4 apaisado**, **sin márgenes**, escala **100 %**; ya viene así. Si el cartel sale en 2 páginas o más pequeño: márgenes = «Ninguno» y escala 100 %.

El cartel va **a sangre**: las bandas de color llegan al borde. Una impresora de oficina no imprime los 4-5 mm del borde, así que puede quedar un filo blanco. Es de la impresora, no de la app.

**Los platos escritos no se guardan al cerrar la pestaña:** imprime o guarda el PDF antes de cerrar.

## Si algo falla

Mensajes en rojo bajo la zona de carga, cuando el Excel no se puede leer:

- «El fitxer no sembla un full de rotació.» (primera frase del mensaje): faltan las cabeceras `SETMANA n` o los días como se explica arriba.
- Estos mensajes (en catalán, tal como salen) significan que el archivo no es un Excel `.xlsx` válido:
  - «El fitxer està buit (0 bytes).»
  - «Aquest fitxer és un Excel antic (.xls) o un Excel protegit amb contrasenya. Obre'l a Excel i desa'l com a «Llibre d'Excel (.xlsx)» sense contrasenya.»
  - «Aquest fitxer no és un Excel (.xlsx): el contingut no coincideix amb l'extensió. Tria el full de rotació desat des d'Excel.»
  - «El fitxer d'Excel està malmès o incomplet. Torna'l a desar des d'Excel (o torna a copiar-lo) i prova-ho de nou.»
  - «El fitxer té massa parts per ser un full de rotació.» y «El fitxer és massa gran per llegir-lo amb seguretat (descomprimit passa de 64 MB). El full de rotació ha de ser un Excel petit.»

  Qué hacer: abre el archivo en Excel y guárdalo como **Libro de Excel (.xlsx)** sin contraseña. Un `.txt` o `.png` con la extensión cambiada no se lee.

- «No s'ha pogut carregar lib/xlsx.full.min.js»: la carpeta está incompleta; vuelve a copiarla entera.
- Aviso emergente «Aquest tipus de fitxer no es pot carregar aquí» o «El fitxer és massa gran (màxim 25 MB)»: el archivo no es `.xlsx`/`.xlsm` o pesa demasiado.

Otros casos:

- **La rotación ha desaparecido:** se borraron los datos del navegador (o el PC los borra al cerrarlo). Vuelve a cargarla.
- **El texto del cartel sale con otra letra:** falta la carpeta `lib/poppins`. Copia la carpeta entera otra vez.
- **Escribes un plato y no sale nada:** hace falta al menos un plato y una fecha válida.
