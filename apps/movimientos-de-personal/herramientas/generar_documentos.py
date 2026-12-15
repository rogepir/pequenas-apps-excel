"""Genera los documentos de muestra para probar la lectura de documentos de «Movimientos de personal».

Desde la raíz del repositorio:
    python3 apps/movimientos-de-personal/herramientas/generar_documentos.py

Escribe en `demo/documentos/<caso>/` un conjunto de imágenes por persona, `demo/documentos/RESPUESTAS.md`
(lo que la app debe leer y lo que no) y `app/lib/demo/datos-demo-documentos.js` (las mismas imágenes en
base64, para el botón «Probar con documentos de demo»). Todo es inventado y reproducible (semilla fija):
nada procede de una persona ni de un documento real, y cada imagen lleva la marca «MUESTRA · DOCUMENTO
FICTICIO». Los números cuadran con sus comprobaciones (letra del DNI/NIE, IBAN mod-97, NUSS, dígitos de
la MRZ) pero se eligen al azar.
Pillow dibuja con las tipografías que encuentra en el sistema: los píxeles pueden variar algo
de un equipo a otro.
"""

import base64
import random
import struct
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dibujo_documentos as dibujo  # noqa: E402
import documentos_extra  # noqa: E402
import mrz  # noqa: E402
import pdf_minimo  # noqa: E402
from identificadores import (  # noqa: E402
    dni,
    dni_cuadra,
    iban_cuadra,
    nie,
    nuss_cuadra,
)
from modelo_documentos import (  # noqa: E402
    Caso,
    Foto,
    crear_personas,
    fecha,
    numero_al_azar,
    titulo_propio,
)

SEMILLA = 2026
RAIZ_APP = Path(__file__).resolve().parents[1]
DESTINO = RAIZ_APP / 'demo' / 'documentos'
DATOS_JS = RAIZ_APP / 'app' / 'lib' / 'demo' / 'datos-demo-documentos.js'
CASOS_JS = RAIZ_APP / 'app' / 'js' / 'datos-demo-casos.js'
SEXO = {'F': 'Mujer', 'M': 'Hombre'}
GENTILICIO = {
    'ESP': 'Española',
    'ARG': 'Argentina',
    'ITA': 'Italiana',
    'PER': 'Peruana',
    'PRT': 'Portuguesa',
}

CAMPOS_NO_LEIDOS = ('estadoCivil', 'estudios', 'telefono', 'correo')


def _fecha_espaciada(valor):
    return f'{valor:%d %m %Y}'


def _personas(rng):
    """Cinco personas inventadas. Los números se calculan con sus algoritmos y se eligen al azar."""

    def numero():
        return numero_al_azar(rng)

    datos = [
        ('VALDERRIEL OSTRAMA', 'ELVIRANA', 'F', date(1991, 3, 14), 'ESP', dni(numero()), date(2031, 7, 22)),
        (
            'BRANDELLO TAVERNA',
            'OSMUNDO',
            'M',
            date(1988, 11, 2),
            'ARG',
            nie('Y', numero()),
            date(2030, 2, 10),
        ),
        ('TORMENIL SAGÚNTEZ', 'IVANDRO', 'M', date(1979, 8, 30), 'ESP', dni(numero()), date(2030, 12, 5)),
        (
            'QUINTELARO PERDOMERA',
            'CALISTENA',
            'F',
            date(1995, 5, 27),
            'ESP',
            dni(numero()),
            date(2033, 1, 18),
        ),
        (
            'RUNDELAVO MARCIANO',
            'FERMINIO',
            'M',
            date(1984, 9, 9),
            'ITA',
            nie('X', numero()),
            date(2025, 8, 30),
        ),
    ]
    domicilios = [
        ('Calle de la Prueba 12, piso tercero', '28912', 'Villademo del Valle', 'Madrid'),
        ('Avenida del Ensayo 7, piso primero', '46934', 'Campollano', 'Valencia'),
        ('Plaza del Simulacro 3, bajo', '41905', 'Rioprueba', 'Sevilla'),
        ('Calle del Borrador 25', '08917', 'Puebloficticio', 'Barcelona'),
        ('Camino de la Maqueta 4', '50921', 'Altomuestra', 'Zaragoza'),
    ]
    return crear_personas(rng, datos, domicilios)


