"""Copia al repositorio los archivos de pdf.js que necesita la lectura de PDF.

Instalación previa, fuera del repositorio (hace falta red solo para esto):
    npm install --prefix <carpeta> pdfjs-dist
Uso, desde la raíz del repositorio:
    python3 apps/movimientos-de-personal/herramientas/preparar_pdf.py <carpeta>/node_modules

pdf.js se publica como módulos ES (`.mjs`), que Chrome no carga desde `file://`. La librería se convierte en
un script normal (se quita el `export` final y se deja en `window.PdfJs`) y el worker se guarda como texto
dentro de un `.js` (sin su `export`, como un worker normal): la app lo convierte en `Blob` y lo arranca igual
que el del OCR. Un worker de módulo creado desde un Blob no arranca en una página abierta como archivo.
Solo se usa la versión «legacy» (la misma API, para navegadores algo más antiguos) y no se copian los datos
opcionales (fuentes estándar, CMaps y WebAssembly de JPEG 2000 y JBIG2).
"""

import json
import re
import shutil
import sys
from pathlib import Path

DESTINO = Path(__file__).resolve().parents[1] / 'app' / 'lib' / 'pdf'
CONSTRUCCION = Path('pdfjs-dist') / 'legacy' / 'build'
EXPORTACION = re.compile(r'export\s*\{([^}]*)\}\s*;?\s*$')
USOS_DE_META = {'pdf.min.mjs': 2, 'pdf.worker.min.mjs': 2}  # `import.meta.url`: Node y carga de WebAssembly
CABECERA = '/* %s de pdf.js (%s), sin cambios salvo lo dicho en LICENCIAS.md */\n'


def exportaciones(texto):
    """De `export{a as B,c}` a (texto sin esa línea, «B:a,c:c»)."""
    encontrada = EXPORTACION.search(texto)
    if not encontrada:
        raise SystemExit('Un módulo de pdf.js no acaba en un `export{...}`: la versión ha cambiado')
    pares = []
    for parte in encontrada.group(1).split(','):
        interno, _, publico = parte.strip().partition(' as ')
        pares.append(f'{publico or interno}:{interno}')
    return texto[: encontrada.start()], ','.join(pares)


def sin_meta(origen, direccion):
    """El módulo con `import.meta.url` cambiado por `direccion` (un script normal no tiene `import.meta`)."""
    texto = origen.read_text(encoding='utf-8')
    if texto.count('import.meta') != USOS_DE_META[origen.name]:
        raise SystemExit(f'{origen.name} usa `import.meta` de otra forma: la versión ha cambiado')
    return texto.replace('import.meta.url', direccion)


def biblioteca(origen, version):
    cuerpo, publicas = exportaciones(sin_meta(origen, '""'))
    return (
        CABECERA % ('biblioteca', version)
        + f"(function(){{'use strict';{cuerpo};window.PdfJs={{{publicas}}}}})();\n"
    )


def main(modulos):
    modulos = Path(modulos)
    paquete = modulos / 'pdfjs-dist'
    version = json.loads((paquete / 'package.json').read_text(encoding='utf-8'))['version']
    DESTINO.mkdir(parents=True, exist_ok=True)
    texto = biblioteca(modulos / CONSTRUCCION / 'pdf.min.mjs', version)
    (DESTINO / 'pdf.min.js').write_text(texto, encoding='utf-8')
    worker = sin_meta(modulos / CONSTRUCCION / 'pdf.worker.min.mjs', 'self.location.href')
    worker, _ = exportaciones(worker)
    worker = f'"use strict";{worker}'
    fuentes = (
        CABECERA % ('worker', version)
        + f'(window.PdfFuentes = window.PdfFuentes || {{}}).worker = {json.dumps(worker)};\n'
    )
    (DESTINO / 'pdf-worker.js').write_text(fuentes, encoding='utf-8')
    shutil.copy(paquete / 'LICENSE', DESTINO / 'LICENSE-pdfjs.txt')
    for archivo in sorted(DESTINO.iterdir()):
        print(f'{archivo.name}: {archivo.stat().st_size} bytes')


if __name__ == '__main__':
    main(sys.argv[1])
