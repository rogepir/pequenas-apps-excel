"""Casos de validación para probar las reglas M-02 a M-07: válidos, inválidos y de frontera.

Cada función devuelve una lista de `Caso`. Los inválidos se fabrican estropeando un válido y se
comprueba aquí mismo que de verdad no cuadran.
"""

from datetime import date, timedelta
from typing import NamedTuple

from identificadores import (
    BANCO_INVENTADO,
    OFICINA_INVENTADA,
    con_letra_incorrecta,
    dni,
    dni_cuadra,
    en_grupos,
    iban_cuadra,
    iban_es,
    nie,
    nuss,
    nuss_con_control_equivocado,
    nuss_cuadra,
    nuss_en_grupos,
)

FECHA_REF = date(2026, 3, 16)
DIAS_AVISO_CADUCIDAD = 30
EDAD_MINIMA = 16
VALIDO, REVISAR, VACIO = 'válido', 'a revisar', 'vacío'


class Caso(NamedTuple):
    entrada: str
    esperado: str
    detalle: str = ''


def invalido(cuadra, valor):
    """Devuelve `valor` tras comprobar que no pasa la validación `cuadra`."""
    assert not cuadra(valor), valor
    return valor


def fecha_texto(fecha):
    return fecha.strftime('%d/%m/%Y')


def cifra_cambiada(texto, posicion):
    cifra = (int(texto[posicion]) + 1) % 10
    return texto[:posicion] + str(cifra) + texto[posicion + 1 :]


def cifras_intercambiadas(texto, posicion):
    lista = list(texto)
    lista[posicion], lista[posicion + 1] = lista[posicion + 1], lista[posicion]
    return ''.join(lista)


# --- Identificadores -------------------------------------------------------------------------


def casos_dni():
    documento, extranjero = dni(1234), nie('X', 567)
    return [
        Caso(documento, VALIDO, 'DNI: 8 cifras y letra correcta'),
        Caso(
            f'{documento[:4]} {documento[4:8]}-{documento[8].lower()}', VALIDO, f'Se normaliza a {documento}'
        ),
        Caso(extranjero, VALIDO, 'NIE con X (cuenta como 0)'),
        Caso(extranjero.lower(), VALIDO, f'Se normaliza a {extranjero}'),
        Caso(nie('Y', 890), VALIDO, 'NIE con Y (cuenta como 1)'),
        Caso(nie('Z', 321), VALIDO, 'NIE con Z (cuenta como 2)'),
        Caso(invalido(dni_cuadra, con_letra_incorrecta(documento)), REVISAR, 'La letra no corresponde'),
        Caso(invalido(dni_cuadra, con_letra_incorrecta(extranjero)), REVISAR, 'NIE con la letra mal'),
        Caso(invalido(dni_cuadra, documento[1:]), REVISAR, 'Solo 7 cifras'),
        Caso(invalido(dni_cuadra, '1' + documento), REVISAR, '9 cifras'),
        Caso(invalido(dni_cuadra, documento[:8]), REVISAR, 'Falta la letra'),
        Caso(invalido(dni_cuadra, 'A' + documento[1:]), REVISAR, 'Empieza por una letra que no es X, Y ni Z'),
        Caso('', VACIO, 'Campo requerido sin rellenar'),
    ]


def casos_iban():
    iban = iban_es(BANCO_INVENTADO, OFICINA_INVENTADA, '1234567890')
    return [
        Caso(iban, VALIDO, f'Se muestra en grupos de 4: {en_grupos(iban)}'),
        Caso(en_grupos(iban).lower(), VALIDO, f'Minúsculas y espacios: se normaliza a {iban}'),
        Caso(invalido(iban_cuadra, cifra_cambiada(iban, len(iban) - 1)), REVISAR, 'Última cifra cambiada'),
        Caso(
            invalido(iban_cuadra, cifras_intercambiadas(iban, 12)),
            REVISAR,
            'Dos cifras contiguas intercambiadas',
        ),
        Caso(invalido(iban_cuadra, iban[:-1]), REVISAR, 'Falta una cifra'),
        Caso(invalido(iban_cuadra, iban[:8] + 'O' + iban[9:]), REVISAR, 'Una letra O en lugar de una cifra'),
        Caso(invalido(iban_cuadra, 'ES00' + iban[4:]), REVISAR, 'Dígitos de control 00'),
        Caso('', VACIO, 'Campo requerido sin rellenar'),
    ]


