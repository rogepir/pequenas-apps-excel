"""Dibujo de los documentos de muestra con Pillow: tarjetas, pasaporte, certificados y «fotos» de ellos.

Todo es evidentemente falso: marca de agua grande «MUESTRA · DOCUMENTO FICTICIO», silueta gris en lugar de
foto, colores lisos y títulos genéricos. No hay escudos, sellos ni diseños oficiales.
"""

import io

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

TARJETA = (1100, 694)
PASAPORTE = (1250, 880)
PAGINA = (1000, 1300)
CAPTURA = (720, 1400)
A4 = (1240, 1754)
MARCA = 'MUESTRA · DOCUMENTO FICTICIO'
NEGRO = (28, 30, 34)
GRIS = (92, 100, 108)
SILUETA = (150, 154, 160)
FONDO_SILUETA = (206, 209, 214)

# Si una no está en el sistema se prueba la siguiente; la última salida es la fuente por defecto de Pillow.
TIPOGRAFIAS = {
    'normal': ('DejaVuSans.ttf', 'LiberationSans-Regular.ttf', 'arial.ttf', 'Arial.ttf'),
    'negrita': ('DejaVuSans-Bold.ttf', 'LiberationSans-Bold.ttf', 'arialbd.ttf', 'Arial Bold.ttf'),
    'mono': ('LiberationMono-Regular.ttf', 'DejaVuSansMono.ttf', 'cour.ttf', 'Courier New.ttf'),
}


def fuente(tamano, estilo='normal'):
    for nombre in TIPOGRAFIAS[estilo]:
        try:
            return ImageFont.truetype(nombre, tamano)
        except OSError:
            continue
    return ImageFont.load_default(tamano)


def _texto(dibujo, posicion, texto, tamano, estilo='normal', color=NEGRO):
    dibujo.text(posicion, texto, font=fuente(tamano, estilo), fill=color)


