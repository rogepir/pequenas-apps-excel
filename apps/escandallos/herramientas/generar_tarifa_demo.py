#!/usr/bin/env python3
"""Genera demo/tarifa_compras_demo.xlsx: una tarifa de compras inventada, con el formato (y la suciedad)
que lee la app: hoja «BBDD» con las 10 columnas de la exportación del programa de pedidos.

Desde la raíz del repositorio:  python3 apps/escandallos/herramientas/generar_tarifa_demo.py

Parte de `tarifa_demo_base.csv` (proveedores, artículos y precios inventados; ningún precio es real) y añade,
siempre en las mismas posiciones, lo que la app tiene que saber manejar: dos tarifas del mismo producto,
precios a 0, precios escritos como texto, filas con proveedor «(blank)», filas vacías, nombres con espacios
sobrantes y una fila de TOTAL pegada al final. Después de generarlo, `generar-demo.js` crea `datos/tarifa.js`.
"""

import csv
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'herramientas'))
from brigada import limpiar_meta  # noqa: E402

CARPETA = Path(__file__).resolve().parent
DEMO = CARPETA.parent / 'demo'
ARCHIVO = 'tarifa_compras_demo.xlsx'
HOJA = 'BBDD'
CABECERA = [
    'COD_PROVEEDOR',
    'PROVEEDOR',
    'COD_ARTICULO',
    'ARTICULO',
    'COD_ART_PROV',
    'ARTICULO_PROV',
    'FECHA_DESDE',
    'FECHA_HASTA',
    'PRECIO',
    'UM',
]
ANCHOS = [14, 36, 14, 40, 14, 40, 13, 13, 10, 12]
FORMATO_FECHA = 'dd/mm/yyyy'
FECHA_ARCHIVO = datetime(2026, 12, 14, 9, 0)

# Posiciones (índice de fila de datos, empezando en 0) donde se ensucia la tarifa.
CADA_N_CON_ESPACIOS = 31  # una de cada 31 filas lleva espacios sobrantes en el nombre
FILA_PRECIO_TEXTO = {45: 'a consultar', 100: '4,00'}
FILA_ANTES_DE_BLANK = 20
FILA_ANTES_DE_VACIA = 60
FILA_BLANK = ('PRV-Z', '(blank)', 'ART-9901', 'ARTICULO SIN PROVEEDOR', 'KILOGRAMO', 5)


def leer_base() -> list[dict]:
    with open(CARPETA / 'tarifa_demo_base.csv', newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def fila_de(r: dict, posicion: int) -> list:
    nombre = f'{r["articulo"]} {r["formato"]}'.strip()
    if posicion % CADA_N_CON_ESPACIOS == 0:
        nombre += '  '
    precio = FILA_PRECIO_TEXTO.get(posicion, float(r['precio']))
    hasta = date.fromisoformat(r['hasta']) if r['hasta'] else None
    cod_prov_art = f'{r["cod_proveedor"][-1]}-{r["cod_articulo"][-4:]}'
    return [
        r['cod_proveedor'],
        r['proveedor'],
        r['cod_articulo'],
        nombre,
        cod_prov_art,
        nombre,
        date.fromisoformat(r['desde']),
        hasta,
        precio,
        r['um'],
    ]


def filas_de_datos() -> list[list]:
    filas = []
    for posicion, r in enumerate(leer_base()):
        if posicion == FILA_ANTES_DE_BLANK:
            cod, prov, art, nombre, um, precio = FILA_BLANK
            filas.append([cod, prov, art, nombre, 'Z-9901', nombre, date(2026, 11, 2), None, precio, um])
        if posicion == FILA_ANTES_DE_VACIA:
            filas.append([None] * len(CABECERA))
        filas.append(fila_de(r, posicion))
    filas.append([None] * len(CABECERA))
    filas.append(['TOTAL', None, 'TOTAL', None, None, None, None, None, len(leer_base()), None])
    return filas


def libro() -> Workbook:
    wb = Workbook()
    ws = wb.active
    ws.title = HOJA
    ws.append(CABECERA)
    for celda in ws[1]:
        celda.font = Font(bold=True)
    for fila in filas_de_datos():
        ws.append(fila)
    for fila in ws.iter_rows(min_row=2):
        for celda in (fila[6], fila[7]):
            celda.number_format = FORMATO_FECHA
    for i, ancho in enumerate(ANCHOS):
        ws.column_dimensions[chr(ord('A') + i)].width = ancho
    ws.freeze_panes = 'A2'
    limpiar_meta(wb)
    wb.properties.created = wb.properties.modified = FECHA_ARCHIVO
    return wb


def main() -> None:
    DEMO.mkdir(exist_ok=True)
    libro().save(DEMO / ARCHIVO)
    print(f'{len(filas_de_datos())} filas en {HOJA} de {ARCHIVO}')


if __name__ == '__main__':
    main()
