# Instrucciones de uso · Escandalls

**Qué hace:** monta el presupuesto de un evento de catering (productos de la tarifa, mano de obra y beneficio) y genera el **Excel interno** y el **tiquet del cliente**. Además, prepara el Excel para pedir a compras que active o retire productos.
**Quién la usa:** cocina / responsable de operaciones.
**Necesita:** un ordenador con Chrome o Edge (probado en Chrome). Sin Internet, sin instalar nada, sin permisos de administrador.

## Abrir

1. Copia la carpeta `escandallos` en Documentos (o donde quieras).
2. Doble clic en `index.html` → **Generador d'escandalls** o **Activació de producte**.

## Generador d'escandalls

1. **Dades de l'esdeveniment:** client, esdeveniment, data, comensales (PAX) y horas de mano de obra (personas × horas: 2 personas × 4 h = 8).
2. **Afegeix productes:** escribe 2 letras del proveedor, ↑↓ y Enter; lo mismo con el producto; escribe la cantidad y Enter.
   - **Producto primero:** también puedes escribir el producto sin elegir proveedor (p. ej. «lomo»). Salen los de **toda** la tarifa; si tienen varios proveedores dicen «2 proveïdors · des de 10,000». Al elegir uno salen los proveedores **del más barato al más caro**; elige uno y se rellenan proveedor y precio.
   - Si va por **milers**, elige Milers / Centenes (por defecto) / Unitats: arriba se ve el precio de la unidad elegida.
   - **És material** para platos, vasos, servilletas… (se pre-marca solo).
   - **Producte manual:** para algo que no está en la tarifa: nombre, precio por unidad y cantidad.
3. **Línies:** pasa el ratón por el total de una línea para ver la cuenta. **Edita** cambia cantidad y tipo; **Tiquet** decide si la línea sale al tiquet del cliente y con qué nombre (no cambia el precio); ✕ la quita. En amarillo, los avisos (precio 0, producto repetido, tarifa antigua…).
4. **Resum i exportació:** comprueba el total y los cuadres (✓). Si algo está en rojo no se puede exportar ni desar. El **total** se queda fijo en la franja de arriba mientras bajas por la pantalla (en una pantalla estrecha, de menos de 900 px, deja de ser fija).
   - **Genera l'Excel intern:** se descarga en Baixades (`Client - Esdeveniment AAAAMMDD_HHMM.xlsx`).
   - **Imprimeix / Desa el PDF del client:** abre el diálogo de impresión; elige la impresora o «Desa com a PDF». A4, sin márgenes (el tiquet ya lleva los suyos).
   - **Generar el Excel o imprimir no guarda** el presupuesto en el historial; si hay cambios sin guardar, el mensaje te lo recuerda.
   - **Desa** lo guarda en el historial de este navegador; si ya estaba guardado, lo **actualiza** (no crea otro). **Desa com a còpia** (activo solo si ya hay uno guardado) guarda otro aparte. Arriba a la derecha, el aviso ámbar «Canvis sense desar» dice que falta guardar y pasa a gris «Desat a l'historial» al guardar.
   - **Descarrega el fitxer (.json)** (para guardarlo donde quieras), **Obre un fitxer…** (también abre los de la app antigua), **Historial** (abrir, eliminar, exportar/importar una copia), **Configuració**, **Buida-ho tot**.

## Activació de producte

Desde la portada o la barra lateral. Hasta 20 productos por ronda.