def _casos(personas):
    anverso = Foto('identidad-anverso.png', 'identidad-anverso')
    reverso = Foto('identidad-reverso.png', 'identidad-reverso')
    pasaporte = Foto('pasaporte.png', 'pasaporte')
    banco = Foto('banco.png', 'banco')
    social = Foto('seguridad-social.png', 'seguridad-social')

    def con(foto, variante, grados=0.0):
        return Foto(foto.archivo, foto.tipo, variante, grados)

    return [
        Caso('caso-1-limpio', 'DNI, fotos limpias (como un escaneo).', personas[0],
             [anverso, reverso, banco, social]),
        Caso('caso-2-torcido', 'Tarjeta de residencia con NIE, fotos sobre una mesa giradas entre 7° y 12°.',
             personas[1],
             [con(anverso, 'mesa', -9.5), con(reverso, 'mesa', 11.0),
              con(banco, 'mesa', 7.5), con(social, 'mesa', -12.0)]),
        Caso('caso-3-reves', 'DNI con el anverso y el certificado del banco del revés (180°).', personas[2],
             [con(anverso, 'reves'), reverso, con(banco, 'reves'), social]),
        Caso('caso-4-oscuro-comprimido', 'Pasaporte oscuro y certificados muy comprimidos, como los que se mandan desde el móvil.',
             personas[3],
             [con(pasaporte, 'oscura'), con(banco, 'comprimida'), con(social, 'oscura-comprimida')]),
        Caso('caso-5-pasaporte-caducado', 'Pasaporte caducado: la app debe avisar en rojo.', personas[4],
             [pasaporte, banco, con(social, 'comprimida')],
             ['El documento está caducado: aviso rojo en «Caducidad del documento».']),
    ]  # fmt: skip


# --- Dibujo de cada tipo de documento ---------------------------------------------------------------

COLORES_DNI = ((226, 236, 246), (46, 84, 140))
COLORES_TARJETA = ((226, 242, 232), (36, 110, 76))


def _es_nie(persona):
    return persona.documento[0] in 'XYZ'


def _mrz_identidad(persona):
    return mrz.td1(
        numero=persona.documento, nacimiento=persona.nacimiento, sexo=persona.sexo,
        caducidad=persona.caducidad, nacionalidad=persona.nacionalidad,
        apellidos=persona.apellidos, nombre=persona.nombre,
    )  # fmt: skip


def _mrz_pasaporte(persona):
    return mrz.td3(
        numero=persona.pasaporte, nacimiento=persona.nacimiento, sexo=persona.sexo,
        caducidad=persona.caducidad, nacionalidad=persona.nacionalidad,
        apellidos=persona.apellidos, nombre=persona.nombre, personal=persona.documento,
    )  # fmt: skip


def _anverso(p):
    titulo = 'Tarjeta de residencia · MUESTRA' if _es_nie(p) else 'Documento de identidad · MUESTRA'
    campos = [
        ('APELLIDOS', p.apellidos), ('NOMBRE', p.nombre), ('SEXO', p.sexo), ('NACIONALIDAD', p.nacionalidad),
        ('FECHA DE NACIMIENTO', _fecha_espaciada(p.nacimiento)), ('NÚMERO', p.documento),
        ('VÁLIDO HASTA', _fecha_espaciada(p.caducidad)),
    ]  # fmt: skip
    return dibujo.identidad_anverso(titulo, COLORES_TARJETA if _es_nie(p) else COLORES_DNI, campos)


