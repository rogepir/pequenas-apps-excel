"""Genera los Excels de demostración y los casos de validación de «Movimientos de personal».

Desde la raíz del repositorio:
    python3 apps/movimientos-de-personal/herramientas/generar_demo.py
    python3 <ruta de recalc.py> apps/movimientos-de-personal/demo/<archivo>.xlsx 60

Todo es inventado y reproducible (semilla fija). La plantilla de la ronda (`ejemplo_ronda_movimientos.xlsx`)
es la que la app reproduce al generar una ronda: una fila por movimiento, columnas de entrada en azul y
columnas calculadas con fórmula.
"""

import random
import sys
from datetime import date
from pathlib import Path
from typing import NamedTuple

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'herramientas'))
from brigada import (
    HRS,
    NUM,
    C,
    fill,
    imprimir,
    kpi,
    leyenda,
    lienzo,
    limpiar_meta,
    pestana,
    registrar_estilos,
)  # noqa: E402
from casos import DIAS_AVISO_CADUCIDAD, EDAD_MINIMA, FECHA_REF, texto_casos  # noqa: E402
from datos_js import texto_datos_js  # noqa: E402
from identificadores import (  # noqa: E402
    BANCO_INVENTADO,
    INICIALES_NIE,
    LETRAS_DNI,
    OFICINA_INVENTADA,
    con_letra_incorrecta,
    dni,
    en_grupos,
    iban_es,
    nie,
    nuss,
    nuss_en_grupos,
)

SEMILLA = 2026
DEMO = Path(__file__).resolve().parents[1] / 'demo'
DATOS_JS = Path(__file__).resolve().parents[1] / 'app' / 'js' / 'datos-demo.js'
FORMATO_FECHA = 'dd/mm/yyyy'

# --- Datos maestros inventados ---------------------------------------------------------------

MOTIVOS = (  # (motivo, ¿pregunta por el certificado de delitos de naturaleza sexual?)
    ('Alta y baja', 'Sí'),
    ('Alta sin fin', 'Sí'),
    ('Finiquito', 'No'),
    ('Cambio de jornada', 'No'),
    ('Cambio de categoría', 'No'),
    ('Prórroga', 'No'),
    ('Transformación de contrato', 'No'),
    ('Cambio de centro', 'Sí'),
)
MOTIVOS_BAJA = (
    'Fin de contrato',
    'Baja voluntaria',
    'Despido disciplinario',
    'Despido objetivo',
    'Mutuo acuerdo',
    'No supera el periodo de prueba',
    'Jubilación',
)
CONCEPTOS = (  # (concepto de finiquito, tipo de línea)
    ('Salario pendiente', 'Devengo'),
    ('Vacaciones no disfrutadas', 'Devengo'),
    ('Parte proporcional de pagas extra', 'Devengo'),
    ('Indemnización', 'Devengo'),
    ('Preaviso no cumplido', 'Descuento'),
    ('Anticipo pendiente de devolver', 'Descuento'),
    ('Otros conceptos', 'Devengo'),
)
CATEGORIAS = (
    'Auxiliar de servicios',
    'Ayudante de cocina',
    'Cocinero/a',
    'Camarero/a',
    'Limpiador/a',
    'Administrativo/a',
    'Monitor/a',
    'Encargado/a',
)
TIPOS_CONTRATO = (
    'Indefinido',
    'Temporal por circunstancias de la producción',
    'Fijo discontinuo',
    'Sustitución (interinidad)',
    'Formación en alternancia',
)
CONVENIOS = (
    'Convenio Demo A (servicios)',
    'Convenio Demo B (hostelería)',
    'Convenio Demo C (educación)',
    'Convenio Demo D (limpieza)',
)
ESTUDIOS = (
    'Sin estudios',
    'Educación primaria',
    'Educación secundaria obligatoria',
    'Bachillerato',
    'Formación profesional',
    'Grado universitario',
    'Postgrado',
)
ESTADOS_CIVILES = ('Soltero/a', 'Casado/a', 'Pareja de hecho', 'Separado/a', 'Divorciado/a', 'Viudo/a')
SEXOS = ('Mujer', 'Hombre')
PROVINCIAS = (  # el código INE es la posición (01–52)
    'Álava,Albacete,Alicante,Almería,Ávila,Badajoz,Illes Balears,Barcelona,Burgos,Cáceres,Cádiz,Castellón,'
    'Ciudad Real,Córdoba,A Coruña,Cuenca,Girona,Granada,Guadalajara,Gipuzkoa,Huelva,Huesca,Jaén,León,Lleida,'
    'La Rioja,Lugo,Madrid,Málaga,Murcia,Navarra,Ourense,Asturias,Palencia,Las Palmas,Pontevedra,Salamanca,'
    'Santa Cruz de Tenerife,Cantabria,Segovia,Sevilla,Soria,Tarragona,Teruel,Toledo,Valencia,Valladolid,'
    'Bizkaia,Zamora,Zaragoza,Ceuta,Melilla'
).split(',')
NUMERO_CENTROS = 8