def casos_nuss():
    normal, grande = nuss(28, 123), nuss(8, 12_345_678)
    return [
        Caso(normal, VALIDO, 'Número menor de 10.000.000: control = (provincia·10⁷ + número) mod 97'),
        Caso(grande, VALIDO, 'Número desde 10.000.000: control = (provincia·10⁸ + número) mod 97'),
        Caso(nuss(41, 9_999_999), VALIDO, 'Frontera: último número que usa 10⁷'),
        Caso(nuss(41, 10_000_000), VALIDO, 'Frontera: primer número que usa 10⁸'),
        Caso(nuss(1, 4321), VALIDO, 'Provincia 01 (primera)'),
        Caso(nuss(53, 4321), VALIDO, 'Provincia 53 (última)'),
        Caso(nuss(66, 4321), VALIDO, 'Provincia 66'),
        Caso(f'{normal[:2]}/{normal[2:10]}/{normal[10:]}', VALIDO, f'Con barras: se normaliza a {normal}'),
        Caso(nuss_en_grupos(normal), VALIDO, f'Con espacios: se normaliza a {normal}'),
        Caso(invalido(nuss_cuadra, normal[:-1] + str((int(normal[-1]) + 1) % 10)), REVISAR, 'Control mal'),
        Caso(
            invalido(nuss_cuadra, nuss_con_control_equivocado(28, 123)),
            REVISAR,
            'Control con 10⁸ siendo menor de 10⁷',
        ),
        Caso(
            invalido(nuss_cuadra, nuss_con_control_equivocado(8, 12_345_678)),
            REVISAR,
            'Control con 10⁷ siendo mayor de 10⁷',
        ),
        Caso(invalido(nuss_cuadra, nuss(0, 123)), REVISAR, 'Provincia 00 no existe'),
        Caso(invalido(nuss_cuadra, nuss(54, 123)), REVISAR, 'Provincia 54 fuera de 01–53 y 66'),
        Caso(invalido(nuss_cuadra, nuss(65, 123)), REVISAR, 'Provincia 65 fuera de 01–53 y 66'),
        Caso(invalido(nuss_cuadra, normal[:-1]), REVISAR, '11 cifras'),
        Caso(invalido(nuss_cuadra, normal + '0'), REVISAR, '13 cifras'),
        Caso(invalido(nuss_cuadra, normal[:5] + 'A' + normal[6:]), REVISAR, 'Contiene una letra'),
        Caso('', VACIO, 'Campo requerido sin rellenar'),
    ]


# --- Fechas, caducidad y código postal -------------------------------------------------------


def caso_caducidad(dias, esperado, detalle):
    return Caso(fecha_texto(FECHA_REF + timedelta(days=dias)), esperado, detalle)


def casos_caducidad():
    return [
        caso_caducidad(365, 'vigente', 'Caduca dentro de un año'),
        caso_caducidad(DIAS_AVISO_CADUCIDAD + 1, 'vigente', 'Frontera: quedan 31 días'),
        caso_caducidad(DIAS_AVISO_CADUCIDAD, 'caduca pronto', 'Frontera: quedan 30 días'),
        caso_caducidad(1, 'caduca pronto', 'Queda 1 día'),
        caso_caducidad(0, 'caduca pronto', 'Caduca hoy (0 días)'),
        caso_caducidad(-1, 'caducado', 'Caducó ayer'),
        Caso('01/01/9999', 'permanente', 'Fecha centinela de documento sin caducidad'),
        Caso('29/02/2028', 'vigente', 'Año bisiesto: la fecha existe'),
        Caso('29/02/2027', 'fecha imposible', 'Ese año no es bisiesto'),
        Caso('31/04/2026', 'fecha imposible', 'Abril tiene 30 días'),
        Caso('00/01/2026', 'fecha imposible', 'Día 0'),
        Caso('', VACIO, 'Campo requerido sin rellenar'),
    ]


def casos_formato_fecha():
    return [
        Caso('05/03/2026', VALIDO, 'dd/mm/aaaa'),
        Caso('05-03-2026', VALIDO, 'dd-mm-aaaa'),
        Caso('05.03.2026', VALIDO, 'dd.mm.aaaa'),
        Caso('5/3/2026', VALIDO, 'Día y mes de una cifra'),
        Caso('05/03-2026', REVISAR, 'Separadores mezclados'),
        Caso('2026-03-05', REVISAR, 'Año primero: no es ninguno de los tres formatos'),
        Caso('05/03/26', REVISAR, 'Año de 2 cifras'),
        Caso('', VACIO, 'Campo requerido sin rellenar'),
    ]


def casos_rango_fechas():
    return [
        Caso('inicio 01/03/2026 · fin 01/03/2026', VALIDO, 'Fin igual al inicio'),
        Caso('inicio 01/03/2026 · fin 28/02/2026', REVISAR, 'Fin anterior al inicio'),
        Caso('inicio 01/03/2026 · fin vacío', VALIDO, 'Contrato sin fecha de fin'),
    ]


def edad_en(nacimiento, fecha):
    antes_del_cumple = (fecha.month, fecha.day) < (nacimiento.month, nacimiento.day)
    return fecha.year - nacimiento.year - antes_del_cumple


