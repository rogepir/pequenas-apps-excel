"""Genera los Excels de demostración de la rotación de menús y los resultados esperados.

Ejecutar desde la raíz del repositorio:
    python3 apps/cartel-de-raciones/herramientas/generar_demo.py

Crea en `apps/cartel-de-raciones/demo/`:
- rotacio_5_setmanes.xlsx: rotación normal (5 semanas), con algún espacio suelto.
- rotacio_casos_rars.xlsx: sucia a propósito (etiquetas con minúsculas, celdas NADA, errores de Excel...).
- RESULTADOS_ESPERADOS.md: qué platos deben salir para cada semana y día, calculados aquí con las reglas
  de `docs/REGLAS_NEGOCIO.md` y no por la app.

El formato es el que lee la app (`modulos/rotacio-reglas.js`): bloques «SETMANA n» puestos lado a lado, con
el día, el servicio (PRIMERO, SEGUNDO, PLANXA, VERDURA) y el plato en tres columnas seguidas. Todo inventado.
"""

import random
import sys
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'herramientas'))
from brigada import limpiar_meta  # noqa: E402

SEMILLA = 20261207
FECHA_ARCHIVO = datetime(2026, 11, 30, 9, 0)
DEMO = Path(__file__).resolve().parents[1] / 'demo'

DIAS = ('DILLUNS', 'DIMARTS', 'DIMECRES', 'DIJOUS', 'DIVENDRES')
COLUMNA_SERVICIO = {
    'PRIMERO': 1,
    'PRIMER': 1,
    'VERDURA': 1,
    'SEGUNDO': 2,
    'SEGON': 2,
    'PLANXA': 2,
    'PLANCHA': 2,
}
NOMBRE_COLUMNA = {1: 'primers', 2: 'segons'}
SIN_PLATO = {'', 'NADA', 'NADAS', '-', '--', 'X', 'NO', 'NONE'}
ERRORES_EXCEL = {'#N/A', '#REF!', '#VALUE!', '#DIV/0!', '#NAME?'}
MAX_PLATOS_CARTEL = 3

PRIMEROS = [
    ('PRIMERO', plato)
    for plato in (
        'Sopa de fideus',
        'Llenties estofades',
        'Macarrons amb tomàquet',
        'Arròs a la cubana',
        'Cigrons amb espinacs',
        'Crema de carbassa',
        'Espaguetis amb salsa de tomàquet',
        'Arròs tres delícies',
        'Mongetes blanques amb verdures',
        'Puré de verdures',
        'Paella de verdures',
        'Escudella',
        'Crema de porros',
        'Macarrons gratinats',
        'Sopa de galets',
        'Arròs amb tomàquet',
    )
] + [
    ('VERDURA', plato)
    for plato in (
        'Mongetes tendres amb patata',
        'Menestra de verdures',
        'Amanida variada',
        'Bròquil al vapor',
        'Bledes amb patata',
        'Col-i-flor amb beixamel',
        'Espinacs saltats',
        'Albergínies al forn',
    )
]
SEGUNDOS = [
    ('SEGUNDO', plato)
    for plato in (
        'Lluç en salsa verda',
        'Truita de patata',
        'Mandonguilles en salsa',
        'Pollastre al forn amb patates',
        'Lluç arrebossat',
        'Estofat de vedella',
        'Croquetes casolanes',
        'Gall dindi en salsa',
        'Samfaina amb ou',
        'Llom de porc amb pebrots',
        'Empanadilles de tonyina',
        'Cuixa de pollastre al forn',
        'Filet de vedella arrebossat',
        'Bacallà amb tomàquet',
    )
] + [
    ('PLANXA', plato)
    for plato in (
        'Filet de pollastre a la planxa',
        'Llom a la planxa',
        'Hamburguesa de vedella a la planxa',
        'Lluç a la planxa',
        'Filet de gall dindi a la planxa',
        'Salmó a la planxa',
    )
]
CANTIDADES_POR_DIA = (1, 2, 2, 3)
PROBABILIDAD_ESPACIO = 0.1
PLATO_LARGO = 'Amanida tèbia de pasta integral amb tonyina, blat de moro, pebrot rostit, ou dur i olives'

# Una semana es {día: [(servicio, plato), ...]} tal como se escribe en la hoja, con la basura incluida.
Semana = dict[str, list[tuple[str | None, object]]]


# ---------- Datos ----------


def semana_aleatoria(rng: random.Random) -> Semana:
    return {dia: platos_del_dia(rng) for dia in DIAS}


