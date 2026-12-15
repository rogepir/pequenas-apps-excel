"""Copia al repositorio los archivos de tesseract.js que necesita la lectura de documentos.

Instalación previa, fuera del repositorio (hace falta red solo para esto):
    npm install --prefix <carpeta> tesseract.js @tesseract.js-data/spa
Uso, desde la raíz del repositorio:
    python3 apps/movimientos-de-personal/herramientas/preparar_ocr.py <carpeta>/node_modules

Desde `file://` el navegador no deja cargar un worker ni un .wasm con `fetch` ni con `importScripts`. Por
eso el worker, el núcleo (con el WASM ya incrustado) y el idioma se guardan como texto dentro de archivos .js
normales: la app los carga con <script>, los convierte en `Blob` y se los da al motor. Así funciona con
doble clic y, igual, con un servidor local.
"""

import base64
import json
import shutil
import sys
from pathlib import Path

DESTINO = Path(__file__).resolve().parents[1] / 'app' / 'lib' / 'ocr'
NUCLEO = 'tesseract-core-simd-lstm.wasm.js'
IDIOMA = 'spa'
VERSION_DATOS = '4.0.0_best_int'  # tessdata_best con enteros: solo LSTM, el más ligero y de más calidad

CABECERA = (
    '/* %s (%s). Texto de un archivo original, sin cambios, guardado como cadena: ver LICENCIAS.md */\n'
)
PARTE = '(window.OcrFuentes = window.OcrFuentes || {}).%s = %s;\n'


def escribir(nombre, descripcion, parte, contenido):
    texto = CABECERA % (descripcion, nombre) + PARTE % (parte, contenido)
    (DESTINO / nombre).write_text(texto, encoding='utf-8')
    print(f'{nombre}: {len(texto) / 1e6:.2f} MB')


def main(modulos):
    modulos = Path(modulos)
    DESTINO.mkdir(parents=True, exist_ok=True)
    motor = modulos / 'tesseract.js'
    shutil.copy(motor / 'dist' / 'tesseract.min.js', DESTINO / 'tesseract.min.js')
    shutil.copy(modulos / 'tesseract.js-core' / 'LICENSE', DESTINO / 'LICENSE-tesseract.txt')
    leer = lambda ruta: json.dumps((modulos / ruta).read_text(encoding='utf-8'))  # noqa: E731
    escribir('ocr-worker.js', 'worker de tesseract.js 7', 'worker', leer('tesseract.js/dist/worker.min.js'))
    escribir('ocr-nucleo.js', 'núcleo tesseract.js-core 7', 'nucleo', leer(f'tesseract.js-core/{NUCLEO}'))
    datos = (
        modulos / '@tesseract.js-data' / IDIOMA / VERSION_DATOS / f'{IDIOMA}.traineddata.gz'
    ).read_bytes()
    base64_idioma = json.dumps(base64.b64encode(datos).decode('ascii'))
    escribir(
        f'ocr-idioma-{IDIOMA}.js', f'datos de idioma «{IDIOMA}» en base64 (gzip)', 'idioma', base64_idioma
    )


if __name__ == '__main__':
    main(sys.argv[1])
