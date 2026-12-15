"""Escribe `app/js/datos-demo.js` con la misma sintaxis que dejaría prettier (comilla simple, 110 columnas).

Así el archivo generado pasa `prettier --check` sin tener que formatearlo a mano después.
"""

ANCHO_MAXIMO = 110
SANGRIA = '  '
ENCABEZADO = """/**
 * Datos de demostración: centros inventados y listas de valores. Es el mismo contenido que
 * demo/centros_demo.xlsx y demo/listas.xlsx.
 * GENERADO por herramientas/generar_demo.py: no se edita a mano.
 */
"""


def literal(valor):
    """Texto JavaScript de un valor simple (texto o booleano)."""
    if isinstance(valor, bool):
        return 'true' if valor else 'false'
    return "'" + valor.replace('\\', '\\\\').replace("'", "\\'") + "'"


def objeto_en_linea(objeto):
    return '{ ' + ', '.join(f'{clave}: {literal(valor)}' for clave, valor in objeto.items()) + ' }'


def lista_de_objetos(lineas, nivel):
    """Un objeto por línea (prettier rompe siempre las listas de objetos con varias claves)."""
    margen = SANGRIA * (nivel + 1)
    cuerpo = ''.join(f'{margen}{objeto_en_linea(objeto)},\n' for objeto in lineas)
    return f'[\n{cuerpo}{SANGRIA * nivel}]'


def lista_de_textos(valores, nivel, prefijo):
    """En una línea si cabe; si no, un valor por línea."""
    en_linea = '[' + ', '.join(literal(valor) for valor in valores) + ']'
    if len(SANGRIA * nivel + prefijo + en_linea) + 1 <= ANCHO_MAXIMO:  # +1 por la coma final
        return en_linea
    margen = SANGRIA * (nivel + 1)
    cuerpo = ''.join(f'{margen}{literal(valor)},\n' for valor in valores)
    return f'[\n{cuerpo}{SANGRIA * nivel}]'


def valor_de_lista(valores, nivel, prefijo):
    if valores and isinstance(valores[0], dict):
        return lista_de_objetos(valores, nivel)
    return lista_de_textos(valores, nivel, prefijo)


def texto_datos_js(datos):
    """JavaScript completo con `App.datos`; `datos` es un diccionario de listas de textos o de objetos."""
    nivel = 2
    margen = SANGRIA * nivel
    lineas = []
    for clave, valores in datos.items():
        prefijo = f'{clave}: '
        lineas.append(f'{margen}{prefijo}{valor_de_lista(valores, nivel, prefijo)},\n')
    return (
        ENCABEZADO
        + '(function (raiz) {\n'
        + f"{SANGRIA}'use strict';\n\n"
        + f'{SANGRIA}raiz.App = raiz.App || {{}};\n'
        + f'{SANGRIA}raiz.App.datos = Object.freeze({{\n'
        + ''.join(lineas)
        + f'{SANGRIA}}});\n'
        + "})(typeof window !== 'undefined' ? window : globalThis);\n"
    )
