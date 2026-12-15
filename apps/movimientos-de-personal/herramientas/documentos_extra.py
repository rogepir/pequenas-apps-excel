"""Los documentos de muestra de la segunda vuelta de lectura: permiso de conducción, resguardo de
extranjería, certificado de ciudadano de la UE, nómina, captura de la app de un banco y un PDF escaneado.

Todo es inventado y evidente, igual que en `generar_documentos.py`: marca «MUESTRA · DOCUMENTO FICTICIO»,
silueta gris, colores lisos y títulos genéricos, sin escudos ni diseños oficiales. Usa su propia semilla para
no alterar las imágenes de los cinco primeros casos.
"""

import random
from datetime import date

import dibujo_documentos as dibujo
from identificadores import dni, nie, nuss, nuss_en_grupos
from modelo_documentos import Caso, Foto, crear_personas, fecha, numero_al_azar

SEMILLA_NUEVOS = 2027
BIC_INVENTADO = (
    'DEMOESMMXXX'  # 4 letras de banco, ES, 2 de plaza y 3 de oficina: un BIC de forma, no de verdad
)
EMPRESA = 'Empresa Demo SL'
COLORES_PERMISO = ((246, 238, 224), (122, 84, 42))
MOVIMIENTOS_APP = [
    ('Supermercado Demo', '-40,00 €'),
    ('Transferencia recibida', '+1.000,00 €'),
    ('Recibo de la luz', '-90,00 €'),
]
# Nómina inventada: importes redondos e inventados, con cuentas que cuadran (devengos − deducciones).
NOMINA = [
    ('Salario base', '3.000,00'),
    ('Plus de antigüedad', '200,00'),
    ('Total devengado', '3.200,00'),
    ('Cotización Seguridad Social', '200,00'),
    ('Retención IRPF', '500,00'),
    ('Total deducciones', '700,00'),
    ('Líquido a percibir', '2.500,00'),
]


def personas_nuevas(rng):
    """Tres personas inventadas: una con DNI y permiso, una extranjera con resguardo y una de la UE."""
    datos = [
        (
            'ZAMBRANELO PUERTOLLENA',
            'ANSELMA',
            'F',
            date(1986, 6, 12),
            'ESP',
            dni(numero_al_azar(rng)),
            date(2032, 4, 9),
        ),
        (
            'DE LA CAÑADILLA MORIQUENDE',
            'ROSALINDA',
            'F',
            date(1990, 12, 3),
            'PER',
            nie('Y', numero_al_azar(rng)),
            date(2028, 1, 20),
        ),
        (
            'MONTEFRADO ALCOVENDA',
            'TEODORINO',
            'M',
            date(1983, 4, 21),
            'PRT',
            nie('X', numero_al_azar(rng)),
            date(2030, 6, 1),
        ),
    ]
    viviendas = [
        ('Calle del Ensayo 18, piso segundo', '28934', 'Rioverde de Prueba', 'Madrid'),
        ('Calle de la Muestra 40', '29931', 'Marsimulado', 'Málaga'),
        ('Calle del Borrador 25', '08917', 'Puebloficticio', 'Barcelona'),
    ]
    return crear_personas(rng, datos, viviendas)


# --- Dibujo de cada documento -------------------------------------------------------------------------


def _permiso(p):
    lineas = [
        ('1.', p.apellidos), ('2.', p.nombre), ('3.', f'{p.nacimiento:%d.%m.%Y} CIUDAD DEMO'),
        ('4a.', '17.10.2018'), ('4b.', '17.10.2033'), ('5.', p.documento), ('9.', 'B'),
    ]  # fmt: skip
    return dibujo.permiso('Permiso de conducción · MUESTRA', COLORES_PERMISO, lineas)


def _resguardo(p):
    gentilicio = 'PERUANA'
    bloques = [
        (30, 'normal', 'Consta presentada una solicitud de tarjeta de identidad de extranjero a nombre de:'),
        (30, 'normal', ''),
        (30, 'negrita', f'Nombre y apellidos: {p.nombre} {p.apellidos}'),
        (32, 'negrita', f'NIE: {p.documento}'),
        (30, 'normal', f'Nacionalidad: {gentilicio}'),
        (30, 'normal', f'Fecha de nacimiento: {fecha(p.nacimiento)}'),
        (30, 'normal', ''),
        (28, 'normal', 'Fecha de la resolución: 20/01/2026'),
        (28, 'normal', 'Vigencia del resguardo: 90 días'),
        (28, 'normal', 'Expediente: 2026 0000 5512'),
    ]  # fmt: skip
    return dibujo.pagina('Resguardo de extranjería', 'Oficina de Extranjería (MUESTRA)', bloques)


def _certificado_ue(p):
    bloques = [
        (30, 'normal', 'Se certifica que la persona siguiente consta inscrita como ciudadano de la UE:'),
        (30, 'normal', ''),
        (30, 'negrita', f'Apellidos: {p.apellidos}'),
        (30, 'negrita', f'Nombre: {p.nombre}'),
        (32, 'negrita', f'NIE: {p.documento}'),
        (30, 'normal', 'Nacionalidad: PORTUGUESA'),
        (30, 'normal', f'Fecha de nacimiento: {fecha(p.nacimiento)}'),
        (30, 'normal', f'Domicilio: {p.domicilio}, {p.poblacion}'),
        (30, 'normal', ''),
        (28, 'normal', 'Fecha de registro: 14/01/2026'),
        (28, 'normal', 'Expediente: 2026 0000 3307'),
    ]  # fmt: skip
    titulo = 'Certificado de registro de ciudadano de la UE'
    return dibujo.pagina(titulo, 'Oficina de registro Demo (MUESTRA)', bloques)