def caso_nacimiento(nacimiento, inicio, detalle):
    esperado = VALIDO if edad_en(nacimiento, inicio) >= EDAD_MINIMA else REVISAR
    entrada = f'nacimiento {fecha_texto(nacimiento)} · inicio {fecha_texto(inicio)}'
    return Caso(entrada, esperado, detalle)


def casos_edad_minima():
    return [
        caso_nacimiento(date(2010, 3, 16), FECHA_REF, 'Cumple 16 años justo el día de inicio'),
        caso_nacimiento(date(2010, 3, 17), FECHA_REF, 'Le falta 1 día para los 16'),
        caso_nacimiento(date(2008, 2, 29), date(2024, 2, 29), 'Nacido en bisiesto: 16 años cumplidos'),
        caso_nacimiento(date(2008, 2, 29), date(2024, 2, 28), 'Nacido en bisiesto: 1 día antes'),
        caso_nacimiento(date(1990, 7, 1), FECHA_REF, 'Adulto'),
    ]


def casos_codigo_postal():
    return [
        Caso('28001 · Madrid', VALIDO, 'Se guarda como número 28001 con formato 00000'),
        Caso('01001 · Álava', VALIDO, 'Se guarda como número 1001 con formato 00000'),
        Caso('52001 · Melilla', VALIDO, 'Provincia 52 (última)'),
        Caso('28001 · Barcelona', REVISAR, 'Los dos primeros dígitos (28) son de otra provincia'),
        Caso('00123 · Madrid', REVISAR, 'Provincia 00 no existe'),
        Caso('53000 · Madrid', REVISAR, 'Provincia 53 no existe'),
        Caso('2800 · Madrid', REVISAR, 'Solo 4 cifras'),
        Caso('280011 · Madrid', REVISAR, '6 cifras'),
        Caso('28O01 · Madrid', REVISAR, 'Contiene una letra O'),
        Caso('(vacío) · Madrid', VACIO, 'Campo requerido sin rellenar'),
    ]


# --- Documento Markdown ----------------------------------------------------------------------

CABECERA = f"""# Casos de validación · Movimientos de personal

Casos para probar las reglas M-02 a M-07. Todos los números son **ficticios**: los DNI empiezan
por 0000, el banco del IBAN (9999) es inventado y el resto se genera con el algoritmo real para
que cuadren (`herramientas/generar_demo.py`; no se escriben a mano).

- **Resultado esperado**: `válido` (semáforo verde), `a revisar` (ámbar: el dato no pasa su
  comprobación) o `vacío` (rojo: requerido sin rellenar). Caducidad del documento tiene sus
  propios estados.
- **Fecha de referencia** para caducidades: {fecha_texto(FECHA_REF)}. «Caduca pronto» = quedan
  entre 0 y {DIAS_AVISO_CADUCIDAD} días.
- Las entradas «con ruido» (minúsculas, espacios, guiones, barras) son válidas: la app las normaliza.
"""

SECCIONES = (
    ('DNI y NIE (M-02)', casos_dni),
    ('IBAN (M-03)', casos_iban),
    ('Número de la Seguridad Social (M-04)', casos_nuss),
    ('Caducidad del documento (M-05)', casos_caducidad),
    ('Código postal y provincia (M-06)', casos_codigo_postal),
    ('Formato de fecha (M-07)', casos_formato_fecha),
    ('Fin igual o posterior al inicio (M-07)', casos_rango_fechas),
    (f'Edad mínima de {EDAD_MINIMA} años en la fecha de inicio (M-07)', casos_edad_minima),
)


def tabla_markdown(cabeceras, filas):
    """Tabla con las columnas alineadas, como la deja prettier (así el documento pasa `prettier --check`)."""
    anchos = [max(len(fila[i]) for fila in (cabeceras, *filas)) for i in range(len(cabeceras))]

    def linea(celdas):
        celdas_con_ancho = zip(celdas, anchos, strict=True)
        return '| ' + ' | '.join(celda.ljust(ancho) for celda, ancho in celdas_con_ancho) + ' |'

    separador = '| ' + ' | '.join('-' * ancho for ancho in anchos) + ' |'
    return [linea(cabeceras), separador, *(linea(fila) for fila in filas)]


def seccion_markdown(titulo, casos):
    filas = [(f'`{caso.entrada or "(vacío)"}`', caso.esperado, caso.detalle) for caso in casos]
    return '\n'.join([f'## {titulo}', '', *tabla_markdown(('Entrada', 'Esperado', 'Detalle'), filas), ''])


def texto_casos():
    secciones = [seccion_markdown(titulo, funcion()) for titulo, funcion in SECCIONES]
    return '\n'.join([CABECERA, *secciones])
