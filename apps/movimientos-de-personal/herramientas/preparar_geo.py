"""Reduce el listado de códigos postales de GeoNames (España) a lo justo para la app.

Uso, desde la raíz del repositorio:
    python3 apps/movimientos-de-personal/herramientas/preparar_geo.py <ruta>/ES.txt [salida.js]

`ES.txt` es el archivo `ES` de https://download.geonames.org/export/zip/ (GeoNames, CC-BY 4.0; ver
`app/lib/geo/LICENCIAS.md`). Se descarga a mano, fuera del repositorio: este script no usa la red.

De cada fila solo se queda el código postal, el municipio y la provincia. El resultado es un `.js` normal
(se carga con <script>, también con doble clic) que deja `window.GeoCodigos`:

    { provincias: { '28': 'Madrid=001-003 010;Getafe=901;=…' } }

- La clave es el código de provincia (01–52) del propio listado de la app; el nombre sale de `App.datos`.
- Cada municipio va con sus códigos, ordenados y sin repetir: `001 002 003` se escribe `001-003`, y si
  empiezan por las dos cifras de la provincia se escriben solo con las tres últimas (`28001` → `001`);
  los pocos que no (un enclave) llevan sus cinco cifras.
- Un municipio sin nombre (`=04621`) es un código que el listado no asigna a ningún municipio.
- El municipio es el que el listado da en `community_name`; si falta y el nombre del lugar es el de un
  municipio de esa provincia (Almeria, Cadiz…), se usa el de este (con sus tildes). El resto de lugares
  (barrios, pedanías, urbanizaciones) no se guardan.
"""

import csv
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

DESTINO = Path(__file__).resolve().parents[1] / 'app' / 'lib' / 'geo' / 'codigos-postales.js'
CABECERA = (
    '/* Códigos postales de España reducidos a código, municipio y provincia. Datos de GeoNames '
    '(https://www.geonames.org, CC-BY 4.0): ver LICENCIAS.md. Generado por herramientas/preparar_geo.py */\n'
)
# Nombre de cada provincia en el listado de GeoNames, por su código de provincia.
PROVINCIAS = {
    '01': 'Álava', '02': 'Albacete', '03': 'Alicante', '04': 'Almería', '05': 'Ávila', '06': 'Badajoz',
    '07': 'Baleares', '08': 'Barcelona', '09': 'Burgos', '10': 'Cáceres', '11': 'Cádiz', '12': 'Castellón',
    '13': 'Ciudad Real', '14': 'Córdoba', '15': 'A Coruña', '16': 'Cuenca', '17': 'Girona', '18': 'Granada',
    '19': 'Guadalajara', '20': 'Guipúzcoa', '21': 'Huelva', '22': 'Huesca', '23': 'Jaén', '24': 'León',
    '25': 'Lleida', '26': 'La Rioja', '27': 'Lugo', '28': 'Madrid', '29': 'Málaga', '30': 'Murcia',
    '31': 'Navarra', '32': 'Ourense', '33': 'Asturias', '34': 'Palencia', '35': 'Las Palmas',
    '36': 'Pontevedra', '37': 'Salamanca', '38': 'Santa Cruz de Tenerife', '39': 'Cantabria', '40': 'Segovia',
    '41': 'Sevilla', '42': 'Soria', '43': 'Tarragona', '44': 'Teruel', '45': 'Toledo', '46': 'Valencia',
    '47': 'Valladolid', '48': 'Vizcaya', '49': 'Zamora', '50': 'Zaragoza', '51': 'Ceuta', '52': 'Melilla',
}  # fmt: skip
CODIGO_DE = {nombre: codigo for codigo, nombre in PROVINCIAS.items()}
SEPARADORES = ';='  # no pueden aparecer en un nombre de municipio
MIN_FILAS_DEL_LUGAR_PRINCIPAL = 2


def clave(texto):
    """El texto sin tildes ni signos y en minúsculas, para comparar nombres."""
    sin_tildes = unicodedata.normalize('NFKD', texto).encode('ascii', 'ignore').decode()
    return ' '.join(re.sub(r'[^a-z0-9]', ' ', sin_tildes.lower()).split())


def leer_filas(ruta):
    with open(ruta, encoding='utf-8', newline='') as archivo:
        return list(csv.DictReader(archivo))