def _marca_de_agua(imagen, al_borde=False):
    """Texto grande y muy claro: se ve a simple vista y casi no molesta a la lectura.

    En un documento con muchos datos (`al_borde`) va en vertical por el borde derecho, donde no hay texto;
    en una página, horizontal por el centro.
    """
    ancho, alto = imagen.size
    capa = Image.new('RGBA', imagen.size, (0, 0, 0, 0))
    if al_borde:
        largo = alto - 130
        tamano = int(100 * largo / fuente(100, 'negrita').getlength(MARCA))
        texto = Image.new('RGBA', (largo, int(tamano * 1.4)), (0, 0, 0, 0))
        ImageDraw.Draw(texto).text((0, 0), MARCA, font=fuente(tamano, 'negrita'), fill=(70, 70, 70, 70))
        capa.paste(texto.rotate(90, expand=True), (ancho - texto.height - 16, 100))
        return Image.alpha_composite(imagen.convert('RGBA'), capa).convert('RGB')
    tamano = 100
    medida = fuente(tamano, 'negrita').getlength(MARCA)
    tamano = int(tamano * 0.92 * ancho / medida)
    dibujo = ImageDraw.Draw(capa)
    caja = dibujo.textbbox((0, 0), MARCA, font=fuente(tamano, 'negrita'))
    posicion = ((ancho - caja[2] - caja[0]) // 2, (alto - caja[3] - caja[1]) // 2)
    dibujo.text(posicion, MARCA, font=fuente(tamano, 'negrita'), fill=(70, 70, 70, 44))
    return Image.alpha_composite(imagen.convert('RGBA'), capa).convert('RGB')


def _silueta(imagen, caja):
    """Cabeza y hombros grises en un recuadro: el lugar de la foto, sin foto."""
    izquierda, arriba, derecha, abajo = caja
    ancho, alto = derecha - izquierda, abajo - arriba
    recuadro = Image.new('RGB', (ancho, alto), FONDO_SILUETA)
    dibujo = ImageDraw.Draw(recuadro)
    cabeza = ancho // 5
    cima = alto // 5
    dibujo.ellipse((ancho // 2 - cabeza, cima, ancho // 2 + cabeza, cima + 2 * cabeza), fill=SILUETA)
    dibujo.ellipse((ancho // 6, cima + 2 * cabeza + 20, ancho - ancho // 6, alto + ancho // 2), fill=SILUETA)
    imagen.paste(recuadro, (izquierda, arriba))
    ImageDraw.Draw(imagen).rectangle(caja, outline=GRIS, width=2)


def _base(tamano, fondo, banda, titulo, al_borde=True):
    imagen = _marca_de_agua(Image.new('RGB', tamano, fondo), al_borde)
    dibujo = ImageDraw.Draw(imagen)
    dibujo.rectangle((0, 0, tamano[0], 86), fill=banda)
    _texto(dibujo, (36, 20), titulo, 38, 'negrita', (255, 255, 255))
    return imagen, dibujo


def _campos(dibujo, x, y, alto_fila, campos, tamano_valor=34):
    """Una etiqueta pequeña y, debajo, su valor: como en un documento de identidad."""
    for etiqueta, valor in campos:
        _texto(dibujo, (x, y), etiqueta, 21, 'normal', GRIS)
        _texto(dibujo, (x, y + 25), valor, tamano_valor, 'negrita')
        y += alto_fila


def _mrz(dibujo, x, y, lineas, tamano):
    alto = int(tamano * 1.5)
    dibujo.rectangle(
        (x - 20, y - 14, x + int(tamano * 0.6) * len(lineas[0]) + 20, y + alto * len(lineas) + 4),
        fill='white',
    )
    for numero, linea in enumerate(lineas):
        _texto(dibujo, (x, y + numero * alto), linea, tamano, 'mono')


def identidad_anverso(titulo, colores, campos):
    imagen, dibujo = _base(TARJETA, colores[0], colores[1], titulo)
    _silueta(imagen, (40, 120, 330, 470))
    _campos(dibujo, 370, 104, 80, campos)
    return imagen


def identidad_reverso(titulo, colores, campos, mrz):
    imagen, dibujo = _base(TARJETA, colores[0], colores[1], titulo)
    _campos(dibujo, 50, 104, 74, campos)
    _mrz(dibujo, 60, 440, mrz, 46)
    return imagen


def pasaporte(titulo, campos, mrz):
    imagen, dibujo = _base(PASAPORTE, (238, 232, 214), (92, 78, 40), titulo, al_borde=False)
    _silueta(imagen, (50, 120, 340, 460))
    _campos(dibujo, 400, 100, 62, campos, 30)
    _mrz(dibujo, 105, 668, mrz, 40)
    return imagen


def permiso(titulo, colores, lineas):
    """Un permiso de conducción: silueta y campos numerados, `('1.', 'VALOR')`, como en los de verdad."""
    imagen, dibujo = _base(TARJETA, colores[0], colores[1], titulo)
    _silueta(imagen, (40, 120, 330, 470))
    y = 112
    for numero, valor in lineas:
        _texto(dibujo, (370, y), numero, 30, 'normal', GRIS)
        _texto(dibujo, (452, y), valor, 34, 'negrita')
        y += 62
    return imagen


def captura_app(cabecera, tarjeta, movimientos):
    """Captura de pantalla de la app de un banco: cuentas, titular, IBAN, saldo y últimos movimientos.

    `tarjeta` son pares (etiqueta, valor) y el valor en monoespaciada si la etiqueta es «IBAN» o «BIC».
    """
    fondo, azul = (243, 245, 248), (36, 84, 138)
    imagen = Image.new('RGB', CAPTURA, fondo)
    dibujo = ImageDraw.Draw(imagen)
    dibujo.rectangle((0, 0, CAPTURA[0], 56), fill=(24, 30, 40))
    _texto(dibujo, (30, 12), '10:42', 26, 'negrita', (255, 255, 255))
    dibujo.rectangle((CAPTURA[0] - 90, 18, CAPTURA[0] - 30, 38), outline=(255, 255, 255), width=3)
    dibujo.rectangle((0, 56, CAPTURA[0], 150), fill=azul)
    _texto(dibujo, (30, 82), cabecera, 36, 'negrita', (255, 255, 255))
    _texto(dibujo, (30, 190), 'Mis cuentas', 44, 'negrita')
    caja_alto = 170 + 100 * len(tarjeta)
    dibujo.rounded_rectangle(
        (24, 262, CAPTURA[0] - 24, 262 + caja_alto), 22, fill='white', outline=(205, 210, 218), width=2
    )
    _texto(dibujo, (54, 286), 'Cuenta corriente', 32, 'negrita', azul)
    y = 346
    for etiqueta, valor in tarjeta:
        _texto(dibujo, (54, y), etiqueta, 22, 'normal', GRIS)
        estilo, tamano = ('mono', 30) if etiqueta in ('IBAN', 'BIC') else ('negrita', 27)
        _texto(dibujo, (54, y + 28), valor, tamano, estilo)
        y += 100
    dibujo.rounded_rectangle((54, y + 6, 54 + 240, y + 62), 28, outline=azul, width=3)
    _texto(dibujo, (92, y + 18), 'Copiar IBAN', 28, 'negrita', azul)
    y = 262 + caja_alto + 50
    _texto(dibujo, (30, y), 'Últimos movimientos', 36, 'negrita')
    y += 64
    for concepto, importe in movimientos:
        _texto(dibujo, (30, y), concepto, 28)
        _texto(dibujo, (CAPTURA[0] - 30 - fuente(28).getlength(importe), y), importe, 28, 'normal', GRIS)
        dibujo.line((30, y + 46, CAPTURA[0] - 30, y + 46), fill=(220, 224, 230), width=2)
        y += 66
    dibujo.rectangle((0, CAPTURA[1] - 90, CAPTURA[0], CAPTURA[1]), fill='white')
    for indice, etiqueta in enumerate(('Inicio', 'Cuentas', 'Pagos', 'Más')):
        _texto(dibujo, (50 + indice * 165, CAPTURA[1] - 60), etiqueta, 26, 'normal', GRIS)
    return _marca_de_agua(imagen)


def a_pagina_a4(imagen):
    """La página sobre un folio blanco de A4 a 150 puntos por pulgada, como la que saldría de un escáner."""
    folio = Image.new('RGB', A4, 'white')
    folio.paste(imagen, ((A4[0] - imagen.width) // 2, 70))
    return folio


def _parrafo(dibujo, y, texto, tamano, estilo='normal', margen=70):
    """Escribe un texto ajustado al ancho de la página y devuelve la `y` donde sigue."""
    tipo = fuente(tamano, estilo)
    linea = ''
    for palabra in texto.split():
        prueba = f'{linea} {palabra}'.strip()
        if tipo.getlength(prueba) > PAGINA[0] - 2 * margen:
            dibujo.text((margen, y), linea, font=tipo, fill=NEGRO)
            y += int(tamano * 1.45)
            linea = palabra
        else:
            linea = prueba
    dibujo.text((margen, y), linea, font=tipo, fill=NEGRO)
    return y + int(tamano * 1.45)


def _fila_en_columnas(dibujo, y, columnas, tamano, estilo, margen=70):
    izquierda, derecha = columnas
    tipo = fuente(tamano, estilo)
    dibujo.text((margen, y), izquierda, font=tipo, fill=NEGRO)
    dibujo.text((PAGINA[0] - margen - tipo.getlength(derecha), y), derecha, font=tipo, fill=NEGRO)
    return y + int(tamano * 1.6)


def pagina(titulo, subtitulo, bloques):
    """Un certificado o una resolución: título, aviso de muestra y bloques de texto.

    Cada bloque es (tamaño, estilo, texto) y una línea en blanco es (tamaño, estilo, ''). Un texto con una
    tabulación («concepto\timporte») se dibuja en dos columnas, la segunda pegada al margen derecho.
    """
    imagen, dibujo = _base(PAGINA, (252, 252, 250), (60, 90, 120), subtitulo, al_borde=False)
    y = _parrafo(dibujo, 120, titulo, 38, 'negrita')
    y = _parrafo(dibujo, y, '(Documento inventado para demostrar la app: no tiene validez.)', 26)
    y += 30
    for tamano, estilo, texto in bloques:
        if '\t' in texto:
            y = _fila_en_columnas(dibujo, y, texto.split('\t'), tamano, estilo)
        else:
            y = _parrafo(dibujo, y, texto, tamano, estilo) if texto else y + tamano
    return imagen


# --- «Fotos» de los documentos ----------------------------------------------------------------------


def _ruido(rng, tamano, intensidad, grano):
    """Granulado reproducible (semilla de `rng`): ±intensidad niveles de gris, en motas de `grano` píxeles."""
    pequeno = (max(1, tamano[0] // grano), max(1, tamano[1] // grano))
    bruto = Image.frombytes('L', pequeno, rng.randbytes(pequeno[0] * pequeno[1]))
    bruto = bruto.resize(tamano, Image.Resampling.BICUBIC)
    return bruto.point(lambda valor: 128 + (valor - 128) * intensidad // 128).convert('RGB')


def _sumar_ruido(imagen, rng, intensidad, grano):
    return ImageChops.add(imagen, _ruido(rng, imagen.size, intensidad, grano), 1, -128)


def sobre_la_mesa(documento, rng, grados):
    """El documento sobre una mesa, con sombra y girado `grados` (positivo = contra el reloj)."""
    margen = 60
    ancho, alto = documento.size
    mesa = Image.new('RGB', (ancho + 2 * margen, alto + 2 * margen), (112, 96, 80))
    mesa = _sumar_ruido(mesa, rng, 14, 8)
    sombra = Image.new('L', mesa.size, 0)
    ImageDraw.Draw(sombra).rectangle(
        (margen + 10, margen + 14, margen + ancho + 10, margen + alto + 14), fill=150
    )
    sombra = sombra.filter(ImageFilter.GaussianBlur(14))
    mesa = Image.composite(Image.new('RGB', mesa.size, (30, 26, 22)), mesa, sombra)
    mesa.paste(documento, (margen, margen))
    return mesa.rotate(grados, expand=True, resample=Image.Resampling.BICUBIC, fillcolor=(112, 96, 80))


def del_reves(imagen):
    return imagen.rotate(180, expand=True)


def oscura(imagen, rng, factor=0.42):
    """Foto con poca luz: menos brillo, una esquina más oscura que otra y grano."""
    tenue = ImageEnhance.Brightness(imagen).enhance(factor)
    luz = Image.radial_gradient('L').resize(imagen.size).point(lambda valor: 255 - valor * 2 // 3)
    tenue = Image.composite(tenue, Image.new('RGB', imagen.size, (8, 8, 10)), luz)
    return _sumar_ruido(tenue, rng, 12, 3)


def comprimir_movil(imagen, ancho_maximo=820, calidad=34):
    """Foto reducida y comprimida en JPEG como la de mensajería (se guarda en PNG, sin metadatos)."""
    reducida = imagen.copy()
    reducida.thumbnail((ancho_maximo, ancho_maximo), Image.Resampling.LANCZOS)
    memoria = io.BytesIO()
    reducida.save(memoria, 'JPEG', quality=calidad)
    return Image.open(io.BytesIO(memoria.getvalue())).convert('RGB')


def guardar(imagen, ruta):
    imagen.save(ruta, 'PNG', optimize=True)
