"""Generadores y comprobadores de DNI/NIE, IBAN y número de la Seguridad Social (NUSS).

Los números de demostración se construyen con el algoritmo real para que cuadren, partiendo de
prefijos reconocibles como ficticios (DNI que empiezan por 0000, banco 9999).
"""

import re

LETRAS_DNI = 'TRWAGMYFPDXBNJZSQVHLCKE'
INICIALES_NIE = 'XYZ'
PESOS_CCC = (1, 2, 4, 8, 5, 10, 9, 7, 3, 6)
BANCO_INVENTADO = '9999'
OFICINA_INVENTADA = '0001'
PROVINCIAS_NUSS = (*range(1, 54), 66)
UMBRAL_NUSS = 10_000_000


# --- DNI / NIE -------------------------------------------------------------------------------


def dni(numero):
    """DNI con 8 cifras y su letra."""
    return f'{numero:08d}{LETRAS_DNI[numero % 23]}'


def nie(inicial, numero):
    """NIE: la inicial X/Y/Z cuenta como 0/1/2 delante de las 7 cifras."""
    cuerpo = f'{numero:07d}'
    valor = int(f'{INICIALES_NIE.index(inicial)}{cuerpo}')
    return f'{inicial}{cuerpo}{LETRAS_DNI[valor % 23]}'


def dni_cuadra(texto):
    if re.fullmatch(r'\d{8}[A-Z]', texto):
        return dni(int(texto[:8])) == texto
    if re.fullmatch(r'[XYZ]\d{7}[A-Z]', texto):
        return nie(texto[0], int(texto[1:8])) == texto
    return False


def con_letra_incorrecta(documento):
    """Mismo documento con la letra siguiente a la correcta."""
    siguiente = LETRAS_DNI[(LETRAS_DNI.index(documento[-1]) + 1) % len(LETRAS_DNI)]
    return documento[:-1] + siguiente


# --- IBAN ------------------------------------------------------------------------------------


def _a_numeros(texto):
    """ISO 13616: cada letra pasa a dos cifras (A=10 … Z=35)."""
    return ''.join(str(int(caracter, 36)) for caracter in texto)


def _digitos_control_iban(pais, bban):
    resto = int(_a_numeros(bban + pais) + '00') % 97
    return f'{98 - resto:02d}'


def _digito_ccc(cifras):
    """Dígito de control de 10 cifras de la cuenta bancaria española."""
    control = 11 - sum(int(c) * peso for c, peso in zip(cifras, PESOS_CCC, strict=True)) % 11
    return {10: 1, 11: 0}.get(control, control)


def iban_es(banco, oficina, cuenta):
    """IBAN español completo; `cuenta` son 10 cifras."""
    controles = f'{_digito_ccc("00" + banco + oficina)}{_digito_ccc(cuenta)}'
    bban = banco + oficina + controles + cuenta
    return 'ES' + _digitos_control_iban('ES', bban) + bban


def iban_cuadra(texto):
    iban = texto.replace(' ', '').upper()
    if not re.fullmatch(r'[A-Z]{2}\d{2}[A-Z0-9]{11,30}', iban):
        return False
    return int(_a_numeros(iban[4:] + iban[:4])) % 97 == 1


def en_grupos(iban):
    return ' '.join(iban[i : i + 4] for i in range(0, len(iban), 4))


# --- NUSS ------------------------------------------------------------------------------------


def _control_nuss(provincia, numero):
    multiplicador = 10**7 if numero < UMBRAL_NUSS else 10**8
    return (provincia * multiplicador + numero) % 97


def nuss(provincia, numero):
    """NUSS de 12 cifras: provincia (2) + número (8) + control (2)."""
    return f'{provincia:02d}{numero:08d}{_control_nuss(provincia, numero):02d}'


def nuss_cuadra(texto):
    if not re.fullmatch(r'\d{12}', texto):
        return False
    provincia = int(texto[:2])
    return provincia in PROVINCIAS_NUSS and nuss(provincia, int(texto[2:10])) == texto


def nuss_con_control_equivocado(provincia, numero):
    """Control calculado con el multiplicador que no toca para ese número."""
    multiplicador = 10**8 if numero < UMBRAL_NUSS else 10**7
    return f'{provincia:02d}{numero:08d}{(provincia * multiplicador + numero) % 97:02d}'


def nuss_en_grupos(texto):
    return f'{texto[:2]} {texto[2:10]} {texto[10:]}'
