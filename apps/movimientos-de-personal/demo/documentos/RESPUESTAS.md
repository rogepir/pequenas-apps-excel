# Respuestas · documentos de muestra

Lo que «Movimientos de personal» debe leer de cada caso de `demo/documentos/` (lo comprueba
`pruebas/pantalla-documentos.prueba.js`). Todos los datos son inventados y cada imagen lleva la marca
«MUESTRA · DOCUMENTO FICTICIO». Lo genera `herramientas/generar_documentos.py`: no se edita a mano.

Reglas que se ven en estos casos: el domicilio solo sale del reverso del documento de identidad (con pasaporte
queda vacío); el IBAN solo se lee del certificado del banco; el número de la Seguridad Social solo se acepta
junto a su palabra ancla y con su dígito de control; un documento caducado da aviso rojo. El permiso de
conducción da apellidos, nombre, nacimiento y DNI (no su caducidad, que es la del permiso); un resguardo de
extranjería reparte el nombre de izquierda a derecha y siempre queda en ámbar; con el certificado de la UE
tampoco se lee el domicilio; la tarjeta sanitaria no es un número de la Seguridad Social.

Los casos que llevan un PDF (`caso-8-…`) esperan a que la pantalla lea PDF: aún no están en el selector de
«Probar con documentos de demo».

## caso-1-limpio

DNI, fotos limpias (como un escaneo).

| Archivo                 | Tipo              |
| ----------------------- | ----------------- |
| `identidad-anverso.png` | identidad-anverso |
| `identidad-reverso.png` | identidad-reverso |
| `banco.png`             | banco             |
| `seguridad-social.png`  | seguridad-social  |

Campos que debe rellenar:

| Campo          | Valor                               | De dónde                                |
| -------------- | ----------------------------------- | --------------------------------------- |
| `apellidos`    | Valderriel Ostrama                  | identidad o pasaporte                   |
| `nombre`       | Elvirana                            | identidad o pasaporte                   |
| `dni`          | 00002951F                           | identidad (o nº personal del pasaporte) |
| `caducidad`    | 22/07/2031                          | identidad o pasaporte                   |
| `nacimiento`   | 14/03/1991                          | identidad o pasaporte                   |
| `sexo`         | Mujer                               | identidad o pasaporte                   |
| `nacionalidad` | Española                            | identidad o pasaporte                   |
| `domicilio`    | Calle de la Prueba 12, piso tercero | reverso                                 |
| `cp`           | 28912                               | reverso                                 |
| `poblacion`    | Villademo del Valle                 | reverso                                 |
| `provincia`    | Madrid                              | reverso                                 |
| `nuss`         | 15 00005706 56                      | seguridad social                        |
| `iban`         | ES43 9999 0001 4199 8698 7973       | banco                                   |

No debe rellenar: `estadoCivil`, `estudios`, `telefono`, `correo`.

## caso-2-torcido

Tarjeta de residencia con NIE, fotos sobre una mesa giradas entre 7° y 12°.

| Archivo                 | Tipo              |
| ----------------------- | ----------------- |
| `identidad-anverso.png` | identidad-anverso |
| `identidad-reverso.png` | identidad-reverso |
| `banco.png`             | banco             |
| `seguridad-social.png`  | seguridad-social  |

Campos que debe rellenar:

| Campo          | Valor                              | De dónde                                |
| -------------- | ---------------------------------- | --------------------------------------- |
| `apellidos`    | Brandello Taverna                  | identidad o pasaporte                   |
| `nombre`       | Osmundo                            | identidad o pasaporte                   |
| `dni`          | Y0006234S                          | identidad (o nº personal del pasaporte) |
| `caducidad`    | 10/02/2030                         | identidad o pasaporte                   |
| `nacimiento`   | 02/11/1988                         | identidad o pasaporte                   |
| `sexo`         | Hombre                             | identidad o pasaporte                   |
| `nacionalidad` | Argentina                          | identidad o pasaporte                   |
| `domicilio`    | Avenida del Ensayo 7, piso primero | reverso                                 |
| `cp`           | 46934                              | reverso                                 |
| `poblacion`    | Campollano                         | reverso                                 |
| `provincia`    | Valencia                           | reverso                                 |
| `nuss`         | 53 00002250 70                     | seguridad social                        |
| `iban`         | ES85 9999 0001 4017 0753 6455      | banco                                   |

