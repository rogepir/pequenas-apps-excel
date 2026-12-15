# Datos de `lib/geo/`

Tablas pequeñas que la lectura de documentos usa para comprobar el domicilio, sin red.

| Archivo               | Qué es                                                                             | Origen                                         | Licencia        |
| --------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------- | --------------- |
| `codigos-postales.js` | Cada código postal de España con su municipio y su provincia (`window.GeoCodigos`) | GeoNames, listado `ES` de los códigos postales | CC-BY 4.0       |
| `callejero-demo.js`   | Calles **inventadas** de los documentos de muestra (`window.CallejeroDatos`)       | Propio                                         | Del repositorio |

## Atribución

Los códigos postales proceden de **GeoNames** (<https://www.geonames.org>), «Postal Codes» de España
(<https://download.geonames.org/export/zip/>), con licencia **Creative Commons Attribution 4.0**
(<https://creativecommons.org/licenses/by/4.0/>). GeoNames ofrece estos datos «tal cual», sin garantía.

**Cambios hechos:** `herramientas/preparar_geo.py` se queda, de cada fila, solo con el código postal, el municipio
(`community_name`) y la provincia; quita los lugares que no son municipios (barrios, pedanías, urbanizaciones),
repite una sola vez cada pareja código-municipio y escribe los códigos de un municipio ordenados y abreviados
(`28001 28002 28003` → `001-003`). Si el nombre del municipio en el listado difiere del que más se repite como
lugar de sus códigos (por ejemplo, está en inglés), se guardan los dos separados por `/`. Los nombres de lugar,
coordenadas y demás columnas no se incluyen.

## Cómo se regenera

Se descarga `ES.zip` de GeoNames (fuera del repositorio) y, desde la raíz del repositorio:

```
python3 apps/movimientos-de-personal/herramientas/preparar_geo.py <carpeta>/ES.txt
```

## Formato

`codigos-postales.js` deja `window.GeoCodigos = { provincias: { '28': 'Municipio=001-003 010;Otro=100;…' } }`: la
clave es el código de provincia (01–52); cada municipio va con `=` y sus códigos postales separados por espacios,
los consecutivos como rango, y con solo las tres últimas cifras si empiezan por el código de la provincia (los
que no, con cinco). Un municipio sin nombre (`=04621`) es un código que el listado no asigna a ninguno.

`callejero-demo.js` y el formato para cargar otro callejero están explicados en la cabecera del propio archivo.
