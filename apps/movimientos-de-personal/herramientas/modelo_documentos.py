"""Los datos que comparten el generador de documentos de muestra y sus módulos: persona, foto y caso."""

from dataclasses import dataclass, field
from datetime import date

from identificadores import BANCO_INVENTADO, OFICINA_INVENTADA, en_grupos, iban_es, nuss, nuss_en_grupos

NUMERO_BAJO, NUMERO_ALTO = 1000, 9999  # números pequeños: así no se parecen a los de personas reales
PROVINCIA_NUSS_MAX = 53
LETRAS_PASAPORTE = 'ABCDEFGHJKLMNPQRSTUVWXYZ'  # sin I ni O, que se confunden con 1 y 0
PARTICULAS = {'de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'di'}  # como `lectura-campos.js`


@dataclass
class Persona:
    apellidos: str
    nombre: str
    sexo: str
    nacimiento: date
    nacionalidad: str
    documento: str  # DNI o NIE
    caducidad: date
    domicilio: str
    cp: str
    poblacion: str
    provincia: str
    iban: str = ''
    nuss: str = ''
    pasaporte: str = ''


@dataclass
class Foto:
    """Una imagen (o un PDF) de un caso: qué documento es y cómo se «fotografió».

    `dibujo` dice qué se dibuja si no es el propio tipo; `paginas` son los tipos de las páginas de un PDF.
    """

    archivo: str
    tipo: str
    variante: str = 'limpia'
    grados: float = 0.0
    dibujo: str = ''
    paginas: tuple = ()

    def tipos(self):
        return self.paginas or (self.tipo,)


@dataclass
class Caso:
    nombre: str
    descripcion: str
    persona: Persona
    fotos: list[Foto] = field(default_factory=list)
    avisos: list[str] = field(default_factory=list)
    ambar: tuple = ()  # campos que deben quedar «a revisar»


def fecha(valor):
    return f'{valor:%d/%m/%Y}'


def titulo_propio(texto):
    """«DE LA CRUZ» → «De la Cruz»: como `nombrePropio` de la app (las partículas, en minúscula)."""
    palabras = texto.split()
    return ' '.join(
        palabra.lower() if indice > 0 and palabra.lower() in PARTICULAS else palabra.capitalize()
        for indice, palabra in enumerate(palabras)
    )


def numero_al_azar(rng):
    return rng.randrange(NUMERO_BAJO, NUMERO_ALTO)


def crear_personas(rng, datos, viviendas):
    """Una persona por fila de `datos` y de `viviendas`; el IBAN, el NUSS y el pasaporte se eligen al azar."""

    def cuenta():
        return ''.join(rng.choice('0123456789') for _ in range(10))

    personas = []
    for (apellidos, nombre, sexo, nacimiento, pais, documento, caducidad), vivienda in zip(
        datos, viviendas, strict=True
    ):
        provincia = rng.randrange(1, PROVINCIA_NUSS_MAX + 1)
        banco = iban_es(BANCO_INVENTADO, OFICINA_INVENTADA, cuenta())
        pasaporte = ''.join(rng.choice(LETRAS_PASAPORTE) for _ in range(3)) + f'{rng.randrange(0, 10**6):06d}'
        personas.append(
            Persona(
                apellidos, nombre, sexo, nacimiento, pais, documento, caducidad, *vivienda,
                iban=en_grupos(banco), nuss=nuss_en_grupos(nuss(provincia, numero_al_azar(rng))),
                pasaporte=pasaporte,
            )
        )  # fmt: skip
    return personas