def platos_del_dia(rng: random.Random) -> list[tuple[str, str]]:
    primeros = rng.sample(PRIMEROS, rng.choice(CANTIDADES_POR_DIA))
    segundos = rng.sample(SEGUNDOS, rng.choice(CANTIDADES_POR_DIA))
    return primeros + segundos


def con_espacios_sueltos(semana: Semana, rng: random.Random) -> None:
    for platos in semana.values():
        platos[:] = [(s, f'{p} ' if rng.random() < PROBABILIDAD_ESPACIO else p) for s, p in platos]


def editar_semana_1(semana: Semana) -> None:
    """Cuatro primeros el miércoles: el cartel solo admite tres."""
    semana['DIMECRES'] = [
        ('PRIMERO', 'Sopa de pasta'),
        ('PRIMERO', 'Llenties estofades'),
        ('VERDURA', 'Amanida variada'),
        ('PRIMERO', 'Arròs amb tomàquet'),
        ('SEGUNDO', 'Truita de patata'),
    ]


def editar_semana_2(semana: Semana) -> None:
    """Celdas vacías (NADA, -, X, NO), un viernes entero sin platos, espacios dobles y fila de total."""
    semana['DILLUNS'] = [(s, f'  {p.replace(" de ", "  de ")} ') for s, p in semana['DILLUNS']]
    semana['DILLUNS'].append(('PRIMERO', 'NO'))
    semana['DIMARTS'].append(('SEGUNDO', 'NADA'))
    semana['DIMECRES'].append(('PLANXA', 'X'))
    semana['DIJOUS'].insert(0, ('PRIMERO', '-'))
    semana['DIVENDRES'] = [('PRIMERO', 'NADA'), ('SEGUNDO', 'NADA'), (None, 'Total setmana')]


def editar_semana_3(semana: Semana) -> None:
    """Error #N/A, servicio desconocido, nombre larguísimo y una fórmula que nunca se calculó."""
    semana['DILLUNS'] = [
        ('PRIMERO', PLATO_LARGO),
        ('PRIMERO', '#N/A'),
        ('SEGUNDO', 'Pollastre al forn amb patates'),
        ('POSTRES', 'Fruita de temporada'),
    ]
    semana['DIMARTS'].append(('VERDURA', '=1+1'))


def editar_semana_4(semana: Semana) -> None:
    """Celdas con el plato sin rellenar o con solo espacios."""
    semana['DIMARTS'].append(('PRIMERO', '   '))
    semana['DIJOUS'].append(('SEGUNDO', None))


def semanas_normales(rng: random.Random) -> list[Semana]:
    semanas = [semana_aleatoria(rng) for _ in range(5)]
    for semana in semanas:
        con_espacios_sueltos(semana, rng)
    return semanas


def semanas_raras(rng: random.Random) -> list[Semana]:
    ediciones = (editar_semana_1, editar_semana_2, editar_semana_3, editar_semana_4)
    semanas = [semana_aleatoria(rng) for _ in ediciones]
    for semana, editar in zip(semanas, ediciones, strict=True):
        editar(semana)
    return semanas


def semana_de_pruebas() -> Semana:
    return {'DILLUNS': [('PRIMERO', 'Prova 1'), ('SEGUNDO', 'Prova 2')], 'DIMARTS': [('PRIMERO', 'Prova 3')]}


# ---------- Excel ----------


@dataclass(frozen=True)
class Bloque:
    """Un bloque «SETMANA n»: su etiqueta, su fila y cómo está escrita la basura de etiquetas."""

    numero: int
    semana: Semana
    etiqueta: str = 'SETMANA {}'
    fila: int = 3
    tratar: Callable[[str], str] = str
    repetir_dia: bool = False


@dataclass(frozen=True)
class Maquetacion:
    primera_columna: int = 2
    columnas_por_bloque: int = 4  # día, servicio, plato y una columna de separación
    con_cabecera: bool = True
    fuente: str = 'Calibri'


PASTELES = ('E3EFEE', 'FFF2CC', 'E2EFDA', 'FCE4D6', 'EDEDED')
ANCHOS = (13, 11, 46, 3)
BORDE = Border(*(Side(style='thin', color='BFBFBF'),) * 4)
GRIS = 'F2F2F2'


def relleno(color: str) -> PatternFill:
    return PatternFill('solid', start_color=color, end_color=color)


def normalizar(texto: str) -> str:
    sin_acentos = unicodedata.normalize('NFD', texto)
    return ''.join(c for c in sin_acentos if unicodedata.category(c) != 'Mn').upper()


def limpiar_texto(valor: object) -> str:
    return ' '.join(str(valor).split()) if valor is not None else ''


def es_vacio(valor: object) -> bool:
    return normalizar(limpiar_texto(valor)) in SIN_PLATO