def nombre_centro(numero):
    return f'Centro Demo {numero}'


CENTROS = tuple((nombre_centro(n), f'Persona {10 + n}', f'D-{100 + n}') for n in range(1, NUMERO_CENTROS + 1))


def una_columna(valores):
    return [(valor,) for valor in valores]


# --- Tablas sencillas (centros y listas) -----------------------------------------------------

COL_INICIAL = 2
FILA_TABLA = 4  # fila de la cabecera en las hojas de tablas
ANCHO_MINIMO = 12
HOLGURA_ANCHO = 4


def escribir_tabla(ws, col, cabeceras, filas, estilo='br_entrada'):
    """Escribe cabecera y filas desde (FILA_TABLA, col); ajusta anchos y devuelve la última fila."""
    for desplazamiento, cabecera in enumerate(cabeceras):
        ws.cell(FILA_TABLA, col + desplazamiento, cabecera).style = 'br_cabecera'
    for fila, valores in enumerate(filas, FILA_TABLA + 1):
        for desplazamiento, valor in enumerate(valores):
            ws.cell(fila, col + desplazamiento, valor).style = estilo
    for desplazamiento, columna in enumerate(zip(cabeceras, *filas, strict=False)):
        ancho = max(len(str(valor)) for valor in columna) + HOLGURA_ANCHO
        ws.column_dimensions[get_column_letter(col + desplazamiento)].width = max(ancho, ANCHO_MINIMO)
    return FILA_TABLA + len(filas)


def hoja_de_tabla(wb, nombre, titulo, cabeceras, filas):
    ws = wb.create_sheet(nombre)
    ultima_col = COL_INICIAL + len(cabeceras) - 1
    lienzo(ws, titulo, 'Datos de demostración', ultima_col)
    ultima_fila = escribir_tabla(ws, COL_INICIAL, cabeceras, filas)
    pestana(ws, 'Maestros')
    ws.freeze_panes = ws.cell(FILA_TABLA + 1, COL_INICIAL)
    imprimir(ws, f'{get_column_letter(ultima_col)}{ultima_fila}', FILA_TABLA, land=False)
    return ws


def nuevo_libro():
    wb = Workbook()
    registrar_estilos(wb)
    wb.remove(wb.active)
    return wb


def guardar(wb, nombre):
    limpiar_meta(wb)
    wb.save(DEMO / nombre)


def escribir_centros():
    wb = nuevo_libro()
    hoja_de_tabla(wb, 'Centros', 'Centros', ('Centro', 'Responsable', 'Código de coste'), CENTROS)
    guardar(wb, 'centros_demo.xlsx')


