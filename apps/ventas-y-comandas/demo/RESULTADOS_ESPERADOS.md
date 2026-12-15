# Archivos de demo · lo que debe salir en cada caso

**Todo es inventado** (nombres, correos, centros y precios). Los archivos imitan exportaciones típicas de programas de gestión (exportación de ventas, pedidos diarios, guía de servir y hoja de cálculo anual). Las cifras esperadas se calculan al generar cada archivo (`herramientas/generar_excels.py`), no leyendo lo que devuelve la app. Para probar: abre `index.html` y arrastra los archivos a cada pantalla.


## 1 · Números final de mes

Abre **Números final de mes** y arrastra a la vez el archivo de ventas y la hoja de cálculo anual. Se descarga un `…_actualitzat_….xlsx`; el original no se toca. Solo cambian las 4 celdas azules del mes.

| Archivos | Debe salir |
|---|---|
| `V1_Ventas_noviembre_2026` + `C1_Calcul_2026_hasta_octubre` | Desglose **Novembre 2026** (año de contrato 2026): sencers Cole / mitjos Cole / sencers Resi / mitjos Resi = **349 / 223 / 150 / 120**. Dinero neto **3.413,00 €**; comensales: **270** de la residencia y **607** del colegio. Estado «buit al full». Acumulado del año: de enero a octubre ya llenos + noviembre «nou». Al descargar solo cambian C23:F23. Avisa de 1 correo desconocido (`persona009@extern.demo.example`, que cuenta como colegio); los correos `persona1@demo.example` y `persona3@demo.example` ya están en la lista de datos/correus-base.js. |
| `V2_Ventas_enero_2027_con_2_dias_de_diciembre` + `C2_Calcul_2027_vacio` | **El archivo cruza el cambio de año.** Principal: **Gener 2027** del contrato **2027** = **313 / 222 / 144 / 116**. Además aparece **Desembre 2026** (entregas del 30/12) = **1 / 0 / 0 / 1**, sin marcar, y avisa de que falta la hoja de 2026. Enero se puede aplicar ya. |
| `V2…` + `C2…` + `C1…` (los tres a la vez) | Si marcas también diciembre, se descargan **dos** archivos: en C2 se rellena la fila 13 («Gener 2027») y en C1 la fila 24 («Desembre 2026»). |
| `V3_Ventas_diciembre_2026_con_3_dias_de_noviembre` + `C1…` | Principal: **Desembre 2026** = **367 / 247 / 158 / 128**. Además aparece **Novembre 2026** (entregas del 30/11) = **1 / 1 / 1 / 0**, **sin marcar** (no es el mes principal) y con aviso: no se aplica si no lo marcas. |
| `V1…` + `C1…` y luego «Descarrega» dos veces | La 2.ª vez dice «El full ja està al dia» (igual que lo que acabas de escribir) y deja descargar una copia. |

*Cómo se calculó:* cada archivo se genera con líneas conocidas (día, origen Cole/Resi, tipo de menú, devoluciones que restan, cancelados que no cuentan, bocadillos que no son menús). La fecha de cada venta es la **Fecha Entrega**. Las devoluciones restan y los cancelados no cuentan. Los precios son inventados (menú completo 5,00 €, medio menú 2,00 / 3,00 €, bocadillo 3,00 €) y los parámetros de la hoja anual también (1,00 / 1,00 / 0,50).


## 2 · Menús menjador

Abre **Menús menjador** y arrastra el archivo de pedidos. La primera vez pregunta qué plato es 1r y cuál 2n (viene sugerido: pulsa **Desa**). Después **Previsualitza i imprimeix**: verás cada hoja en A4 con la letra ya ajustada.

| Archivo | Debe salir |
|---|---|
| `P1_Pedidos_miercoles_normal` | Fecha **25/11/2026 (dimecres)**. **30 comensales** (los cancelados no cuentan). Hojas: **Cuina** + **Menjador 13:00** (12 comensales) + **Menjador 14:00** (18). **No** sale la de bistec. En el comedor, cada comensal con su «1r …» y «2n …» (o «–») por orden alfabético; los sin nombre salen con la parte del correo («Persona000»). |
| `P2_Pedidos_viernes_con_bistec` | Fecha **27/11/2026 (divendres)** → la casilla «Inclou el full de bistec» sale marcada. Hojas: Cuina, Menjador 13:00 (14), 14:00 (20), 15:00 (6) y **Bistec** con solo quien pidió bistec: **2 / 2 / 1** (13:00 / 14:00 / 15:00), separado por hora. |
| `P3_Pedidos_dia_grande_90_por_turno` | **90 comensales** a las 13:00 y 90 a las 14:00. Cada hoja de comedor cabe en **un solo A4** con la letra baja (unos 8–9 pt, 2 columnas). La de cocina también en un A4. |
| `P4_Pedidos_casos_raros` | Casos raros: 4 cancelados fuera; 3 sin nombre (salen con el correo); 3 con «(x2)» (salen «(x2)» y en cocina cuentan doble); un plato **«Paella de marisc»** que pregunta el tipo (sin sugerencia: tú decides); un comensal con **hora ilegible** («cap hora») → aviso «Hora no reconeguda» y hoja aparte «Menjador Hora no reconeguda». |

Para el **ajuste a una página**: en la vista previa, bajo cada hoja pone «Lletra N pt · M columnes · cap en 1 full A4». Si una hoja no cupiera ni con la letra mínima legible, avisa y la reparte en varios A4 (no se pierde ninguna línea). Desmarca la casilla de una hoja para no imprimirla.


## 3 · Números esmorzar

Elige **Novembre**, año **2026**, precio genérico **1,00 €** y arrastra la guía. Pestañas de planta: Planta 1 … Planta 4. Se ignoran `CUINA` e `INSTRUCCIONS`, que no son plantas. Todos los precios del tarifario (`datos/tarifari-base.js`) son inventados.

| Archivo | Debe salir |
|---|---|
| `G1_Guia_de_servir_noviembre_2026` | **41 residentes**, facturación total **925,71 €** (Novembre = 30 días, 4,2857 semanas). Por planta: Planta 1: 11 res. 171,43 €; Planta 2: 12 res. 338,57 €; Planta 3: 9 res. 205,71 €; Planta 4: 9 res. 210,00 €. Extras que no están en el tarifario y se cobran al precio genérico: NATILLAS. |
| `G2_Guia_de_servir_con_FILLA` | Algunos residentes llevan productos marcados **FILLA** (6 en total): se ven con precio 0 y **no se cobran**. Total **925,71 €** (41 residentes), igual que G1, y avisa de que hay productos FILLA. |

*Cómo se calculó:* para cada texto de desayuno de la guía se anotó a mano qué extras se cobran (lo que sobra de una bebida y un sólido incluidos), se buscó su precio en el tarifario (gana el nombre más largo contenido) y se multiplicó por los días del mes; los extras semanales, por las semanas.


---
Generado por `herramientas/generar_excels.py`; los archivos se pueden regenerar cuando haga falta.
