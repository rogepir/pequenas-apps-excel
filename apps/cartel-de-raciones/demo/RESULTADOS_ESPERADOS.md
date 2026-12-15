# Resultados esperados · cartel de raciones

Calculados por `herramientas/generar_demo.py` con las reglas de `docs/REGLAS_NEGOCIO.md`,
no por la app. Se elige la semana y el día en los desplegables del paso 1 (o se deja que la app
los proponga por la fecha). Los platos salen sin espacios sobrantes y con la mayúscula con que
están escritos; el cartel admite como máximo 3 por columna.

## rotacio_5_setmanes.xlsx (5 semanas)

| Setmana | Dia | Primers | Segons | Avisos de lectura |
|---|---|---|---|---|
| 1 | Dilluns | Arròs a la cubana · Espinacs saltats | Lluç arrebossat · Empanadilles de tonyina | — |
| 2 | Dimarts | Amanida variada | Pollastre al forn amb patates · Lluç en salsa verda | — |
| 3 | Dimecres | Cigrons amb espinacs | Mandonguilles en salsa · Filet de vedella arrebossat | — |
| 4 | Dijous | Macarrons gratinats · Albergínies al forn | Filet de vedella arrebossat · Filet de pollastre a la planxa | — |
| 5 | Divendres | Amanida variada · Cigrons amb espinacs | Bacallà amb tomàquet | — |

## rotacio_casos_rars.xlsx (4 semanas)

Hojas: «Full de proves» (solo 2 días), «Rotació» (la buena: la app lee la hoja con más días y
avisa) y «Notes» (sin bloques). Las etiquetas vienen con minúsculas y espacios y la semana 4
empieza una fila más abajo. Se ignoran las filas de total y las celdas NADA, -, X, NO, vacías o
solo con espacios. Un error de Excel, una fórmula sin valor guardado y un servicio desconocido
se descartan con aviso.

| Setmana | Dia | Primers | Segons | Avisos de lectura |
|---|---|---|---|---|
| 1 | Dimecres | Sopa de pasta · Llenties estofades · Amanida variada | Truita de patata | 4 primers: al cartell només hi caben 3 |
| 2 | Dilluns | Albergínies al forn | Filet de pollastre a la planxa · Lluç arrebossat · Hamburguesa de vedella a la planxa | — |
| 2 | Dimarts | Puré de verdures · Escudella | Lluç a la planxa · Filet de gall dindi a la planxa · Empanadilles de tonyina | — |
| 2 | Divendres | — | — | fila de total o resum («Total setmana»); cap plat: no es pot fer el cartell |
| 3 | Dilluns | Amanida tèbia de pasta integral amb tonyina, blat de moro, pebrot rostit, ou dur i olives | Pollastre al forn amb patates | error d'Excel (#N/A); servei desconegut «POSTRES» («Fruita de temporada») |
| 3 | Dimarts | Menestra de verdures · Arròs tres delícies · Crema de porros | Lluç a la planxa · Estofat de vedella · Mandonguilles en salsa | fórmula sense valor desat |
| 4 | Dimarts | Escudella | Pollastre al forn amb patates · Empanadilles de tonyina · Gall dindi en salsa | — |
| 4 | Dijous | Arròs tres delícies | Lluç arrebossat · Estofat de vedella | — |