No debe rellenar: `estadoCivil`, `estudios`, `telefono`, `correo`.

## caso-3-reves

DNI con el anverso y el certificado del banco del revés (180°).

| Archivo                 | Tipo              |
| ----------------------- | ----------------- |
| `identidad-anverso.png` | identidad-anverso |
| `identidad-reverso.png` | identidad-reverso |
| `banco.png`             | banco             |
| `seguridad-social.png`  | seguridad-social  |

Campos que debe rellenar:

| Campo          | Valor                         | De dónde                                |
| -------------- | ----------------------------- | --------------------------------------- |
| `apellidos`    | Tormenil Sagúntez             | identidad o pasaporte                   |
| `nombre`       | Ivandro                       | identidad o pasaporte                   |
| `dni`          | 00009233X                     | identidad (o nº personal del pasaporte) |
| `caducidad`    | 05/12/2030                    | identidad o pasaporte                   |
| `nacimiento`   | 30/08/1979                    | identidad o pasaporte                   |
| `sexo`         | Hombre                        | identidad o pasaporte                   |
| `nacionalidad` | Española                      | identidad o pasaporte                   |
| `domicilio`    | Plaza del Simulacro 3, bajo   | reverso                                 |
| `cp`           | 41905                         | reverso                                 |
| `poblacion`    | Rioprueba                     | reverso                                 |
| `provincia`    | Sevilla                       | reverso                                 |
| `nuss`         | 47 00008554 01                | seguridad social                        |
| `iban`         | ES70 9999 0001 4651 8844 7294 | banco                                   |

No debe rellenar: `estadoCivil`, `estudios`, `telefono`, `correo`.

## caso-4-oscuro-comprimido

Pasaporte oscuro y certificados muy comprimidos, como los que se mandan desde el móvil.

| Archivo                | Tipo             |
| ---------------------- | ---------------- |
| `pasaporte.png`        | pasaporte        |
| `banco.png`            | banco            |
| `seguridad-social.png` | seguridad-social |

Campos que debe rellenar:

| Campo          | Valor                         | De dónde                                |
| -------------- | ----------------------------- | --------------------------------------- |
| `apellidos`    | Quintelaro Perdomera          | identidad o pasaporte                   |
| `nombre`       | Calistena                     | identidad o pasaporte                   |
| `dni`          | 00009385R                     | identidad (o nº personal del pasaporte) |
| `caducidad`    | 18/01/2033                    | identidad o pasaporte                   |
| `nacimiento`   | 27/05/1995                    | identidad o pasaporte                   |
| `sexo`         | Mujer                         | identidad o pasaporte                   |
| `nacionalidad` | Española                      | identidad o pasaporte                   |
| `nuss`         | 28 00007880 17                | seguridad social                        |
| `iban`         | ES81 9999 0001 4416 9871 6897 | banco                                   |

No debe rellenar: `domicilio`, `cp`, `poblacion`, `provincia`, `estadoCivil`, `estudios`, `telefono`, `correo`.

## caso-5-pasaporte-caducado

Pasaporte caducado: la app debe avisar en rojo.

| Archivo                | Tipo             |
| ---------------------- | ---------------- |
| `pasaporte.png`        | pasaporte        |
| `banco.png`            | banco            |
| `seguridad-social.png` | seguridad-social |

Campos que debe rellenar:

| Campo          | Valor                         | De dónde                                |
| -------------- | ----------------------------- | --------------------------------------- |
| `apellidos`    | Rundelavo Marciano            | identidad o pasaporte                   |
| `nombre`       | Ferminio                      | identidad o pasaporte                   |
| `dni`          | X0002681J                     | identidad (o nº personal del pasaporte) |
| `caducidad`    | 30/08/2025                    | identidad o pasaporte                   |
| `nacimiento`   | 09/09/1984                    | identidad o pasaporte                   |
| `sexo`         | Hombre                        | identidad o pasaporte                   |
| `nacionalidad` | Italiana                      | identidad o pasaporte                   |
| `nuss`         | 37 00003333 34                | seguridad social                        |
| `iban`         | ES45 9999 0001 4978 8093 2081 | banco                                   |

