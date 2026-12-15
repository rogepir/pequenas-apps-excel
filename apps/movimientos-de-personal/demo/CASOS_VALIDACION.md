# Casos de validación · Movimientos de personal

Casos para probar las reglas M-02 a M-07. Todos los números son **ficticios**: los DNI empiezan
por 0000, el banco del IBAN (9999) es inventado y el resto se genera con el algoritmo real para
que cuadren (`herramientas/generar_demo.py`; no se escriben a mano).

- **Resultado esperado**: `válido` (semáforo verde), `a revisar` (ámbar: el dato no pasa su
  comprobación) o `vacío` (rojo: requerido sin rellenar). Caducidad del documento tiene sus
  propios estados.
- **Fecha de referencia** para caducidades: 16/03/2026. «Caduca pronto» = quedan
  entre 0 y 30 días.
- Las entradas «con ruido» (minúsculas, espacios, guiones, barras) son válidas: la app las normaliza.

## DNI y NIE (M-02)

| Entrada       | Esperado  | Detalle                                   |
| ------------- | --------- | ----------------------------------------- |
| `00001234S`   | válido    | DNI: 8 cifras y letra correcta            |
| `0000 1234-s` | válido    | Se normaliza a 00001234S                  |
| `X0000567S`   | válido    | NIE con X (cuenta como 0)                 |
| `x0000567s`   | válido    | Se normaliza a X0000567S                  |
| `Y0000890F`   | válido    | NIE con Y (cuenta como 1)                 |
| `Z0000321G`   | válido    | NIE con Z (cuenta como 2)                 |
| `00001234Q`   | a revisar | La letra no corresponde                   |
| `X0000567Q`   | a revisar | NIE con la letra mal                      |
| `0001234S`    | a revisar | Solo 7 cifras                             |
| `100001234S`  | a revisar | 9 cifras                                  |
| `00001234`    | a revisar | Falta la letra                            |
| `A0001234S`   | a revisar | Empieza por una letra que no es X, Y ni Z |
| `(vacío)`     | vacío     | Campo requerido sin rellenar              |

## IBAN (M-03)

| Entrada                         | Esperado  | Detalle                                                        |
| ------------------------------- | --------- | -------------------------------------------------------------- |
| `ES8899990001461234567890`      | válido    | Se muestra en grupos de 4: ES88 9999 0001 4612 3456 7890       |
| `es88 9999 0001 4612 3456 7890` | válido    | Minúsculas y espacios: se normaliza a ES8899990001461234567890 |
| `ES8899990001461234567891`      | a revisar | Última cifra cambiada                                          |
| `ES8899990001641234567890`      | a revisar | Dos cifras contiguas intercambiadas                            |
| `ES889999000146123456789`       | a revisar | Falta una cifra                                                |
| `ES889999O001461234567890`      | a revisar | Una letra O en lugar de una cifra                              |
| `ES0099990001461234567890`      | a revisar | Dígitos de control 00                                          |
| `(vacío)`                       | vacío     | Campo requerido sin rellenar                                   |

## Número de la Seguridad Social (M-04)

| Entrada          | Esperado  | Detalle                                                               |
| ---------------- | --------- | --------------------------------------------------------------------- |
| `280000012320`   | válido    | Número menor de 10.000.000: control = (provincia·10⁷ + número) mod 97 |
| `081234567869`   | válido    | Número desde 10.000.000: control = (provincia·10⁸ + número) mod 97    |
| `410999999987`   | válido    | Frontera: último número que usa 10⁷                                   |
| `411000000002`   | válido    | Frontera: primer número que usa 10⁸                                   |
| `010000432132`   | válido    | Provincia 01 (primera)                                                |
| `530000432107`   | válido    | Provincia 53 (última)                                                 |
| `660000432125`   | válido    | Provincia 66                                                          |
| `28/00000123/20` | válido    | Con barras: se normaliza a 280000012320                               |
| `28 00000123 20` | válido    | Con espacios: se normaliza a 280000012320                             |
| `280000012321`   | a revisar | Control mal                                                           |
| `280000012363`   | a revisar | Control con 10⁸ siendo menor de 10⁷                                   |
| `081234567829`   | a revisar | Control con 10⁷ siendo mayor de 10⁷                                   |
| `000000012326`   | a revisar | Provincia 00 no existe                                                |
| `540000012356`   | a revisar | Provincia 54 fuera de 01–53 y 66                                      |
| `650000012319`   | a revisar | Provincia 65 fuera de 01–53 y 66                                      |
| `28000001232`    | a revisar | 11 cifras                                                             |
| `2800000123200`  | a revisar | 13 cifras                                                             |
| `28000A012320`   | a revisar | Contiene una letra                                                    |
| `(vacío)`        | vacío     | Campo requerido sin rellenar                                          |