def escribir_celda(ws, fila, columna, valor, fuente, **estilo):
    celda = ws.cell(fila, columna, valor)
    celda.font = Font(name=fuente, size=estilo.pop('size', 11), **estilo)
    celda.border = BORDE
    return celda


def escribir_bloque(ws, columna: int, bloque: Bloque, formato: Maquetacion) -> None:
    pastel = PASTELES[(bloque.numero - 1) % len(PASTELES)]
    etiqueta = escribir_celda(
        ws, bloque.fila, columna, bloque.etiqueta.format(bloque.numero), formato.fuente, bold=True
    )
    etiqueta.fill = relleno(pastel)
    fila = bloque.fila + 1
    if formato.con_cabecera:
        for desplazamiento, titulo in enumerate(('Dia', 'Servei', 'Plat')):
            celda = escribir_celda(ws, fila, columna + desplazamiento, titulo, formato.fuente, bold=True)
            celda.fill = relleno(GRIS)
        fila += 1
    for dia, platos in bloque.semana.items():
        for indice, (servicio, plato) in enumerate(platos):
            escribir = bloque.repetir_dia or indice == 0
            valores = (dia if escribir else None, servicio, plato)
            escribir_fila_de_plato(ws, fila, columna, valores, bloque.tratar, formato.fuente)
            fila += 1


def escribir_fila_de_plato(ws, fila, columna, valores, tratar, fuente):
    dia, servicio, plato = valores
    escribir_celda(ws, fila, columna, tratar(dia) if dia else None, fuente, bold=True)
    escribir_celda(ws, fila, columna + 1, tratar(servicio) if servicio else None, fuente)
    celda = escribir_celda(ws, fila, columna + 2, plato, fuente)
    celda.alignment = Alignment(horizontal='left')
    if es_vacio(plato):
        celda.font = Font(name=fuente, size=11, italic=True, color='808080')


def escribir_hoja(ws, titulo: str, bloques: list[Bloque], formato: Maquetacion) -> None:
    ws['B1'] = titulo
    ws['B1'].font = Font(name=formato.fuente, size=14, bold=True)
    for indice, bloque in enumerate(bloques):
        columna = formato.primera_columna + indice * formato.columnas_por_bloque
        escribir_bloque(ws, columna, bloque, formato)
        for desplazamiento, ancho in enumerate(ANCHOS):
            ws.column_dimensions[ws.cell(1, columna + desplazamiento).column_letter].width = ancho


def libro_normal(semanas: list[Semana]) -> Workbook:
    wb = Workbook()
    ws = wb.active
    ws.title = 'Rotació'
    bloques = [Bloque(numero, semana) for numero, semana in enumerate(semanas, 1)]
    escribir_hoja(ws, 'Rotació de menús · Escola Demo · curs 2026-27', bloques, Maquetacion())
    return wb


def libro_casos_raros(semanas: list[Semana]) -> Workbook:
    wb = Workbook()
    pruebas = wb.active
    pruebas.title = 'Full de proves'
    bloque = Bloque(1, semana_de_pruebas())
    escribir_hoja(pruebas, 'prova (no esborrar)', [bloque], Maquetacion(fuente='Arial'))

    rotacion = wb.create_sheet('Rotació')
    etiquetas = ('SETMANA {}', ' setmana {} ', 'Setmana {}', 'SETMANA {}')
    formatos_etiqueta = (str, lambda t: f' {t.lower()} ', str.lower, str.title)
    filas = (3, 3, 3, 4)
    bloques = [
        Bloque(numero, semana, etiqueta, fila, tratar, repetir_dia=True)
        for numero, (semana, etiqueta, fila, tratar) in enumerate(
            zip(semanas, etiquetas, filas, formatos_etiqueta, strict=True), 1
        )
    ]
    escribir_hoja(
        rotacion,
        'Rotació de menús · Escola Demo (revisar amb cuina)',
        bloques,
        Maquetacion(con_cabecera=False),
    )

    notas = wb.create_sheet('Notes')
    notas['B2'] = 'Pendent: confirmar amb cuina els divendres de la setmana 2.'
    return wb


def guardar(wb: Workbook, nombre: str) -> None:
    limpiar_meta(wb)
    wb.properties.created = wb.properties.modified = FECHA_ARCHIVO
    wb.save(DEMO / nombre)


# ---------- Lo que debe salir (R-02, R-03, R-09) ----------


@dataclass
class DiaLeido:
    columnas: dict[int, list[str]] = field(default_factory=lambda: {1: [], 2: []})
    avisos: list[str] = field(default_factory=list)

    @property
    def sin_platos(self) -> bool:
        return not any(self.columnas.values())


