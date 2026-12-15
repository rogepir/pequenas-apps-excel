'use strict';

/**
 * Textos que devolvió el motor de lectura al leer las fotos de demo/documentos/ (tal cual, con sus errores:
 * letras por cifras, líneas sueltas, ruido de la mesa o del fondo, ceros de más en la MRZ…). Sirven de
 * ejemplos para probar el núcleo sin navegador. Los números son inventados. Cada texto es lo que salió de la
 * foto ya enderezada y girada hasta quedar derecha.
 */
module.exports = {
  'caso-1-limpio': {
    banco: `Banco Demo : MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que ELVIRANA VALDERRIEL
OSTRAMA, con documento ne 00002951F, figura como
titular de la cuenta con el siguiente IBAN:
ES43 9999 0001 4199 8698 7973
Fecha de emisión: 10/02/2026
Oficina de emisión: Calle de la Muestra 1, Ciudad Demo
Código de verificación: 4471 0000 8842`,
    'identidad-anverso': `APELLIDOS
VALDERRIEL OSTRAMA
NOMBRE
ELVIRANA
SEXO

F

NACIONALIDAD

ESP

FECHA DE NACIMIENTO
14 03 1991
NÚMERO
00002951F
VÁLIDO HASTA

22 07 2031`,
    'identidad-reverso': `Reverso del documento : MUESTRA
DOMICILIO

Calle de la Prueba 12, piso tercero

POBLACIÓN

Villademo del Valle

PROVINCIA

Madrid

CÓDIGO POSTAL

28912
IDESPO00002951F8<<<<<<<<<<<<<<<
9103144F3107221ESP<<<<<<<<<<<0
VALDERRIEL<OSTRAMA<<ELVIRANA<<`,
    'seguridad-social': `Seguridad Social (MUESTRA)
Resolución de afiliación
(Documento inventado para demostrar la app: no tiene validez.)
Se reconoce la afiliación a la Seguridad Social de la
persona siguiente:
Apellidos y nombre: VALDERRIEL OSTRAMA, ELVIRANA
Documento: 00002951F
Número de afiliación (NUSS): 15 00005706 56
Fecha de alta: 02/03/2026
Expediente: 2026 0000 8841`,
  },
  'caso-2-torcido': {
    banco: `Banco Demo - MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que OSMUNDO BRANDELLO
TAVERNA, con documento ne Y00062345, figura como
titular de la cuenta con el siguiente IBAN:
ES85 9999 0001 4017 0753 6455
Fecha de emisión: 10/02/2026
Oficina de emisión: Calle de la Muestra 1, Ciudad Demo
Código de verificación: 4471 0000 8842`,
    'identidad-anverso': `Tarjeta de residencia - MUESTRA
APELLIDOS
BRANDELLO TAVERNA
PP NOMBRE
á A OSMUNDO
Y y SEXO
— M
4 — NACIONALIDAD
Á Y ARG
i L FECHA DE NACIMIENTO
- - 02 11 1988
NÚMERO
Y00062345
VÁLIDO HASTA
10 02 2030`,
    'identidad-reverso': `Reverso del documento :- MUESTRA
DOMICILIO

Avenida del Ensayo 7, piso primero

POBLACIÓN

Campollano

PROVINCIA

Valencia

CÓDIGO POSTAL

46934
IDARGYO00623459<<<<<<<<<<<<<<<
8811020M3002108ARG<<<<<<<<</K<<<8
BRANDELLO<TAVERNA<<OSMUNDO<<<<`,
    'seguridad-social': `Seguridad Social (MUESTRA)
Resolución de afiliación
(Documento inventado para demostrar la app: no tiene validez.)
Se reconoce la afiliación a la Seguridad Social de la
persona siguiente:
Apellidos y nombre: BRANDELLO TAVERNA, OSMUNDO
Documento: Y00062345
Número de afiliación (NUSS): 53 00002250 70
Fecha de alta: 02/03/2026
Expediente: 2026 0000 8841`,
  },
  'caso-3-reves': {
    banco: `Banco Demo : MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que IVANDRO TORMENIL
SAGÚNTEZ, con documento ne 00009233X, figura como
titular de la cuenta con el siguiente IBAN:
ES70 9999 0001 4651 8844 7294
Fecha de emisión: 10/02/2026
Oficina de emisión: Calle de la Muestra 1, Ciudad Demo
Código de verificación: 4471 0000 8842`,
    'identidad-anverso': `APELLIDOS
TORMENIL SAGÚNTEZ
NOMBRE
IVANDRO

SEXO

M

NACIONALIDAD

ESP

FECHA DE NACIMIENTO
30 08 1979
NÚMERO
00009233X
VÁLIDO HASTA

05 12 2030`,
    'identidad-reverso': `Reverso del documento : MUESTRA
DOMICILIO

Plaza del Simulacro 3, bajo

POBLACIÓN

Rioprueba

PROVINCIA

Sevilla

CÓDIGO POSTAL

41905
IDESPOO0O09233X2<<<<<<<<<<<<<<
7908301M3012051ESP<<<<<<<<<<<0
TORMENIL<SAGUNTEZ<<IVANDRO<<<<`,
    'seguridad-social': `Seguridad Social (MUESTRA)
Resolución de afiliación
(Documento inventado para demostrar la app: no tiene validez.)
Se reconoce la afiliación a la Seguridad Social de la
persona siguiente:
Apellidos y nombre: TORMENIL SAGÚNTEZ, IVANDRO
Documento: 00009233X
Número de afiliación (NUSS): 47 00008554 01
Fecha de alta: 02/03/2026
Expediente: 2026 0000 8841`,
  },
  'caso-4-oscuro-comprimido': {
    banco: `Banco Demo :- MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que CALISTENA QUINTELARO
PERDOMERA, con documento ne 00009385R, figura
como titular de la cuenta con el siguiente IBAN:
ES81 9999 0001 4416 9871 6897
Fecha de emisión: 10/02/2026
Oficina de emisión: Calle de la Muestra 1, Ciudad Demo
Código de verificación: 4471 0000 8842`,
    pasaporte: `Pasaporte - MUESTRA
ANA NeIDE PASAPORTE e TE UC uu
NU ua | NS)885499 TT
NA TA APELLIDOS e nene
ON UNE CTN QUINTELARO PERDOMERA ed
e FEA NOMBRE ca
a [2h | CALISTENA a o l
a o NACIONALIDAD se
E EE ESPAÑOLA -
7 Pa : | FECHA DE NACIMIENTO :
A | 27/05/1995
l ER |. PO %
PANES A F "E
+ FECHA DE CADUCIDAD
18/01/2033
e NÚMERO PERSONAL a
E 00009385R sr
E. E
O PSESPQUINTELARO<PERDOMERA<<CALISTENA<<<<<<<<
a NSJ8854993ESP9505276F330118800009385R<<<<<80 E
a EA Z tuo e
Po - Aa
LT ICA e Se ARA e E IN EN ONIS AND ONDA AN`,
    'seguridad-social': `equridad Social (MUESTRA)

EE Ne e ENTER. Nerea VIE MU AE
- Resolución de afiliación
pe ¡Boch en to inventado para demostrar la app: no tiene valide ju
e É “ECT e
UN Sereconoce [a afiliación a la Seguridad Social de la ms
persona siguiente: A
Apellidos y nombre: QUINTELARO PERDOMERA, <<

Ao SA
1CALISTENA E _
Documento: 00009385R AC -
Número de afiliación (NUSS): 28 00007880 17 Te Te
a o
Fecha de alta: 02/03/2026 LA
Expediente: 2026 0000 8841 pe:
me CIL
¡u A
== e a
ia :
e Su
TT Eu
EN: PE
- ue o MP ye
TE $ AUTE
e. - AC eN
a Tr o ACA

“A NE 5 PEN e NT Ea
a e
“TN ACA E a NA 07 e

: E OT PE RE

SO A EN`,
  },
  'caso-5-pasaporte-caducado': {
    banco: `Banco Demo : MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que FERMINIO RUNDELAVO
MARCIANO, con documento ne X0002681), figura como
titular de la cuenta con el siguiente IBAN:
ES45 9999 0001 4978 8093 2081
Fecha de emisión: 10/02/2026
Oficina de emisión: Calle de la Muestra 1, Ciudad Demo
Código de verificación: 4471 0000 8842`,
    pasaporte: `Pasaporte - MUESTRA

Ne DE PASAPORTE

YVP492873

APELLIDOS

RUNDELAVO MARCIANO

NOMBRE

FERMINIO

NACIONALIDAD

ITALIANA

FECHA DE NACIMIENTO

09/09/1984

SEXO

M

FECHA DE CADUCIDAD

30/08/2025

NUMERO PERSONAL

X0002681j
P<ITARUNDELAVO<MARCIANO<<FERMINIO<<<<<<<<<<<
YVP4928733ITA8409090M2508304X0002681J<<<<<14`,
    'seguridad-social': `Seguridad Social (MUESTRA)
Resolución de afiliación
(Documento inventado para demostrar la app: no tiene validez.)
Se reconoce la afiliación a la Seguridad Social de la
persona siguiente:
Apellidos y nombre: RUNDELAVO MARCIANO, FERMINIO
Documento: X0002681j
Número de afiliación (NUSS): 37 00003333 34
Fecha de alta: 02/03/2026
Expediente: 2026 0000 8841`,
  },
  'caso-6-permiso-nomina': {
    'permiso-conduccion': `1. ZAMBRANELO PUERTOLLENA
2. ANSELMA

3. 12.06.1986 CIUDAD DEMO
4a. 17.10.2018

4b. 17.10.2033

5. 100002774Z

92. B`,
    nomina: `Recibo de salarios (nómina)

(Documento inventado para demostrar la app: no tiene validez.)
Empresa: Empresa Demo SL

Trabajador: ZAMBRANELO PUERTOLLENA, ANSELMA

NIF: 000027747

Categoría: Técnica de apoyo demo

Periodo de liquidación: 01/02/2026 a 28/02/2026

Salario base 3.000,00 €
Plus de antigúedad 200,00 €
Total devengado 3.200,00 €
Cotización Seguridad Social 200,00 €
Retención IRPF 500,00 €
Total deducciones 700,000 €
Líquido a percibir 2.500,00 €`,
    'banco-app': `10:42 1
Banco Demo : App (MUESTRA)
Mis cuentas

Cuenta corriente

Titular

ANSELMA ZAMBRANELO PUERTOLLENA

IBAN

ES58 9999 0001 4056 2625 9244

BIC

DEMOESMMXXX

Saldo disponible

18.000,00 €

Copiar IBAN

Últimos movimientos
Supermercado Demo -40,00 €
Transferencia recibida +1.000,00 €
Recibo de la luz -90,00 €

Inicio Cuentas Pagos Más`,
  },
  'caso-7-resguardo': {
    'resguardo-extranjeria': `Oficina de Extranjería (MUESTRA)
Resguardo de extranjería
(Documento inventado para demostrar la app: no tiene validez.)
Consta presentada una solicitud de tarjeta de identidad
de extranjero a nombre de:
Nombre y apellidos: ROSALINDA DE LA CAÑADILLA
MORIQUENDE
NIE: YOO08603S
Nacionalidad: PERUANA
Fecha de nacimiento: 03/12/1990
Fecha de la resolución: 20/01/2026
Vigencia del resguardo: 90 días
Expediente: 2026 0000 5512`,
    banco: `Banco Demo : MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que ROSALINDA DE LA CAÑADILLA
MORIQUENDE, con documento ne Y0008603S, figura
como titular de la cuenta con el siguiente IBAN:
ES10 9999 0001 4214 4683 2553
BIC: DEMOESMMXXX
Fecha de emisión: 10/02/2026
Código de verificación: 4471 0000 8842`,
    'seguridad-social': `Seguridad Social (MUESTRA)
Resolución de afiliación
(Documento inventado para demostrar la app: no tiene validez.)
Se reconoce la afiliación a la Seguridad Social de la
persona siguiente:
Apellidos y nombre: DE LA CAÑADILLA MORIQUENDE,
ROSALINDA
Documento: Y0008603S
Número de afiliación (NUSS): 20 00008670 05
Fecha de alta: 02/03/2026
Expediente: 2026 0000 8841`,
  },
  'caso-8-certificado-ue-pdf': {
    'certificado-ue': `Oficina de registro Demo (MUESTRA)
Certificado de registro de ciudadano de
la UE
(Documento inventado para demostrar la app: no tiene validez.)
Se certifica que la persona siguiente consta inscrita
como ciudadano de la UE:

Apellidos: MONTEFRADO ALCOVENDA
Nombre: TEODORINO

NIE: X0002303A

Nacionalidad: PORTUGUESA

Fecha de nacimiento: 21/04/1983

Domicilio: Calle del Borrador 25, Puebloficticio
Fecha de registro: 14/01/2026

Expediente: 2026 0000 3307`,
    'documentos-p1': `Banco Demo : MUESTRA
Certificado de titularidad de cuenta
(Documento inventado para demostrar la app: no tiene validez.)
Banco Demo certifica que TEODORINO MONTEFRADO
ALCOVENDA, con documento ne X0002303A, figura
como titular de la cuenta con el siguiente IBAN:
ES72 9999 0001 4959 1305 7481
BIC: DEMOESMMXXX
Fecha de emisión: 10/02/2026
Código de verificación: 4471 0000 8842`,
    'documentos-p2': `Seguridad Social (MUESTRA)
Resolución de afiliación
(Documento inventado para demostrar la app: no tiene validez.)
Se reconoce la afiliación a la Seguridad Social de la
persona siguiente:
Seguridad Social - tarjeta sanitaria: 49 00033240 07
Apellidos y nombre: MONTEFRADO ALCOVENDA,
TEODORINO
Documento: X0002303A
Número de afiliación (NUSS): 24 00002469 25
Fecha de alta: 02/03/2026`,
  },
};
