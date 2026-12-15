# Genera los iconos provisionales de la app (un plato sobre fondo terracota) sin librerías externas.
# Uso: python script/hacer_iconos.py   -> app/public/icon-192.png y icon-512.png
import struct
import zlib
from pathlib import Path

TERRACOTA, BLANCO = (168, 67, 31), (255, 255, 255)
DESTINO = Path(__file__).resolve().parent.parent / 'app' / 'public'


def png(n):
    c = n / 2
    filas = []
    for y in range(n):
        fila = bytearray([0])  # filtro 0 de PNG
        for x in range(n):
            d = ((x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2) ** 0.5 / n
            # contenido dentro del 60% central, para que valga como icono "maskable"
            fila += bytes(BLANCO if (0.20 <= d <= 0.27 or d <= 0.11) else TERRACOTA)
        filas.append(bytes(fila))

    def trozo(t, datos):
        cuerpo = t + datos
        return struct.pack('>I', len(datos)) + cuerpo + struct.pack('>I', zlib.crc32(cuerpo))

    cabecera = struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)
    return (
        b'\x89PNG\r\n\x1a\n'
        + trozo(b'IHDR', cabecera)
        + trozo(b'IDAT', zlib.compress(b''.join(filas), 9))
        + trozo(b'IEND', b'')
    )


DESTINO.mkdir(parents=True, exist_ok=True)
for n in (192, 512):
    (DESTINO / f'icon-{n}.png').write_bytes(png(n))
    print(f'icon-{n}.png')