def escribir_listas():
    hojas = {
        'Motivos': ('Movimientos', ('Motivo', 'Pregunta por certificado de delitos'), MOTIVOS),
        'Motivos de baja': ('Motivos de baja del finiquito', ('Motivo',), una_columna(MOTIVOS_BAJA)),
        'Conceptos': ('Conceptos del finiquito', ('Concepto', 'Tipo de línea'), CONCEPTOS),
        'Categorías': ('Puestos y categorías', ('Puesto / categoría',), una_columna(CATEGORIAS)),
        'Tipos de contrato': ('Tipos de contrato', ('Tipo',), una_columna(TIPOS_CONTRATO)),
        'Convenios': ('Convenios', ('Convenio',), una_columna(CONVENIOS)),
        'Estudios': ('Estudios', ('Nivel',), una_columna(ESTUDIOS)),
        'Estado civil': ('Estado civil', ('Estado',), una_columna(ESTADOS_CIVILES)),
        'Sexo': ('Sexo', ('Sexo',), una_columna(SEXOS)),
        'Provincias': (
            'Provincias',
            ('Código', 'Provincia'),
            [(f'{codigo:02d}', nombre) for codigo, nombre in enumerate(PROVINCIAS, 1)],
        ),
    }
    wb = nuevo_libro()
    for nombre, (titulo, cabeceras, filas) in hojas.items():
        hoja_de_tabla(wb, nombre, titulo, cabeceras, filas)
    guardar(wb, 'listas.xlsx')


# --- Plantilla de la ronda -------------------------------------------------------------------


class Columna(NamedTuple):
    clave: str
    titulo: str
    ancho: int
    grupo: str
    formato: str = 'General'
    formula: str = ''  # plantilla con {clave} = celda de esa columna en la fila; vacía = entrada


MAX_PERSONAS = 10
FILA_FECHA, FILA_SECCION, FILA_CABECERA, FILA_INICIAL = 6, 7, 8, 9
FILA_FINAL = FILA_INICIAL + MAX_PERSONAS - 1
COL_FECHA = 4
CELDA_FECHA = f'{get_column_letter(COL_FECHA)}{FILA_FECHA}'
JORNADA_MAXIMA = 40
FORMATO_EDAD = '0.0'

FORMULAS_FIJAS = {
    'fecha': f'${get_column_letter(COL_FECHA)}${FILA_FECHA}',
    'fila_cabecera': FILA_CABECERA,
    'dias_aviso': DIAS_AVISO_CADUCIDAD,
    'edad_minima': EDAD_MINIMA,
    'letras_dni': LETRAS_DNI,
    'iniciales_nie': INICIALES_NIE,
}

BUSCAR_EN_CENTROS = (
    '=IF({{centro}}="","",IFERROR(INDEX({{{lista}}},MATCH({{centro}},{{lista_centro}},0)),""))'
)
# La letra del DNI/NIE: se cambia X/Y/Z por 0/1/2 y se calcula número mod 23.
LETRA_CORRECTA = (
    'MID("{letras_dni}",MOD(VALUE(IF(ISNUMBER(VALUE(LEFT({dni},1))),LEFT({dni},8),'
    'FIND(LEFT({dni},1),"{iniciales_nie}")-1&MID({dni},2,7))),23)+1,1)=RIGHT({dni},1)'
)

