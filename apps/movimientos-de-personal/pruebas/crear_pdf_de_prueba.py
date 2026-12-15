"""Crea un PDF de prueba con una página por imagen (para pantalla-pdf.prueba.js; no toca `demo/`).

Uso: python3 crear_pdf_de_prueba.py <salida.pdf> <imagen> [<imagen> ...] [--paginas N]
Con `--paginas N` se repite la lista de imágenes hasta tener N páginas. Pillow guarda las fotos como JPEG
dentro del PDF, igual que un móvil o un escáner.
"""

import sys
from pathlib import Path

from PIL import Image


def paginas_de(rutas, cuantas):
    cuantas = cuantas or len(rutas)
    return [Image.open(rutas[i % len(rutas)]).convert('RGB') for i in range(cuantas)]


def main(argumentos):
    salida, *resto = argumentos
    cuantas = 0
    if '--paginas' in resto:
        posicion = resto.index('--paginas')
        cuantas = int(resto[posicion + 1])
        del resto[posicion : posicion + 2]
    paginas = paginas_de([Path(ruta) for ruta in resto], cuantas)
    paginas[0].save(salida, 'PDF', save_all=True, append_images=paginas[1:], resolution=150.0)


if __name__ == '__main__':
    main(sys.argv[1:])