def _reverso(p):
    campos = [
        ('DOMICILIO', p.domicilio), ('POBLACIÓN', p.poblacion), ('PROVINCIA', p.provincia),
        ('CÓDIGO POSTAL', p.cp),
    ]  # fmt: skip
    titulo = 'Reverso del documento · MUESTRA'
    return dibujo.identidad_reverso(
        titulo, COLORES_TARJETA if _es_nie(p) else COLORES_DNI, campos, _mrz_identidad(p)
    )


def _pasaporte(p):
    campos = [
        ('Nº DE PASAPORTE', p.pasaporte), ('APELLIDOS', p.apellidos), ('NOMBRE', p.nombre),
        ('NACIONALIDAD', GENTILICIO[p.nacionalidad].upper()), ('FECHA DE NACIMIENTO', fecha(p.nacimiento)),
        ('SEXO', p.sexo), ('FECHA DE CADUCIDAD', fecha(p.caducidad)), ('NÚMERO PERSONAL', p.documento),
    ]  # fmt: skip
    return dibujo.pasaporte('Pasaporte · MUESTRA', campos, _mrz_pasaporte(p))


def _banco(p):
    bloques = [
        (30, 'normal', f'Banco Demo certifica que {p.nombre} {p.apellidos}, con documento nº {p.documento}, '
                       'figura como titular de la cuenta con el siguiente IBAN:'),
        (30, 'normal', ''),
        (46, 'mono', p.iban),
        (30, 'normal', ''),
        (28, 'normal', 'Fecha de emisión: 10/02/2026'),
        (28, 'normal', 'Oficina de emisión: Calle de la Muestra 1, Ciudad Demo'),
        (28, 'normal', 'Código de verificación: 4471 0000 8842'),
    ]  # fmt: skip
    return dibujo.pagina('Certificado de titularidad de cuenta', 'Banco Demo · MUESTRA', bloques)


def _seguridad_social(p):
    bloques = [
        (30, 'normal', 'Se reconoce la afiliación a la Seguridad Social de la persona siguiente:'),
        (30, 'normal', ''),
        (30, 'normal', f'Apellidos y nombre: {p.apellidos}, {p.nombre}'),
        (30, 'normal', f'Documento: {p.documento}'),
        (30, 'normal', f'Número de afiliación (NUSS): {p.nuss}'),
        (30, 'normal', ''),
        (28, 'normal', 'Fecha de alta: 02/03/2026'),
        (28, 'normal', 'Expediente: 2026 0000 8841'),
    ]  # fmt: skip
    return dibujo.pagina('Resolución de afiliación', 'Seguridad Social (MUESTRA)', bloques)


DIBUJOS = {
    'identidad-anverso': _anverso, 'identidad-reverso': _reverso, 'pasaporte': _pasaporte,
    'banco': _banco, 'seguridad-social': _seguridad_social,
}  # fmt: skip


def _fotografiar(imagen, foto, rng):
    """Aplica a una imagen limpia lo que le pasaría en una foto real (según la variante del caso)."""
    if 'mesa' in foto.variante:
        imagen = dibujo.sobre_la_mesa(imagen, rng, foto.grados)
    if 'reves' in foto.variante:
        imagen = dibujo.del_reves(imagen)
    if 'oscura' in foto.variante:
        imagen = dibujo.oscura(imagen, rng)
    if 'comprimida' in foto.variante:
        imagen = dibujo.comprimir_movil(imagen)
    return imagen


# --- Lo que la app debe leer (RESPUESTAS.md) --------------------------------------------------------


# Qué datos aporta cada documento de identidad (el permiso no trae sexo, nacionalidad ni caducidad del DNI).
IDENTIDAD_COMPLETA = ('apellidos', 'nombre', 'dni', 'caducidad', 'nacimiento', 'sexo', 'nacionalidad')
CAMPOS_DE_IDENTIDAD = {
    'identidad-anverso': IDENTIDAD_COMPLETA,
    'pasaporte': IDENTIDAD_COMPLETA,
    'permiso-conduccion': ('apellidos', 'nombre', 'dni', 'nacimiento'),
    'extranjeria': ('apellidos', 'nombre', 'dni', 'nacimiento', 'nacionalidad'),
    'certificado-ue': ('apellidos', 'nombre', 'dni', 'nacimiento', 'nacionalidad'),
}
CAMPOS_DE_DOMICILIO = ('domicilio', 'cp', 'poblacion', 'provincia')
CAMPOS_LEIBLES = (*IDENTIDAD_COMPLETA, *CAMPOS_DE_DOMICILIO, 'nuss', 'iban')