COLUMNAS = (
    Columna('numero', 'Nº', 5, 'Movimiento', '0', '=IF({motivo}="","",ROW()-{fila_cabecera})'),
    Columna('motivo', 'Motivo', 26, 'Movimiento'),
    Columna('apellidos', 'Apellidos', 24, 'Trabajador'),
    Columna('nombre', 'Nombre', 14, 'Trabajador'),
    Columna('dni', 'DNI / NIE', 13, 'Trabajador'),
    Columna('caducidad', 'Caducidad del documento', 14, 'Trabajador', FORMATO_FECHA),
    Columna('nacimiento', 'Fecha de nacimiento', 14, 'Trabajador', FORMATO_FECHA),
    Columna('nuss', 'NUSS', 16, 'Trabajador'),
    Columna('iban', 'IBAN', 30, 'Trabajador'),
    Columna('centro', 'Centro', 16, 'Contrato'),
    Columna('puesto', 'Puesto / categoría', 24, 'Contrato'),
    Columna('tipo', 'Tipo de contrato', 40, 'Contrato'),
    Columna('jornada', 'Jornada (h/semana)', 12, 'Contrato', HRS),
    Columna('inicio', 'Fecha de inicio', 12, 'Contrato', FORMATO_FECHA),
    Columna('fin', 'Fecha de fin', 12, 'Contrato', FORMATO_FECHA),
    Columna('observaciones', 'Observaciones', 58, 'Contrato'),
    Columna(
        'responsable',
        'Responsable',
        14,
        'Calculado',
        formula=BUSCAR_EN_CENTROS.format(lista='lista_responsable'),
    ),
    Columna(
        'coste', 'Código de coste', 11, 'Calculado', formula=BUSCAR_EN_CENTROS.format(lista='lista_coste')
    ),
    Columna(
        'edad',
        'Edad',
        7,
        'Calculado',
        '0',
        '=IF({nacimiento}="","",IFERROR(DATEDIF({nacimiento},IF({inicio}="",{fecha},{inicio}),"Y"),""))',
    ),
    Columna(
        'dias',
        'Días de contrato',
        10,
        'Calculado',
        NUM,
        '=IF(OR({inicio}="",{fin}=""),"",IF({fin}<{inicio},"",{fin}-{inicio}+1))',
    ),
    Columna(
        'dni_ok',
        'Letra DNI / NIE',
        11,
        'Calculado',
        formula='=IF({dni}="","",IF(IFERROR(AND(LEN({dni})=9,' + LETRA_CORRECTA + '),FALSE),"OK","Revisar"))',
    ),
    Columna(
        'estado_doc',
        'Estado del documento',
        20,
        'Calculado',
        formula=(
            '=IF({caducidad}="","",IF({caducidad}=DATE(9999,1,1),"Permanente",'
            'IF({caducidad}<{fecha},"Caducado",IF({caducidad}-{fecha}<={dias_aviso},'
            '"Caduca en "&({caducidad}-{fecha})&" d","Vigente"))))'
        ),
    ),
    Columna(
        'aviso',
        'Aviso',
        30,
        'Calculado',
        formula=(
            '=IF({motivo}="","",IF({dni_ok}<>"OK","DNI/NIE vacío o a revisar",'
            'IF({estado_doc}="Caducado","Documento caducado",'
            'IF(AND({inicio}<>"",{fin}<>"",{fin}<{inicio}),"Fin anterior al inicio",'
            'IF(AND({edad}<>"",{edad}<{edad_minima}),"Menor de {edad_minima} años",'
            'IF(LEFT({estado_doc},6)="Caduca","Documento a punto de caducar","OK"))))))'
        ),
    ),
)
POSICION = {columna.clave: COL_INICIAL + i for i, columna in enumerate(COLUMNAS)}
ULTIMA_COL = COL_INICIAL + len(COLUMNAS) - 1


def letra(clave):
    return get_column_letter(POSICION[clave])


def rango_columna(clave):
    return f'{letra(clave)}{FILA_INICIAL}:{letra(clave)}{FILA_FINAL}'


def escribir_listas_ronda(ws):
    """Hoja de listas de la ronda; devuelve el rango de cada lista para las fórmulas y validaciones."""
    bloques = (
        (('lista_motivo',), ('Motivo',), una_columna(nombre for nombre, _ in MOTIVOS)),
        (
            ('lista_centro', 'lista_responsable', 'lista_coste'),
            ('Centro', 'Responsable', 'Código de coste'),
            CENTROS,
        ),
        (('lista_puesto',), ('Puesto / categoría',), una_columna(CATEGORIAS)),
        (('lista_tipo',), ('Tipo de contrato',), una_columna(TIPOS_CONTRATO)),
    )
    rangos, col = {}, COL_INICIAL
    for claves, cabeceras, filas in bloques:
        ultima_fila = escribir_tabla(ws, col, cabeceras, filas)
        for desplazamiento, clave in enumerate(claves):
            columna = get_column_letter(col + desplazamiento)
            rangos[clave] = f'{ws.title}!${columna}${FILA_TABLA + 1}:${columna}${ultima_fila}'
        col += len(cabeceras) + 1
    lienzo(ws, 'Listas', 'Valores admitidos en la ronda', col - 2)
    pestana(ws, 'Maestros')
    imprimir(ws, f'{get_column_letter(col - 2)}{ultima_fila}', FILA_TABLA, land=False)
    return rangos