1. **Tria el producte:** escribe 2 letras del producto (o del proveedor), ↑↓ y Enter; si lo tienen varios proveedores, elige uno. Sale la **ficha**: códigos y nombres, precio, unidad y fecha de la tarifa. Con precio 0 la ficha sale en amarillo: comprueba que no falte (se puede añadir igualmente).
2. **Omple les dades:** la **data d'inici** es obligatoria (puede ser pasada); la **data de fi**, vacía, se escribe «-». Elige **INCLUIR** o **EXCLUIR** (no hay ninguno marcado: hay que elegir cada vez). Elige el **centre**; la app recuerda el último. Pulsa **Afegeix a la ronda**.
3. **Revisa la ronda:** la tabla lista lo añadido, en orden. **Treu** quita una línea. No entra el mismo producto del mismo proveedor dos veces ni más de 20. El chip amarillo («Ronda a mitges · N productes») dice cuántos lleva.
4. **Genera l'Excel:** se descarga `aaaa-mm-dd activacio productes.xlsx` en Baixades, con dos hojas. **La ronda se vacía** al descargar: la siguiente empieza de cero. Si algo falla, la ronda se conserva. **Buida la ronda** la borra (con confirmación).

- La ronda **no se guarda**: si cierras o recargas con una ronda a medias, el navegador avisa antes.
- Los **títulos de las columnas son provisionales** hasta que llegue la plantilla vacía definitiva (siempre sale un aviso amarillo). Comprueba el Excel antes de mandarlo.

## Configuració

- **Mà d'obra:** preu base × factor = tarifa por hora (20 × 1,25 = 25 €/h con los valores de demostración).
- **Benefici:** % sobre el coste total, mano de obra incluida (20 %).
- **Tarifes de compra:** muestra cuántos productos hay y la fecha de la última tarifa. **Actualitza els preus des d'un Excel…** (una vez al año): elige el listado nuevo (`.xlsm` o `.xlsx` con la hoja `BBDD`; en `demo/` hay uno de ejemplo). Esta opción necesita `modulos/dialogos.js`, que falta en esta copia (ver `LIMITACIONES.md`). Antes de cambiar nada dice cuántos precios cambian, cuántos productos son nuevos y cuántos desaparecen. **Substitueix la tarifa** borra la anterior y guarda la nueva en este navegador (también al volver a abrir). **Torna a la tarifa original de la carpeta** deshace el cambio. Los escandalls ya hechos no cambian.

## Cómo se ve

- A la izquierda, la **barra lateral** con las herramientas (Treball) y las de consulta; la que usas va marcada. En una pantalla pequeña se reduce a iconos.
- Arriba, la **cabecera** con el camino («Escandalls › módulo»), el título del trabajo en curso y la fecha.
- Los módulos de varios pasos tienen una **barra de pasos**: los hechos llevan un tic; pulsa uno para ir a su sección.
- Al imprimir, la barra y la cabecera desaparecen y solo sale el tiquet.

## Si algo falla

- «No hi ha cap tarifa carregada»: falta `datos/tarifa.js`. Vuelve a copiar la carpeta entera o carga la tarifa desde Configuració.
- «No s'ha pogut carregar lib/xlsx.full.min.js»: la carpeta está incompleta; vuelve a copiarla entera. La librería de Excel se carga solo al elegir el Excel de tarifas o al generar el Excel de activación (la primera vez tarda unas décimas más). En la activación, si falla, la ronda **no se pierde**.
- «El fitxer no té el full 'BBDD'»: has elegido un Excel que no es el listado de tarifas. Un archivo vacío, que no es Excel, `.xls` antiguo, con contraseña, cortado o demasiado grande también se rechaza con un mensaje que dice qué hacer.
- «Aquest fitxer és una còpia de l'historial»: lo has abierto con «Obre un fitxer…»; impórtalo desde Historial › Importa una còpia.
- El historial ha desaparecido: se borraron los datos del navegador. Si tenías una copia (`.json`), impórtala desde Historial.
- Al cerrar o recargar la pestaña con un presupuesto sin guardar, el navegador avisa: pulsa **Desa** antes. Lo mismo al abrir otro presupuesto desde el historial o un archivo.
- Excel avisa de «contenido ilegible» o no abre el archivo: el Excel interno no se ha probado en Excel real; usa mientras tanto el tiquet y el `.json`.
