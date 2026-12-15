# Instrucciones de uso · Motor RR

## Abrir la app

1. Descarga la carpeta de la app donde quieras.
2. Doble clic en `index.html`. Se abre en el navegador (probado en Chrome). No hay que instalar nada ni tener conexión.
3. Elige una de las tres herramientas (Números final de mes, Menús menjador, Números esmorzar). «Historial i comparatives» y «Proves de les regles» están plegadas en «Altres eines», abajo. Con «← Inici» vuelves a la portada.

> No muevas las subcarpetas (`css`, `js`, `lib`, `datos`, `modulos`): las páginas las necesitan.

Para probarla hay Excel de demostración inventados en `demo/` (ver `demo/RESULTADOS_ESPERADOS.md`, con lo que debe salir con cada uno).

## Números final de mes

1. Arrastra el Excel de ventas (por ejemplo `demo/V1_…`) y, a la vez o después, el **full Calcul** del año de contrato (por ejemplo `demo/C1_…`). La app reconoce cuál es cuál. Se elige cada vez; la app no lo guarda.
2. Arriba sale el **desglose del mes**: sencers y mitjos de Cole y de Resi, Bonificació al client y menús de profesores. Septiembre sale en **dos filas** (1–9 y 10–30) porque el año de contrato empieza el 10.
3. Debajo, el **acumulado del año de contrato** con los meses del full más el mes nuevo (en azul).
4. **«Descarrega el Calcul actualitzat»** enseña qué cambia (antes → después) y descarga una copia con solo las celdas del mes cambiadas. El original no se toca; se recalcula al abrirlo en Excel. Si el mes ya estaba igual, lo dice.
5. Las filas sin marcar (por ejemplo, entregas de otro mes que han entrado en el archivo) no se escriben si no se marcan.
6. Si falta el full de otro año de contrato (septiembre 1–9 pertenece al año anterior), avisa de cuál; se carga con «Carrega el full Calcul…» y se descargan los dos.
7. «Exportar l'informe Excel» descarga el informe de ventas con gráficos.
8. Si avisa de **correos desconocidos**: menú «⋯» → «Gestionar els correus de comensals…» y se marcan como Residència o Col·legi (se guarda solo una huella, no el correo).

## Menús menjador

1. Arrastra el Excel de pedidos del día.
2. La primera vez que aparece un plato nuevo pregunta si es **1r, 2n u otros** (viene sugerido: «Desa»). Se recuerda; se puede cambiar en cada plato o con «Tipus dels plats…».
3. Comprueba la **Data del servei** (sale del archivo; si no, hoy). Los **viernes** se marca sola la hoja de bistec; otros días se puede marcar.
4. Revisa la comanda por franjas: con **+ / −** se ajustan las raciones y con el lápiz se corrige el nombre (si ya existe otro igual, pregunta antes de juntarlos).
5. **«Previsualitza i imprimeix»** muestra las hojas tal como saldrán en papel: **Cuina** (todas las horas, platos por tipo), **Menjador** (una hoja por hora con cada comensal, su 1r y su 2n) y, si toca, **Bistec**. Cada hoja ajusta sola la letra para caber en **un A4**; si no cabe ni con la letra mínima, lo avisa y la reparte en varios A4. Con la vista previa abierta el resto de la pantalla no responde (ni con el Tab): se cierra con «Torna a la comanda» o con Esc.
6. Se desmarcan las hojas que no hagan falta. «Imprimeix» abre el diálogo de impresión del navegador (impresora o «Guardar como PDF»); «Imprimeix i desa al historial» además anota el resumen.

## Números esmorzar

1. **Antes** de cargar el archivo, elige el período de facturación, el año y el precio de los extras no listados (por defecto 1 €): los días del mes multiplican los importes.
2. Arrastra el Excel de la guía de servir.
3. Se puede buscar un residente o filtrar por planta. Los extras que la app no conoce salen en amarillo: con «⋯» → «Editar el tarifari de preus…» se les pone precio y se recalcula.
4. «Descarregar factura» baja el Excel. Lo marcado FILLA se ve pero no se cobra.

## Historial i comparatives

- **Informes desats**: buscar, descargar la copia o eliminar. Lo que tiene más de 12 meses se borra solo al abrir y lo dice.
- **Comparativa i gràfiques**: evolución mes a mes y «Exportar a Excel».

## Si algo falla

- Cada mensaje dice qué ha pasado y qué se ha encontrado (por ejemplo las pestañas del Excel). Lo más habitual: se ha elegido otro archivo.
- Si sale una pantalla en blanco o un error raro: F5.
- Para comprobar que todo está bien: `pruebas/pruebas.html` debe mostrar todo en verde.

## Cómo se ve la aplicación

- A la izquierda, la **barra lateral** con las herramientas (Treball) y las de consulta; la que se está usando va marcada.
- Arriba, la **cabecera** con el camino («Motor RR › módulo»), el título del trabajo en curso (por ejemplo «Novembre 2026»), el archivo cargado y la fecha.
- Las herramientas con varios pasos tienen una **barra de pasos**: los pasos hechos llevan un tic y dicen qué se hizo; pulsar uno vuelve a su sección.
- En una pantalla pequeña la barra lateral se reduce a iconos. Al imprimir, la barra y la cabecera desaparecen.