def escribir_celda(ws, fila, columna, valor):
    celda = ws.cell(fila, POSICION[columna.clave], valor)
    celda.style = 'br_formula' if columna.formula else 'br_entrada'
    celda.number_format = columna.formato
    if columna.formato != 'General':
        celda.alignment = Alignment(horizontal='center', vertical='center')


def escribir_filas(ws, personas, rangos):
    for fila in range(FILA_INICIAL, FILA_FINAL + 1):
        persona = personas[fila - FILA_INICIAL] if fila - FILA_INICIAL < len(personas) else {}
        celdas = {clave: f'{letra(clave)}{fila}' for clave in POSICION}
        for columna in COLUMNAS:
            valor = (
                columna.formula.format(**celdas, **FORMULAS_FIJAS, **rangos)
                if columna.formula
                else persona.get(columna.clave)
            )
            escribir_celda(ws, fila, columna, valor)
        ws.row_dimensions[fila].height = 20


def escribir_cabeceras(ws):
    ws.row_dimensions[FILA_CABECERA].height = 32
    grupo_anterior = None
    for columna in COLUMNAS:
        posicion = POSICION[columna.clave]
        ws.column_dimensions[get_column_letter(posicion)].width = columna.ancho
        cabecera = ws.cell(FILA_CABECERA, posicion, columna.titulo)
        cabecera.style = 'br_cabecera'
        cabecera.alignment = Alignment(wrap_text=True, vertical='center')
        seccion = ws.cell(FILA_SECCION, posicion)
        seccion.style = 'br_seccion'
        if columna.grupo != grupo_anterior:
            seccion.value = columna.grupo.upper()
        grupo_anterior = columna.grupo


def escribir_resumen(ws):
    kpi(ws, 3, 'Personas en la ronda', f'=COUNTA({rango_columna("motivo")})', NUM)
    avisos = rango_columna('aviso')
    kpi(ws, 4, 'Con avisos', f'=SUMPRODUCT(({avisos}<>"")*({avisos}<>"OK"))', NUM, alerta=True)
    kpi(ws, 5, 'Días totales', f'=SUM({rango_columna("dias")})', NUM)
    kpi(ws, 6, 'Edad media', f'=IFERROR(AVERAGE({rango_columna("edad")}),0)', FORMATO_EDAD)
    ws.cell(FILA_FECHA, 3, 'Fecha de la ronda').style = 'br_seccion'
    fecha = ws[CELDA_FECHA]
    fecha.value = FECHA_REF
    fecha.style = 'br_entrada'
    fecha.number_format = FORMATO_FECHA
    leyenda(ws, FILA_FECHA, 5, 'Referencia para la edad, la caducidad de los documentos y los avisos.')


def validar(ws, clave, **opciones):
    validacion = DataValidation(allow_blank=True, showErrorMessage=True, **opciones)
    ws.add_data_validation(validacion)
    validacion.add(rango_columna(clave))


def validar_lista(ws, clave, rango):
    validar(
        ws,
        clave,
        type='list',
        formula1=f'={rango}',
        errorTitle='Valor no admitido',
        error='Elige un valor de la lista.',
    )


def validar_fecha(ws, clave):
    validar(
        ws,
        clave,
        type='date',
        operator='between',
        formula1='DATE(1900,1,1)',
        formula2='DATE(9999,12,31)',
        errorStyle='warning',
        errorTitle='Fecha dudosa',
        error='Escribe una fecha dd/mm/aaaa.',
    )


def validar_jornada(ws):
    validar(
        ws,
        'jornada',
        type='decimal',
        operator='between',
        formula1='0',
        formula2=str(JORNADA_MAXIMA),
        errorStyle='warning',
        errorTitle='Jornada dudosa',
        error=f'Horas por semana, de 0 a {JORNADA_MAXIMA}.',
    )


