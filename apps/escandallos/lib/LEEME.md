# lib/ · Librerías de terceros (copias locales)

Aquí van **solo** librerías descargadas una vez y guardadas en la carpeta. La app nunca las pide a Internet.

## Registro

| Archivo          | Librería                  | Versión | Licencia                        | Origen                                                 | SHA-256                                                          |
| ---------------- | ------------------------- | ------- | ------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- |
| xlsx.full.min.js | SheetJS Community Edition | 0.20.3  | Apache-2.0 (`xlsx-LICENSE.txt`) | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (`dist/xlsx.full.min.js`) | cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41 |

## SheetJS (leer y escribir Excel)

- Es la 0.20.3, la versión que distribuye SheetJS en su sitio oficial (npm se quedó en la 0.18.5). La app y sus pruebas se han pasado con esta versión.
- Se usa de dos maneras, con esta misma copia: **leer** el Excel de tarifas (hoja `BBDD`) y **escribir** el Excel de «Activació de producte» (dos hojas, solo texto). Se carga solo cuando hace falta (`modulos/xlsx-demanda.js`).
- Sin este archivo la app abre y funciona con `datos/tarifa.js`; solo falla la lectura del Excel de tarifas (mensaje en rojo) y «Genera l'Excel» de la activación. El Excel interno del generador se escribe con código propio (`modulos/xlsx-escritura.js`), porque SheetJS CE no escribe estilos.

## Reglas

1. Una librería solo entra si ahorra mucho trabajo y no hay alternativa razonable en JS propio.
2. Siempre la versión minificada estándar, sin plugins que carguen cosas.
3. Anotar versión, licencia y hash en la tabla.
4. Nada de librerías que necesiten Node, compilación o servidor para funcionar.
