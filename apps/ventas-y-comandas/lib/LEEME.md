# lib/ · Librerías de terceros (copias locales)

Aquí van **solo** librerías descargadas una vez y guardadas en la carpeta. La app nunca las pide a Internet.

## Registro

| Archivo | Librería | Versión | Licencia | Origen | SHA-256 |
|---|---|---|---|---|---|
| xlsx.full.min.js | SheetJS Community Edition | 0.20.3 | Apache-2.0 (`xlsx-LICENSE.txt`) | `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, fichero `dist/xlsx.full.min.js` | `cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41` |

## SheetJS (leer Excel)

- Solo para **leer** Excel (exportación de ventas, pedidos, guía de servir y hoja de cálculo anual). Los Excel que se
  exportan, los gráficos y el parche de la hoja anual se hacen con código propio (`modulos/xlsx-escritura.js`,
  `zip-minimo.js`, `xlsx-parche.js`), porque SheetJS Community no escribe estilos ni gráficos.
- Es la 0.20.3, la que distribuye SheetJS en su sitio oficial (npm se quedó en la 0.18.5). La app
  además limita el tamaño de lo que lee (`modulos/limites-reglas.js`) y solo abre los archivos que elige la persona.

## Reglas

1. Una librería solo entra si ahorra mucho trabajo y no hay alternativa razonable en JS propio.
2. Siempre la versión minificada estándar, sin plugins que carguen cosas.
3. Anotar versión, licencia y hash en la tabla.
4. Nada de librerías que necesiten Node, compilación o servidor para funcionar.