def poner_validaciones(ws, rangos):
    for clave in ('motivo', 'centro', 'puesto', 'tipo'):
        validar_lista(ws, clave, rangos[f'lista_{clave}'])
    for clave in ('caducidad', 'nacimiento', 'inicio', 'fin'):
        validar_fecha(ws, clave)
    validar_jornada(ws)


ESTILOS_AVISO = {
    'alerta': dict(font=Font(color=C['AL_TX'], bold=True), fill=fill(C['AL_BG'])),
    'ambar': dict(font=Font(color=C['AMBAR'], bold=True), fill=fill(C['SUP_BG'])),
    'ok': dict(font=Font(color=C['OK'], bold=True)),
}
REGLAS_AVISO = (  # (columna, condición sobre la primera celda {c}, estilo)
    ('aviso', 'AND({c}<>"",{c}<>"OK")', 'alerta'),
    ('aviso', '{c}="OK"', 'ok'),
    ('dni_ok', '{c}="Revisar"', 'alerta'),
    ('estado_doc', '{c}="Caducado"', 'alerta'),
    ('estado_doc', 'LEFT({c},6)="Caduca"', 'ambar'),
)


def poner_colores_de_aviso(ws):
    for clave, condicion, estilo in REGLAS_AVISO:
        primera = f'{letra(clave)}{FILA_INICIAL}'
        regla = FormulaRule(formula=[condicion.format(c=primera)], **ESTILOS_AVISO[estilo])
        ws.conditional_formatting.add(rango_columna(clave), regla)


def escribir_hoja_ronda(ws, personas, rangos):
    lienzo(ws, 'Movimientos de personal', 'Ronda de demostración', ULTIMA_COL)
    escribir_resumen(ws)
    escribir_cabeceras(ws)
    escribir_filas(ws, personas, rangos)
    poner_validaciones(ws, rangos)
    poner_colores_de_aviso(ws)
    leyenda(
        ws,
        FILA_FINAL + 2,
        2,
        f'Celdas azules: datos del formulario (hasta {MAX_PERSONAS} personas). Sin color: fórmulas.',
    )
    leyenda(ws, FILA_FINAL + 3, 2, 'Una celda vacía es un dato que ese movimiento no necesita o que falta.')
    ws.freeze_panes = ws.cell(FILA_INICIAL, POSICION['nombre'])
    pestana(ws, 'Resultados')
    imprimir(ws, f'{get_column_letter(ULTIMA_COL)}{FILA_FINAL + 3}', FILA_CABECERA)


# --- Personas de la ronda de ejemplo ---------------------------------------------------------


def identidad(posicion, numero):
    cuenta = f'{random.randrange(10**10):010d}'
    return {
        'apellidos': f'Apellidos Demo {posicion:02d}',
        'nombre': f'Persona {posicion:02d}',
        'dni': dni(numero),
        'nuss': nuss_en_grupos(nuss(random.randint(1, 52), numero)),
        'iban': en_grupos(iban_es(BANCO_INVENTADO, OFICINA_INVENTADA, cuenta)),
    }


def basicos(persona):
    return {clave: persona[clave] for clave in ('apellidos', 'nombre', 'dni')}