def esperado(caso):
    """Valores que la app debe poner en el formulario con los documentos del caso."""
    p = caso.persona
    tipos = {tipo for foto in caso.fotos for tipo in foto.tipos()}
    todos = {
        'apellidos': titulo_propio(p.apellidos), 'nombre': titulo_propio(p.nombre), 'dni': p.documento,
        'caducidad': fecha(p.caducidad), 'nacimiento': fecha(p.nacimiento), 'sexo': SEXO[p.sexo],
        'nacionalidad': GENTILICIO[p.nacionalidad],
        'domicilio': p.domicilio, 'cp': p.cp, 'poblacion': p.poblacion, 'provincia': p.provincia,
        'nuss': p.nuss, 'iban': p.iban,
    }  # fmt: skip
    quiere = {campo for tipo in tipos for campo in CAMPOS_DE_IDENTIDAD.get(tipo, ())}
    if 'identidad-reverso' in tipos:
        quiere |= set(CAMPOS_DE_DOMICILIO)
    if 'seguridad-social' in tipos:
        quiere.add('nuss')
    if {'banco', 'banco-app'} & tipos:
        quiere.add('iban')
    return {campo: todos[campo] for campo in CAMPOS_LEIBLES if campo in quiere}


def _tabla(cabecera, filas):
    """Tabla de Markdown con las columnas alineadas (como la deja prettier)."""
    filas = [cabecera, *filas]
    anchos = [max(len(fila[i]) for fila in filas) for i in range(len(cabecera))]

    def linea(fila):
        return '| ' + ' | '.join(c.ljust(a) for c, a in zip(fila, anchos, strict=True)) + ' |'

    separador = '| ' + ' | '.join('-' * a for a in anchos) + ' |'
    return '\n'.join([linea(cabecera), separador, *(linea(f) for f in filas[1:])])


ORIGEN = {
    'apellidos': 'identidad o pasaporte', 'nombre': 'identidad o pasaporte',
    'dni': 'identidad (o nº personal del pasaporte)',
    'caducidad': 'identidad o pasaporte', 'nacimiento': 'identidad o pasaporte',
    'sexo': 'identidad o pasaporte', 'nacionalidad': 'identidad o pasaporte',
    'domicilio': 'reverso', 'cp': 'reverso', 'poblacion': 'reverso',
    'provincia': 'reverso', 'nuss': 'seguridad social', 'iban': 'banco',
}  # fmt: skip
ORIGEN_DE_IDENTIDAD_NUEVA = {
    'permiso-conduccion': 'permiso de conducción',
    'extranjeria': 'resguardo de extranjería',
    'certificado-ue': 'certificado de la UE',
}


def origen(campo, tipos):
    """De qué documento sale un campo (los documentos nuevos, solo si no hay DNI ni pasaporte)."""
    if campo in IDENTIDAD_COMPLETA and not {'identidad-anverso', 'pasaporte'} & tipos:
        for tipo, nombre in ORIGEN_DE_IDENTIDAD_NUEVA.items():
            if tipo in tipos:
                return nombre
    if campo == 'iban' and 'banco' not in tipos:
        return 'captura de la app del banco'
    return ORIGEN[campo]