def nombre_del_municipio(comunidad, filas):
    """El nombre del municipio: el del listado y, si el lugar principal se llama de otra forma, también ese.

    Si más de la mitad de las filas del municipio llevan el mismo lugar (sin paréntesis) y no es el nombre
    del listado, se añade tras una barra: así el nombre del listado en inglés o en una sola lengua se
    reconoce también como lo escribe el documento (`Sevilla/Seville`, `Elx/Elche`).
    """
    lugares = Counter(fila['place_name'] for fila in filas if '(' not in fila['place_name'])
    principal, veces = lugares.most_common(1)[0] if lugares else ('', 0)
    partes = [comunidad]
    if veces >= MIN_FILAS_DEL_LUGAR_PRINCIPAL and veces * 2 > len(filas):
        conocidas = {clave(parte) for parte in re.split(r'\s*/\s*', comunidad)}
        if not conocidas & {clave(parte) for parte in re.split(r'\s*/\s*', principal)}:
            partes.insert(0, principal)
    return '/'.join(partes)


def municipios_por_provincia(filas):
    """{ provincia: { clave de un nombre: municipio } } con los municipios que el listado nombra."""
    por_municipio = defaultdict(list)
    for fila in filas:
        if fila['community_name']:
            por_municipio[(fila['county_name'], fila['community_name'])].append(fila)
    conocidos = defaultdict(dict)
    for (provincia, comunidad), lugares in por_municipio.items():
        nombre = nombre_del_municipio(comunidad, lugares)
        for parte in re.split(r'\s*/\s*', nombre):
            conocidos[provincia][clave(parte)] = nombre
    return conocidos


def codigos_por_municipio(filas):
    """{ codigo de provincia: { municipio: {códigos} } }; el municipio '' es «sin municipio conocido»."""
    conocidos = municipios_por_provincia(filas)
    tabla = defaultdict(lambda: defaultdict(set))
    for fila in filas:
        provincia = fila['county_name']
        if fila['community_name']:
            nombre = conocidos[provincia][clave(fila['community_name'].split('/')[0])]
        else:
            nombre = conocidos[provincia].get(clave(fila['place_name']), '')
        if any(separador in nombre for separador in SEPARADORES):
            raise ValueError(f'Nombre con un separador: {nombre}')
        tabla[CODIGO_DE[provincia]][nombre].add(fila['postal_code'])
    return tabla


def escribir_codigos(codigos, provincia):
    """`001 002 003 010` → `001-003 010` (los que no son de la provincia, con sus cinco cifras)."""
    partes = []
    for codigo in sorted(codigos):
        propio = codigo.startswith(provincia)
        valor = int(codigo[2:] if propio else codigo)
        ancho = 3 if propio else 5
        if partes and partes[-1]['propio'] == propio and partes[-1]['fin'] + 1 == valor:
            partes[-1]['fin'] = valor
        else:
            partes.append({'propio': propio, 'inicio': valor, 'fin': valor, 'ancho': ancho})
    return ' '.join(_texto_del_tramo(p) for p in partes)


def _texto_del_tramo(tramo):
    inicio = str(tramo['inicio']).zfill(tramo['ancho'])
    if tramo['fin'] == tramo['inicio']:
        return inicio
    return f"{inicio}-{str(tramo['fin']).zfill(tramo['ancho'])}"


def linea_de_provincia(provincia, municipios):
    elementos = [
        f'{nombre}={escribir_codigos(municipios[nombre], provincia)}' for nombre in sorted(municipios)
    ]
    return f'    "{provincia}": {json.dumps(";".join(elementos), ensure_ascii=False)},\n'


def main(origen, destino=DESTINO):
    tabla = codigos_por_municipio(leer_filas(origen))
    cuerpo = ''.join(linea_de_provincia(provincia, tabla[provincia]) for provincia in sorted(tabla))
    texto = f'{CABECERA}window.GeoCodigos = {{\n  provincias: {{\n{cuerpo}  }},\n}};\n'
    Path(destino).parent.mkdir(parents=True, exist_ok=True)
    Path(destino).write_text(texto, encoding='utf-8')
    total = sum(len(m) for m in tabla.values())
    print(f'{destino}: {len(texto.encode("utf-8")):,} bytes, {len(tabla)} provincias, {total} municipios')


if __name__ == '__main__':
    main(sys.argv[1], *sys.argv[2:3])
