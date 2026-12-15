"""Escribe un PDF de páginas escaneadas (una imagen por página) sin dependencias ni metadatos.

Pillow también guarda PDF, pero deja una marca de fecha y de programa en el archivo y el resultado cambia
en cada ejecución. Aquí cada página es una imagen RGB comprimida con zlib y el archivo es siempre el mismo.
"""

import zlib

PUNTOS_POR_PULGADA = 72


def _objeto(numero, contenido):
    return f'{numero} 0 obj\n'.encode('ascii') + contenido + b'\nendobj\n'


def _flujo(diccionario, datos):
    return f'<< {diccionario} /Length {len(datos)} >>\nstream\n'.encode('ascii') + datos + b'\nendstream'


def escribir(paginas, ruta, resolucion=150):
    """Guarda `paginas` (imágenes de Pillow) en `ruta`; cada una ocupa una página del tamaño de su imagen."""
    objetos = []  # (número, contenido); 1 = catálogo, 2 = lista de páginas, luego 3 por página
    referencias = []
    for indice, imagen in enumerate(paginas):
        imagen = imagen.convert('RGB')
        ancho, alto = imagen.size
        base = 3 + indice * 3
        referencias.append(f'{base} 0 R')
        ancho_pt, alto_pt = (lado * PUNTOS_POR_PULGADA / resolucion for lado in (ancho, alto))
        dibujo = f'q {ancho_pt:.2f} 0 0 {alto_pt:.2f} 0 0 cm /Im0 Do Q'.encode('ascii')
        objetos += [
            (
                base,
                f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {ancho_pt:.2f} {alto_pt:.2f}] '
                f'/Resources << /XObject << /Im0 {base + 1} 0 R >> >> '
                f'/Contents {base + 2} 0 R >>'.encode('ascii'),
            ),
            (
                base + 1,
                _flujo(
                    f'/Type /XObject /Subtype /Image /Width {ancho} /Height {alto} '
                    '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode',
                    zlib.compress(imagen.tobytes(), 9),
                ),
            ),
            (base + 2, _flujo('', dibujo)),
        ]
    objetos = [
        (1, b'<< /Type /Catalog /Pages 2 0 R >>'),
        (2, f'<< /Type /Pages /Count {len(paginas)} /Kids [{" ".join(referencias)}] >>'.encode('ascii')),
        *objetos,
    ]
    salida = bytearray(b'%PDF-1.4\n')
    posiciones = {}
    for numero, contenido in objetos:
        posiciones[numero] = len(salida)
        salida += _objeto(numero, contenido)
    inicio_tabla = len(salida)
    salida += f'xref\n0 {len(objetos) + 1}\n0000000000 65535 f \n'.encode('ascii')
    for numero, _ in objetos:
        salida += f'{posiciones[numero]:010d} 00000 n \n'.encode('ascii')
    cola = f'trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\nstartxref\n{inicio_tabla}\n%%EOF\n'
    salida += cola.encode('ascii')
    ruta.write_bytes(bytes(salida))