def filas_ronda():
    numeros = random.sample(range(1, 10_000), 5)
    p = [identidad(posicion, numero) for posicion, numero in enumerate(numeros, 1)]
    return [
        {
            **p[0],
            'motivo': 'Alta y baja',
            'caducidad': date(2030, 5, 20),
            'nacimiento': date(1994, 4, 12),
            'centro': nombre_centro(1),
            'puesto': 'Auxiliar de servicios',
            'tipo': 'Temporal por circunstancias de la producción',
            'jornada': 20,
            'inicio': date(2026, 3, 23),
            'fin': date(2026, 6, 22),
            'observaciones': 'CERT. DELITOS SEXUALES: Sí · Refuerzo de primavera',
        },
        {
            **p[1],
            'dni': nie('X', numeros[1]),
            'motivo': 'Alta sin fin',
            'caducidad': date(2026, 4, 2),
            'nacimiento': date(1990, 11, 3),
            'centro': nombre_centro(3),
            'puesto': 'Cocinero/a',
            'tipo': 'Indefinido',
            'jornada': 40,
            'inicio': date(2026, 4, 1),
            'observaciones': 'CERT. DELITOS SEXUALES: No',
        },
        {
            **basicos(p[2]),
            'motivo': 'Finiquito',
            'caducidad': date(9999, 1, 1),
            'centro': nombre_centro(2),
            'fin': date(2026, 3, 31),
            'observaciones': 'Fin de contrato · Vacaciones pendientes: 6 días',
        },
        {
            **basicos(p[3]),
            'dni': con_letra_incorrecta(p[3]['dni']),  # fila con aviso a propósito
            'motivo': 'Cambio de jornada',
            'centro': nombre_centro(4),
            'jornada': 30,
            'inicio': date(2026, 4, 1),
            'observaciones': 'De 40 a 30 horas semanales',
        },
        {
            **basicos(p[4]),
            'motivo': 'Cambio de centro',
            'centro': nombre_centro(5),
            'inicio': date(2026, 4, 15),
            'observaciones': f'CERT. DELITOS SEXUALES: Sí · Traslado desde {nombre_centro(2)}',
        },
    ]


def comprobar_listas(personas):
    """Evita que un valor de la demo no esté en la lista que lo valida."""
    admitidos = {
        'motivo': {nombre for nombre, _ in MOTIVOS},
        'centro': {nombre for nombre, _, _ in CENTROS},
        'puesto': set(CATEGORIAS),
        'tipo': set(TIPOS_CONTRATO),
    }
    for persona in personas:
        for clave, valores in admitidos.items():
            assert persona.get(clave) is None or persona[clave] in valores, persona


def escribir_ronda():
    personas = filas_ronda()
    comprobar_listas(personas)
    wb = nuevo_libro()
    ws, ws_listas = wb.create_sheet('Ronda'), wb.create_sheet('Listas')
    rangos = escribir_listas_ronda(ws_listas)
    escribir_hoja_ronda(ws, personas, rangos)
    guardar(wb, 'ejemplo_ronda_movimientos.xlsx')


def datos_para_la_app():
    """Los mismos datos que `centros_demo.xlsx` y `listas.xlsx`, con los nombres que usa App.datos."""
    return {
        'centros': [
            {'nombre': nombre, 'responsable': responsable, 'coste': coste}
            for nombre, responsable, coste in CENTROS
        ],
        'motivos': [{'nombre': nombre, 'pideCertificado': pregunta == 'Sí'} for nombre, pregunta in MOTIVOS],
        'motivosBaja': list(MOTIVOS_BAJA),
        'conceptos': [{'nombre': nombre, 'tipo': tipo} for nombre, tipo in CONCEPTOS],
        'categorias': list(CATEGORIAS),
        'tiposContrato': list(TIPOS_CONTRATO),
        'convenios': list(CONVENIOS),
        'estudios': list(ESTUDIOS),
        'estadosCiviles': list(ESTADOS_CIVILES),
        'sexos': list(SEXOS),
        'provincias': [
            {'codigo': f'{codigo:02d}', 'nombre': nombre} for codigo, nombre in enumerate(PROVINCIAS, 1)
        ],
    }


def escribir_datos_js():
    DATOS_JS.parent.mkdir(parents=True, exist_ok=True)
    DATOS_JS.write_text(texto_datos_js(datos_para_la_app()), encoding='utf-8')


def main():
    random.seed(SEMILLA)
    DEMO.mkdir(exist_ok=True)
    escribir_centros()
    escribir_listas()
    escribir_ronda()
    escribir_datos_js()
    (DEMO / 'CASOS_VALIDACION.md').write_text(texto_casos(), encoding='utf-8')


if __name__ == '__main__':
    main()