def leer_dia(platos: list[tuple[str | None, object]]) -> DiaLeido:
    dia = DiaLeido()
    for servicio, plato in platos:
        texto = limpiar_texto(plato)
        if es_vacio(texto):
            continue
        columna = COLUMNA_SERVICIO.get(normalizar(limpiar_texto(servicio)))
        if texto in ERRORES_EXCEL:
            dia.avisos.append(f'error d\'Excel ({texto})')
        elif texto == '=1+1':
            dia.avisos.append('fórmula sense valor desat')
        elif normalizar(texto).startswith('TOTAL'):
            dia.avisos.append(f'fila de total o resum («{texto}»)')
        elif columna is None:
            dia.avisos.append(f'servei desconegut «{limpiar_texto(servicio)}» («{texto}»)')
        else:
            dia.columnas[columna].append(texto)
    for columna, lista in dia.columnas.items():
        if len(lista) > MAX_PLATOS_CARTEL:
            nombre = NOMBRE_COLUMNA[columna]
            dia.avisos.append(f'{len(lista)} {nombre}: al cartell només hi caben {MAX_PLATOS_CARTEL}')
    return dia


def linea_resultado(numero: int, dia: str, semanas: list[Semana]) -> str:
    leido = leer_dia(semanas[numero - 1][dia])
    primers = ' · '.join(leido.columnas[1][:MAX_PLATOS_CARTEL]) or '—'
    segons = ' · '.join(leido.columnas[2][:MAX_PLATOS_CARTEL]) or '—'
    avisos = list(leido.avisos)
    if leido.sin_platos:
        avisos.append('cap plat: no es pot fer el cartell')
    return f'| {numero} | {dia.capitalize()} | {primers} | {segons} | {"; ".join(avisos) or "—"} |'


def tabla(casos: tuple[tuple[int, str], ...], semanas: list[Semana]) -> list[str]:
    cabecera = ['Setmana', 'Dia', 'Primers', 'Segons', 'Avisos de lectura']
    lineas = ['| ' + ' | '.join(cabecera) + ' |', '|' + '---|' * len(cabecera)]
    return lineas + [linea_resultado(n, dia, semanas) for n, dia in casos]


CASOS_NORMALES = ((1, 'DILLUNS'), (2, 'DIMARTS'), (3, 'DIMECRES'), (4, 'DIJOUS'), (5, 'DIVENDRES'))
CASOS_RAROS = (
    (1, 'DIMECRES'),
    (2, 'DILLUNS'),
    (2, 'DIMARTS'),
    (2, 'DIVENDRES'),
    (3, 'DILLUNS'),
    (3, 'DIMARTS'),
    (4, 'DIMARTS'),
    (4, 'DIJOUS'),
)


def texto_resultados(normales: list[Semana], raras: list[Semana]) -> str:
    partes = [
        '# Resultados esperados · cartel de raciones',
        '',
        'Calculados por `herramientas/generar_demo.py` con las reglas de `docs/REGLAS_NEGOCIO.md`,',
        'no por la app. Se elige la semana y el día en los desplegables del paso 1 (o se deja que la app',
        'los proponga por la fecha). Los platos salen sin espacios sobrantes y con la mayúscula con que',
        'están escritos; el cartel admite como máximo 3 por columna.',
        '',
        f'## rotacio_5_setmanes.xlsx ({len(normales)} semanas)',
        '',
        *tabla(CASOS_NORMALES, normales),
        '',
        f'## rotacio_casos_rars.xlsx ({len(raras)} semanas)',
        '',
        'Hojas: «Full de proves» (solo 2 días), «Rotació» (la buena: la app lee la hoja con más días y',
        'avisa) y «Notes» (sin bloques). Las etiquetas vienen con minúsculas y espacios y la semana 4',
        'empieza una fila más abajo. Se ignoran las filas de total y las celdas NADA, -, X, NO, vacías o',
        'solo con espacios. Un error de Excel, una fórmula sin valor guardado y un servicio desconocido',
        'se descartan con aviso.',
        '',
        *tabla(CASOS_RAROS, raras),
        '',
    ]
    return '\n'.join(partes)


def main() -> None:
    DEMO.mkdir(exist_ok=True)
    rng = random.Random(SEMILLA)
    normales = semanas_normales(rng)
    raras = semanas_raras(rng)
    guardar(libro_normal(normales), 'rotacio_5_setmanes.xlsx')
    guardar(libro_casos_raros(raras), 'rotacio_casos_rars.xlsx')
    (DEMO / 'RESULTADOS_ESPERADOS.md').write_text(texto_resultados(normales, raras), encoding='utf-8')


if __name__ == '__main__':
    main()