No debe rellenar: `domicilio`, `cp`, `poblacion`, `provincia`, `estadoCivil`, `estudios`, `telefono`, `correo`.

Avisos que debe dar:

- El documento está caducado: aviso rojo en «Caducidad del documento».

## caso-6-permiso-nomina

Permiso de conducción, nómina y captura de la app del banco.

| Archivo                  | Tipo               |
| ------------------------ | ------------------ |
| `permiso-conduccion.png` | permiso-conduccion |
| `nomina.png`             | nomina             |
| `banco-app.png`          | banco-app          |

Campos que debe rellenar:

| Campo        | Valor                         | De dónde                    |
| ------------ | ----------------------------- | --------------------------- |
| `apellidos`  | Zambranelo Puertollena        | permiso de conducción       |
| `nombre`     | Anselma                       | permiso de conducción       |
| `dni`        | 00002774Z                     | permiso de conducción       |
| `nacimiento` | 12/06/1986                    | permiso de conducción       |
| `iban`       | ES58 9999 0001 4056 2625 9244 | captura de la app del banco |

No debe rellenar: `caducidad`, `sexo`, `nacionalidad`, `domicilio`, `cp`, `poblacion`, `provincia`, `nuss`, `estadoCivil`, `estudios`, `telefono`, `correo`.

Avisos que debe dar:

- El permiso da apellidos, nombre, nacimiento y DNI; la nómina lo confirma y el titular de la cuenta de la app coincide con la persona.

## caso-7-resguardo

Resguardo de extranjería, certificado del banco con BIC y Seguridad Social.

| Archivo                     | Tipo             |
| --------------------------- | ---------------- |
| `resguardo-extranjeria.png` | extranjeria      |
| `banco.png`                 | banco            |
| `seguridad-social.png`      | seguridad-social |

Campos que debe rellenar:

| Campo          | Valor                         | De dónde                 |
| -------------- | ----------------------------- | ------------------------ |
| `apellidos`    | De la Cañadilla Moriquende    | resguardo de extranjería |
| `nombre`       | Rosalinda                     | resguardo de extranjería |
| `dni`          | Y0008603S                     | resguardo de extranjería |
| `nacimiento`   | 03/12/1990                    | resguardo de extranjería |
| `nacionalidad` | Peruana                       | resguardo de extranjería |
| `nuss`         | 20 00008670 05                | seguridad social         |
| `iban`         | ES10 9999 0001 4214 4683 2553 | banco                    |

No debe rellenar: `caducidad`, `sexo`, `domicilio`, `cp`, `poblacion`, `provincia`, `estadoCivil`, `estudios`, `telefono`, `correo`.

Debe quedar en ámbar: `apellidos`, `nombre`.

Avisos que debe dar:

- El nombre del resguardo se reparte de izquierda a derecha y queda siempre en ámbar.

## caso-8-certificado-ue-pdf

Certificado de ciudadano de la UE y un PDF escaneado de 2 páginas.

| Archivo              | Tipo                          |
| -------------------- | ----------------------------- |
| `certificado-ue.png` | certificado-ue                |
| `documentos.pdf`     | pdf (banco, seguridad-social) |

Campos que debe rellenar:

| Campo          | Valor                         | De dónde             |
| -------------- | ----------------------------- | -------------------- |
| `apellidos`    | Montefrado Alcovenda          | certificado de la UE |
| `nombre`       | Teodorino                     | certificado de la UE |
| `dni`          | X0002303A                     | certificado de la UE |
| `nacimiento`   | 21/04/1983                    | certificado de la UE |
| `nacionalidad` | Portuguesa                    | certificado de la UE |
| `nuss`         | 24 00002469 25                | seguridad social     |
| `iban`         | ES72 9999 0001 4959 1305 7481 | banco                |

No debe rellenar: `caducidad`, `sexo`, `domicilio`, `cp`, `poblacion`, `provincia`, `estadoCivil`, `estudios`, `telefono`, `correo`.

Avisos que debe dar:

- El domicilio del certificado no se lee. La segunda página del PDF lleva el número de una tarjeta sanitaria con forma de NUSS que no debe tomarse.