## Caducidad del documento (M-05)

| Entrada      | Esperado        | Detalle                                    |
| ------------ | --------------- | ------------------------------------------ |
| `16/03/2027` | vigente         | Caduca dentro de un año                    |
| `16/04/2026` | vigente         | Frontera: quedan 31 días                   |
| `15/04/2026` | caduca pronto   | Frontera: quedan 30 días                   |
| `17/03/2026` | caduca pronto   | Queda 1 día                                |
| `16/03/2026` | caduca pronto   | Caduca hoy (0 días)                        |
| `15/03/2026` | caducado        | Caducó ayer                                |
| `01/01/9999` | permanente      | Fecha centinela de documento sin caducidad |
| `29/02/2028` | vigente         | Año bisiesto: la fecha existe              |
| `29/02/2027` | fecha imposible | Ese año no es bisiesto                     |
| `31/04/2026` | fecha imposible | Abril tiene 30 días                        |
| `00/01/2026` | fecha imposible | Día 0                                      |
| `(vacío)`    | vacío           | Campo requerido sin rellenar               |

## Código postal y provincia (M-06)

| Entrada             | Esperado  | Detalle                                             |
| ------------------- | --------- | --------------------------------------------------- |
| `28001 · Madrid`    | válido    | Se guarda como número 28001 con formato 00000       |
| `01001 · Álava`     | válido    | Se guarda como número 1001 con formato 00000        |
| `52001 · Melilla`   | válido    | Provincia 52 (última)                               |
| `28001 · Barcelona` | a revisar | Los dos primeros dígitos (28) son de otra provincia |
| `00123 · Madrid`    | a revisar | Provincia 00 no existe                              |
| `53000 · Madrid`    | a revisar | Provincia 53 no existe                              |
| `2800 · Madrid`     | a revisar | Solo 4 cifras                                       |
| `280011 · Madrid`   | a revisar | 6 cifras                                            |
| `28O01 · Madrid`    | a revisar | Contiene una letra O                                |
| `(vacío) · Madrid`  | vacío     | Campo requerido sin rellenar                        |

## Formato de fecha (M-07)

| Entrada      | Esperado  | Detalle                                         |
| ------------ | --------- | ----------------------------------------------- |
| `05/03/2026` | válido    | dd/mm/aaaa                                      |
| `05-03-2026` | válido    | dd-mm-aaaa                                      |
| `05.03.2026` | válido    | dd.mm.aaaa                                      |
| `5/3/2026`   | válido    | Día y mes de una cifra                          |
| `05/03-2026` | a revisar | Separadores mezclados                           |
| `2026-03-05` | a revisar | Año primero: no es ninguno de los tres formatos |
| `05/03/26`   | a revisar | Año de 2 cifras                                 |
| `(vacío)`    | vacío     | Campo requerido sin rellenar                    |

## Fin igual o posterior al inicio (M-07)

| Entrada                              | Esperado  | Detalle                   |
| ------------------------------------ | --------- | ------------------------- |
| `inicio 01/03/2026 · fin 01/03/2026` | válido    | Fin igual al inicio       |
| `inicio 01/03/2026 · fin 28/02/2026` | a revisar | Fin anterior al inicio    |
| `inicio 01/03/2026 · fin vacío`      | válido    | Contrato sin fecha de fin |

## Edad mínima de 16 años en la fecha de inicio (M-07)

| Entrada                                     | Esperado  | Detalle                               |
| ------------------------------------------- | --------- | ------------------------------------- |
| `nacimiento 16/03/2010 · inicio 16/03/2026` | válido    | Cumple 16 años justo el día de inicio |
| `nacimiento 17/03/2010 · inicio 16/03/2026` | a revisar | Le falta 1 día para los 16            |
| `nacimiento 29/02/2008 · inicio 29/02/2024` | válido    | Nacido en bisiesto: 16 años cumplidos |
| `nacimiento 29/02/2008 · inicio 28/02/2024` | a revisar | Nacido en bisiesto: 1 día antes       |
| `nacimiento 01/07/1990 · inicio 16/03/2026` | válido    | Adulto                                |