def _nomina(p):
    bloques = [
        (28, 'normal', f'Empresa: {EMPRESA}'),
        (28, 'normal', f'Trabajador: {p.apellidos}, {p.nombre}'),
        (28, 'normal', f'NIF: {p.documento}'),
        (28, 'normal', 'Categoría: Técnica de apoyo demo'),
        (28, 'normal', 'Periodo de liquidación: 01/02/2026 a 28/02/2026'),
        (28, 'normal', ''),
        *((28, 'normal', f'{concepto}\t{importe} €') for concepto, importe in NOMINA),
    ]  # fmt: skip
    return dibujo.pagina('Recibo de salarios (nómina)', f'{EMPRESA} · MUESTRA', bloques)


def _banco_app(p):
    tarjeta = [('Titular', f'{p.nombre} {p.apellidos}'), ('IBAN', p.iban), ('BIC', BIC_INVENTADO)]
    tarjeta.append(('Saldo disponible', '18.000,00 €'))
    return dibujo.captura_app('Banco Demo · App (MUESTRA)', tarjeta, MOVIMIENTOS_APP)


def _banco_con_bic(p):
    bloques = [
        (30, 'normal', f'Banco Demo certifica que {p.nombre} {p.apellidos}, con documento nº {p.documento}, '
                       'figura como titular de la cuenta con el siguiente IBAN:'),
        (30, 'normal', ''),
        (46, 'mono', p.iban),
        (30, 'normal', f'BIC: {BIC_INVENTADO}'),
        (30, 'normal', ''),
        (28, 'normal', 'Fecha de emisión: 10/02/2026'),
        (28, 'normal', 'Código de verificación: 4471 0000 8842'),
    ]  # fmt: skip
    return dibujo.pagina('Certificado de titularidad de cuenta', 'Banco Demo · MUESTRA', bloques)


def _seguridad_social_con_tarjeta(p, tarjeta_sanitaria):
    bloques = [
        (30, 'normal', 'Se reconoce la afiliación a la Seguridad Social de la persona siguiente:'),
        (28, 'normal', f'Seguridad Social · tarjeta sanitaria: {tarjeta_sanitaria}'),
        (30, 'normal', ''),
        (30, 'normal', f'Apellidos y nombre: {p.apellidos}, {p.nombre}'),
        (30, 'normal', f'Documento: {p.documento}'),
        (30, 'normal', f'Número de afiliación (NUSS): {p.nuss}'),
        (30, 'normal', ''),
        (28, 'normal', 'Fecha de alta: 02/03/2026'),
    ]  # fmt: skip
    return dibujo.pagina('Resolución de afiliación', 'Seguridad Social (MUESTRA)', bloques)


def _tarjeta_sanitaria_ajena(rng):
    """Un número con forma y control de NUSS que no es el de la persona: la app no debe tomarlo."""
    return nuss_en_grupos(nuss(rng.randrange(1, 54), rng.randrange(10**4, 10**5)))


# --- Casos --------------------------------------------------------------------------------------------


def casos_nuevos(personas, rng):
    """Los casos 6, 7 y 8, con el dibujo de cada foto. Devuelve (casos, dibujos por nombre de dibujo)."""
    tarjeta = _tarjeta_sanitaria_ajena(rng)
    dibujos = {
        'permiso-conduccion': _permiso, 'extranjeria': _resguardo, 'certificado-ue': _certificado_ue,
        'nomina': _nomina, 'banco-app': _banco_app, 'banco-bic': _banco_con_bic,
        'seguridad-social-tarjeta': lambda p: _seguridad_social_con_tarjeta(p, tarjeta),
    }  # fmt: skip
    ana, rosalinda, teodorino = personas
    casos = [
        Caso(
            'caso-6-permiso-nomina',
            'Permiso de conducción, nómina y captura de la app del banco.',
            ana,
            [
                Foto('permiso-conduccion.png', 'permiso-conduccion'),
                Foto('nomina.png', 'nomina'),
                Foto('banco-app.png', 'banco-app'),
            ],
            [
                'El permiso da apellidos, nombre, nacimiento y DNI; la nómina lo confirma y el titular de '
                'la cuenta de la app coincide con la persona.'
            ],
        ),
        Caso(
            'caso-7-resguardo',
            'Resguardo de extranjería, certificado del banco con BIC y Seguridad Social.',
            rosalinda,
            [
                Foto('resguardo-extranjeria.png', 'extranjeria'),
                Foto('banco.png', 'banco', dibujo='banco-bic'),
                Foto('seguridad-social.png', 'seguridad-social'),
            ],
            ['El nombre del resguardo se reparte de izquierda a derecha y queda siempre en ámbar.'],
            ambar=('apellidos', 'nombre'),
        ),
        Caso(
            'caso-8-certificado-ue-pdf',
            'Certificado de ciudadano de la UE y un PDF escaneado de 2 páginas.',
            teodorino,
            [
                Foto('certificado-ue.png', 'certificado-ue'),
                Foto('documentos.pdf', 'pdf', paginas=('banco', 'seguridad-social'), dibujo='pdf'),
            ],
            [
                'El domicilio del certificado no se lee. La segunda página del PDF lleva el número de una '
                'tarjeta sanitaria con forma de NUSS que no debe tomarse.'
            ],
        ),
    ]
    return casos, dibujos


def paginas_del_pdf(persona, dibujos):
    """Las dos páginas del PDF del caso 8 (banco con BIC y Seguridad Social con la tarjeta sanitaria)."""
    return [
        dibujo.a_pagina_a4(dibujos[clave](persona)) for clave in ('banco-bic', 'seguridad-social-tarjeta')
    ]


def semilla():
    return random.Random(SEMILLA_NUEVOS)