CABECERA_RESPUESTAS = """# Respuestas · documentos de muestra

Lo que «Movimientos de personal» debe leer de cada caso de `demo/documentos/` (lo comprueba
`pruebas/pantalla-documentos.prueba.js`). Todos los datos son inventados y cada imagen lleva la marca
«MUESTRA · DOCUMENTO FICTICIO». Lo genera `herramientas/generar_documentos.py`: no se edita a mano.

Reglas que se ven en estos casos: el domicilio solo sale del reverso del documento de identidad (con pasaporte
queda vacío); el IBAN solo se lee del certificado del banco; el número de la Seguridad Social solo se acepta
junto a su palabra ancla y con su dígito de control; un documento caducado da aviso rojo. El permiso de
conducción da apellidos, nombre, nacimiento y DNI (no su caducidad, que es la del permiso); un resguardo de
extranjería reparte el nombre de izquierda a derecha y siempre queda en ámbar; con el certificado de la UE
tampoco se lee el domicilio; la tarjeta sanitaria no es un número de la Seguridad Social.

Los casos que llevan un PDF (`caso-8-…`) esperan a que la pantalla lea PDF: aún no están en el selector de
«Probar con documentos de demo».
"""


def _tipo_de_foto(foto):
    return f'pdf ({", ".join(foto.paginas)})' if foto.paginas else foto.tipo


def texto_respuestas(casos):
    partes = [CABECERA_RESPUESTAS]
    for caso in casos:
        valores = esperado(caso)
        tipos = {tipo for foto in caso.fotos for tipo in foto.tipos()}
        partes.append(f'## {caso.nombre}\n\n{caso.descripcion}\n')
        partes.append(
            _tabla(['Archivo', 'Tipo'], [[f'`{f.archivo}`', _tipo_de_foto(f)] for f in caso.fotos]) + '\n'
        )
        partes.append('Campos que debe rellenar:\n')
        filas = [[f'`{campo}`', valor, origen(campo, tipos)] for campo, valor in valores.items()]
        partes.append(_tabla(['Campo', 'Valor', 'De dónde'], filas) + '\n')
        vacios = [c for c in CAMPOS_LEIBLES if c not in valores] + list(CAMPOS_NO_LEIDOS)
        partes.append('No debe rellenar: ' + ', '.join(f'`{c}`' for c in vacios) + '.\n')
        if caso.ambar:
            partes.append('Debe quedar en ámbar: ' + ', '.join(f'`{c}`' for c in caso.ambar) + '.\n')
        if caso.avisos:
            partes.append(
                'Avisos que debe dar:\n\n' + '\n'.join(f'- {aviso}' for aviso in caso.avisos) + '\n'
            )
    return '\n'.join(partes)


# --- Salida -------------------------------------------------------------------------------------------


def _verificar(personas):
    """Las comprobaciones de la app (las de `identificadores.js` y `mrz.js`), aplicadas a lo generado."""
    for p in personas:
        assert dni_cuadra(p.documento), p.documento
        assert iban_cuadra(p.iban), p.iban
        assert nuss_cuadra(p.nuss.replace(' ', '')), p.nuss
        assert mrz.cuadra(_mrz_identidad(p)) and mrz.cuadra(_mrz_pasaporte(p))


CHUNKS_DE_IMAGEN = (b'IHDR', b'PLTE', b'IDAT', b'IEND')


def _solo_imagen(datos):
    """El PNG sin más bloques que los de la imagen (ni texto, ni metadatos, ni firmas añadidas al guardar)."""
    salida = datos[:8]
    posicion = 8
    while posicion < len(datos):
        largo, tipo = struct.unpack('>I4s', datos[posicion : posicion + 8])
        if tipo in CHUNKS_DE_IMAGEN:
            salida += datos[posicion : posicion + 12 + largo]
        posicion += 12 + largo
    return salida


def _datos_de_archivo(ruta):
    """El tipo y el base64 de una imagen (sin más bloques que los de la imagen) o de un PDF (tal cual)."""
    bytes_ = ruta.read_bytes()
    if ruta.suffix == '.pdf':
        return 'application/pdf', base64.b64encode(bytes_).decode('ascii')
    return 'image/png', base64.b64encode(_solo_imagen(bytes_)).decode('ascii')


