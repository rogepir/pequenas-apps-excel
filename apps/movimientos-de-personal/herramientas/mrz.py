"""Zona de lectura mecánica (MRZ) de los documentos de muestra: TD1 (tarjeta, 3×30) y TD3 (pasaporte, 2×44).

Los dígitos de control siguen el estándar público de los documentos de viaje (pesos 7-3-1). Es el mismo
cálculo que comprueba `app/js/nucleo/mrz.js`.
"""

PESOS = (7, 3, 1)
RELLENO = '<'
LARGO_TD1 = 30
LARGO_TD3 = 44


def _valor(caracter):
    if caracter.isdigit():
        return int(caracter)
    if caracter == RELLENO:
        return 0
    return ord(caracter) - ord('A') + 10


def control(texto):
    """Dígito de control (0-9) de un campo de la MRZ."""
    return str(sum(_valor(c) * PESOS[i % 3] for i, c in enumerate(texto)) % 10)


def _ajustar(texto, largo):
    return texto.ljust(largo, RELLENO)[:largo]


def _fecha(fecha):
    return f'{fecha:%y%m%d}'


def _sin_acentos(texto):
    pares = str.maketrans('ÁÉÍÓÚÜÑ', 'AEIOUUN')
    return texto.upper().translate(pares)


def _nombres(apellidos, nombre):
    """«VALDERRIEL<OSTRAMA<<ELVIRANA»: apellidos y nombre separados por dos rellenos."""
    partes = [_sin_acentos(parte).replace(' ', RELLENO) for parte in (apellidos, nombre)]
    return RELLENO.join([partes[0], RELLENO + partes[1]])


def td1(*, numero, nacimiento, sexo, caducidad, nacionalidad, apellidos, nombre, opcional=''):
    """Tres líneas de 30 caracteres. `numero` son los 9 caracteres del número de documento."""
    primera = _ajustar(f'ID{nacionalidad}{numero}{control(numero)}{opcional}', LARGO_TD1)
    segunda = (
        f'{_fecha(nacimiento)}{control(_fecha(nacimiento))}{sexo}'
        f'{_fecha(caducidad)}{control(_fecha(caducidad))}{nacionalidad}'
    )
    segunda = _ajustar(segunda, LARGO_TD1 - 1)
    compuesto = primera[5:30] + segunda[0:7] + segunda[8:15] + segunda[18:29]
    tercera = _ajustar(_nombres(apellidos, nombre), LARGO_TD1)
    return [primera, segunda + control(compuesto), tercera]


def td3(*, numero, nacimiento, sexo, caducidad, nacionalidad, apellidos, nombre, personal=''):
    """Dos líneas de 44 caracteres. `numero` son los 9 caracteres del número de pasaporte."""
    primera = _ajustar(f'P<{nacionalidad}{_nombres(apellidos, nombre)}', LARGO_TD3)
    personal = _ajustar(personal, 14)
    control_personal = control(personal) if personal.strip(RELLENO) else RELLENO
    segunda = (
        f'{numero}{control(numero)}{nacionalidad}{_fecha(nacimiento)}{control(_fecha(nacimiento))}{sexo}'
        f'{_fecha(caducidad)}{control(_fecha(caducidad))}{personal}{control_personal}'
    )
    compuesto = segunda[0:10] + segunda[13:20] + segunda[21:43]
    return [primera, segunda + control(compuesto)]


def cuadra(lineas):
    """Comprueba todos los dígitos de control de una MRZ TD1 o TD3 (para verificar lo que se genera)."""
    if len(lineas) == 3 and all(len(linea) == LARGO_TD1 for linea in lineas):
        a, b = lineas[0], lineas[1]
        parciales = [(a[5:14], a[14]), (b[0:6], b[6]), (b[8:14], b[14])]
        total = (a[5:30] + b[0:7] + b[8:15] + b[18:29], b[29])
    elif len(lineas) == 2 and all(len(linea) == LARGO_TD3 for linea in lineas):
        b = lineas[1]
        parciales = [(b[0:9], b[9]), (b[13:19], b[19]), (b[21:27], b[27])]
        if b[28:42].strip(RELLENO):
            parciales.append((b[28:42], b[42]))
        total = (b[0:10] + b[13:20] + b[21:43], b[43])
    else:
        return False
    return all(control(campo) == digito for campo, digito in [*parciales, total])
