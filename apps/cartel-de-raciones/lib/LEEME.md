# lib/ · Librerías de terceros (copias locales)

Aquí van **solo** librerías descargadas una vez y guardadas en la carpeta. La app nunca las pide a Internet.

## Registro (una fila por archivo)

| Archivo | Librería | Versión | Licencia | Origen | SHA-256 |
|---|---|---|---|---|---|
| xlsx.full.min.js | SheetJS Community Edition | 0.20.3 | Apache-2.0 (`xlsx-LICENSE.txt`) | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, `dist/xlsx.full.min.js` | cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41 |
| poppins/Poppins-Regular.woff | Poppins Regular (tipografía del cartel) | 5.3.1 (`@fontsource/poppins`, subconjunto latino, peso 400) | SIL OFL 1.1 (`poppins/OFL.txt`) | paquete npm `@fontsource/poppins`, `files/poppins-latin-400-normal.woff` | 6076b418803564833cde2aece96c51b29927ab0a98dfbe727774d1a6c6e6c445 |
| poppins/Poppins-Medium.woff | Poppins Medium | 5.3.1 (peso 500) | SIL OFL 1.1 | `files/poppins-latin-500-normal.woff` | abdc91ec7e4438b1e1d7f808d388614789d69037059b74a9d6166d00eb9b8b04 |
| poppins/Poppins-SemiBold.woff | Poppins SemiBold | 5.3.1 (peso 600) | SIL OFL 1.1 | `files/poppins-latin-600-normal.woff` | 55fffef7b100460605349fa5215eb7dcd6e558e195d08e43eddc64c4b27d43b3 |
| poppins/Poppins-Bold.woff | Poppins Bold | 5.3.1 (peso 700) | SIL OFL 1.1 | `files/poppins-latin-700-normal.woff` | 927ba66258ea405f06205be694080f1126d186633c3c69cb839cfd0cfc5ee8ff |

## SheetJS (leer Excel)

- Archivo: `dist/xlsx.full.min.js` del paquete `xlsx-0.20.3.tgz` de SheetJS, guardado aquí con ese nombre.
- Es la 0.20.3, la que distribuye SheetJS en su sitio oficial (npm se quedó en la 0.18.5). Se usa para leer un Excel pequeño que elige la propia persona, en su ordenador.
- Esta app la carga solo cuando se elige un Excel de rotación (`modulos/xlsx-demanda.js`). Sin este archivo no se puede leer la rotación (la app lo avisa en rojo); el resto funciona.

## Reglas

1. Una librería solo entra si ahorra mucho trabajo y no hay alternativa razonable en JS propio.
2. Siempre la versión minificada estándar, sin plugins que carguen cosas.
3. Anotar versión, licencia y hash en la tabla.
4. Nada de librerías que necesiten Node, compilación o servidor para funcionar.