def _texto_js(casos, rutas):
    lineas = [
        '/**',
        ' * Documentos de muestra para el botón «Probar con documentos de demo» (las mismas imágenes de',
        ' * demo/documentos/, en base64). GENERADO por herramientas/generar_documentos.py: no se edita.',
        ' */',
        '(function (raiz) {',
        "  'use strict';",
        '',
        '  raiz.App = raiz.App || {};',
        '  raiz.App.documentosDemo = Object.freeze([',
    ]
    for caso in casos:
        lineas += [
            '    {',
            f"      caso: '{caso.nombre}',",
            f"      descripcion: '{caso.descripcion}',",
            '      archivos: [',
        ]
        for foto in caso.fotos:
            tipo, datos = _datos_de_archivo(rutas[caso.nombre, foto.archivo])
            lineas += [
                '        {',
                f"          nombre: '{foto.archivo}',",
                '          datos:',
                f"            'data:{tipo};base64,{datos}',",
                '        },',
            ]
        lineas += ['      ],', '    },']
    lineas += ['  ]);', "})(typeof window !== 'undefined' ? window : globalThis);", '']
    return '\n'.join(lineas)


def _texto_casos(casos):
    """La lista de casos (sin imágenes): se carga con la página; las imágenes, solo al pedirlas."""
    lineas = [
        '/**',
        ' * Los casos de «Probar con documentos de demo» (sin las imágenes, que están en',
        ' * lib/demo/datos-demo-documentos.js y se cargan al pulsar el botón). GENERADO por',
        ' * herramientas/generar_documentos.py: no se edita.',
        ' */',
        '(function (raiz) {',
        "  'use strict';",
        '',
        '  raiz.App = raiz.App || {};',
        '  raiz.App.casosDemo = Object.freeze([',
    ]
    for caso in casos:
        lineas += [
            '    {',
            f"      caso: '{caso.nombre}',",
            f"      descripcion: '{caso.descripcion}',",
            '    },',
        ]
    lineas += ['  ]);', "})(typeof window !== 'undefined' ? window : globalThis);", '']
    return '\n'.join(lineas)


def _escribir_caso(caso, dibujos, rng, carpeta):
    """Dibuja las fotos (y el PDF) de un caso en su carpeta y devuelve las rutas de sus archivos."""
    carpeta.mkdir(parents=True, exist_ok=True)
    rutas = {}
    for foto in caso.fotos:
        ruta = carpeta / foto.archivo
        if foto.archivo.endswith('.pdf'):
            pdf_minimo.escribir(documentos_extra.paginas_del_pdf(caso.persona, dibujos), ruta)
        else:
            imagen = _fotografiar(dibujos[foto.dibujo or foto.tipo](caso.persona), foto, rng)
            dibujo.guardar(imagen, ruta)
        rutas[caso.nombre, foto.archivo] = ruta
    return rutas


def main():
    rng = random.Random(SEMILLA)
    personas = _personas(rng)
    nuevas = documentos_extra.personas_nuevas(rng_nuevo := documentos_extra.semilla())
    _verificar([*personas, *nuevas])
    casos_nuevos, dibujos_nuevos = documentos_extra.casos_nuevos(nuevas, rng_nuevo)
    casos = [*_casos(personas), *casos_nuevos]
    rutas = {}
    for caso in casos:
        generador, dibujos = (rng_nuevo, dibujos_nuevos | DIBUJOS) if caso in casos_nuevos else (rng, DIBUJOS)
        rutas |= _escribir_caso(caso, dibujos, generador, DESTINO / caso.nombre)
    (DESTINO / 'RESPUESTAS.md').write_text(texto_respuestas(casos), encoding='utf-8')
    DATOS_JS.parent.mkdir(parents=True, exist_ok=True)
    DATOS_JS.write_text(_texto_js(casos, rutas), encoding='utf-8')
    CASOS_JS.write_text(_texto_casos(casos), encoding='utf-8')
    print(f'{len(rutas)} archivos en {DESTINO} · {DATOS_JS.stat().st_size / 1e6:.1f} MB de JS')


if __name__ == '__main__':
    main()
