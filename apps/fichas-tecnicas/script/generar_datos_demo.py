"""Genera los datos de la demo: app/src/datos/base.json y un JSON por centro.

Parte de los platos inventados de `catalogo_demo.py` y calcula todo lo que enseña la app: alérgenos con sus
grupos, dietas, estado de los filtros (con / sin / duda), tabla nutricional, semáforo y reparto de calorías.
Los filtros (`estado`, `filtros`), el ingrediente principal (`principal`) y la ficha final (`contenido`)
siguen las reglas que usa la app; las cifras son inventadas.

Uso:
    python script/generar_datos_demo.py          escribe los JSON en app/src/datos/
    python script/generar_datos_demo.py --test   comprueba las reglas y los JSON ya escritos
"""

import json
import re
import sys
import unicodedata
from pathlib import Path

from catalogo_demo import PLATOS

RAIZ = Path(__file__).resolve().parent.parent
SALIDA_DIR = RAIZ / 'app' / 'src' / 'datos'
AVISO = 'DEMO: no usar para decisiones reales de alérgenos'

# Centros inventados. Solo los dos primeros tienen fichas.
CENTROS = [
    ('residencia-los-almendros', 'Residencia Los Almendros'),
    ('colegio-rio-claro', 'Colegio Río Claro'),
    ('escuela-infantil-girasol', 'Escuela Infantil Girasol'),
    ('centro-de-dia-vista-alegre', 'Centro de Día Vista Alegre'),
    ('comedor-la-fuente', 'Comedor La Fuente'),
]

# Textos fijos que se muestran en cada ficha (escritos para esta demo).
TEXTOS = {
    'composicion': 'La composición de cada ingrediente figura en la ficha del proveedor '
    'o en el etiquetado del producto.',
    'notaSal': 'Si se quita el ingrediente sal, esta ficha también sirve para la dieta sin sal añadida.',
    'conservacion': 'Platos calientes: mantener a 65 ºC o más hasta servir. Platos fríos: 8 ºC o menos; '
    'si se guardan más de 24 h, por debajo de 4 ºC.',
    'alergenos': 'La presencia o ausencia de alérgenos se anota revisando el etiquetado de los productos. '
    'En esta demo todos los datos son inventados.',
    'idr': 'IDR: ingesta diaria de referencia. El porcentaje indica cuánto aporta el plato '
    'respecto a la ingesta de un adulto de referencia.',
    'cdo': '* CDO: cantidad diaria orientativa para el comensal de referencia.',
    'baja': 'menos del 7,5 % de la CDO*',
    'media': 'del 7,5 al 20 % de la CDO*',
    'alta': 'más del 20 % de la CDO*',
}

ALERGENOS = {  # id del catálogo -> nombre que enseña la app
    'gluten': 'Cereales con gluten',
    'crustaceos': 'Crustáceos',
    'huevo': 'Huevo',
    'pescado': 'Pescado',
    'soja': 'Soja',
    'lacteos': 'Leches y derivados (incluida lactosa)',
    'frutos de cascara': 'Frutos de cáscara',
    'apio': 'Apio y derivados',
    'mostaza': 'Mostaza',
    'sesamo': 'Granos de sésamo',
    'sulfitos': 'Dióxido de azufre y sulfitos',
    'moluscos': 'Moluscos',
}
ORDEN_ALERGENOS = list(ALERGENOS)

CELIACO = 'Intolerancia al gluten (celiaco)'
LACTOSA = 'Intolerancia a la lactosa'
TEXTURAS = {'Fácil Masticación': 'Fácil masticación', 'Triturado': 'Triturado'}
TEXTURA_A_DIETAS = {'Blanda': ['Fácil Masticación'], 'Triturada': ['Fácil Masticación', 'Triturado']}
COMENSAL = {'residencia-los-almendros': 'Mayores', 'colegio-rio-claro': 'Escolar'}

# Cantidades diarias orientativas del semáforo (g, salvo la energía en kcal).
CDO = dict(energia=2000, proteinas=50, lipidos=70, ags=20, hc=260, azucares=90, fibra=25, sal=6)
KCAL_A_KJ = 4.184

# Filas de la tabla nutricional, en este orden: (nombre, unidad).
FILAS_NUTRI = [
    ('Energia (kcal)', 'kcal'),
    ('Energia (kJ)', 'kJ'),
    ('Proteinas', 'g'),
    ('Lipidos totales', 'g'),
    ('De los cuales: Acidos grasos saturados', 'g'),
    ('De los cuales: Acidos grasos monoinsaturados', 'g'),
    ('De los cuales: Acidos grasos poliinsaturados', 'g'),
    ('Hidratos de carbono', 'g'),
    ('De los cuales: Azucares', 'g'),
    ('De los cuales: Almidon', 'g'),
    ('Fibra', 'g'),
    ('Sodio', 'mg'),
    ('Sal', 'g'),
]


def slug(texto):
    t = unicodedata.normalize('NFD', texto.lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def red(v, n):
    return round(v, n)


# ---------- reglas de filtros ----------


def estado(alergenos, dietas, prefijos, marcas_dieta):
    """'con' si hay alguno de esos alérgenos; 'sin' solo si no hay ninguno Y la ficha marca las dietas
    correspondientes; si no, 'duda' (no entra en el filtro 'sin')."""
    if any(a['nombre'].startswith(p) for a in alergenos for p in prefijos):
        return 'con'
    return 'sin' if all(m in dietas for m in marcas_dieta) else 'duda'


def filtros(f):
    a, d = f['alergenos'], f['dietas']
    return dict(
        gluten=estado(a, d, ['Cereales con gluten'], [CELIACO]),
        lactosa=estado(a, d, ['Leches'], [LACTOSA]),
        huevo=estado(a, d, ['Huevo'], ['Sin Huevo']),
        pescadoMarisco=estado(a, d, ['Pescado', 'Moluscos', 'Crustáceos'], ['Sin Pescado', 'Sin Marisco']),
        texturas=[TEXTURAS[x] for x in d if x in TEXTURAS],
    )


def principal(ingredientes):
    """Ingrediente de mayor peso bruto: sirve para distinguir dos fichas que se llaman igual."""
    con_peso = [i for i in ingredientes if isinstance(i['bruto'], (int, float))]
    return max(con_peso, key=lambda i: i['bruto'])['nombre'] if con_peso else None


def contenido(f):
    """Todo lo que enseña la app de una ficha, menos el id, el nombre y los centros."""
    return dict(
        tipo=f['tipo'],
        ordenOriginal=f['tipo'].upper(),
        tipoAlimento=f['tipo_alimento'],
        comensal=f['comensal'],
        temporada=f['temporada'],
        gramosRacion=f['gramos_racion'],
        tecnica=f['tecnica'],
        tiempo=f['tiempo'],
        ingredientes=f['ingredientes'],
        principal=principal(f['ingredientes']),
        elaboracion=f['elaboracion'],
        observaciones=f['observaciones'],
        alergenos=f['alergenos'],
        alergenosMarcados=bool(f['alergenos']),
        dietas=f['dietas'],
        **filtros(f),
        nutri=f['nutri'],
        salSinSal=f['sal_sin_sal'],
        salAproximada=f['sal_aproximada'],
        semaforo=f['semaforo'],
        reparto=f['reparto'],
    )


# ---------- del plato inventado a la ficha ----------


def codigos_de_ingredientes():
    nombres = sorted({i[0] for p in PLATOS for i in p.ingredientes})
    return {n: 40100 + 7 * k for k, n in enumerate(nombres)}


def alergenos_de(p):
    lista = [dict(nombre=ALERGENOS[a], grupo='obligatorio') for a in ORDEN_ALERGENOS if a in p.contiene]
    lista += [
        dict(nombre='Puede contener trazas de ' + ALERGENOS[a].split(' (')[0].lower(), grupo='presencias')
        for a in ORDEN_ALERGENOS
        if a in p.trazas
    ]
    return lista


def dietas_de(p):
    """Una dieta solo se marca si el plato no lleva el alérgeno ni siquiera como traza."""
    hay = set(p.contiene) | set(p.trazas)
    dietas = []
    if 'gluten' not in hay:
        dietas.append(CELIACO)
    if 'lacteos' not in hay:
        dietas.append(LACTOSA)
    if 'huevo' not in hay:
        dietas.append('Sin Huevo')
    if 'pescado' not in hay:
        dietas.append('Sin Pescado')
    if not hay & {'crustaceos', 'moluscos'}:
        dietas.append('Sin Marisco')
    return dietas + TEXTURA_A_DIETAS.get(p.textura, [])


def nutricion_de(p):
    grasas, saturadas, hidratos, azucares, fibra, proteinas, sodio = p.macros
    kcal = round(9 * grasas + 4 * hidratos + 4 * proteinas + 2 * fibra)
    # la sal incluye la del ingrediente «Sal» y algo más (caldos, embutidos...); el sodio sale de la sal
    sal_ingrediente = sum(neto or 0 for nombre, _, neto in p.ingredientes if nombre == 'Sal')
    sal = sodio * 2.5 / 1000
    if sal_ingrediente:
        sal = sal_ingrediente + max(0.05, 0.4 * sal)
    sal = round(sal, 2)
    sodio = round(sal / 2.5 * 1000)
    insaturadas = max(grasas - saturadas, 0)
    monoinsaturadas = round(insaturadas * 0.65, 2)
    valores = [
        kcal,
        round(kcal * KCAL_A_KJ),
        proteinas,
        grasas,
        saturadas,
        monoinsaturadas,
        round(insaturadas - monoinsaturadas, 2),
        hidratos,
        azucares,
        round(max(hidratos - azucares, 0), 2),
        fibra,
        sodio,
        sal,
    ]
    idr = {
        0: kcal / CDO['energia'],
        2: proteinas / CDO['proteinas'],
    }  # el % IDR solo existe para energía y proteínas
    nutri = [
        dict(
            nombre=nombre,
            unidad=unidad,
            plato=red(v, 3),
            g100=red(v / p.racion * 100, 3),
            idr=red(idr[k], 4) if k in idr else None,
        )
        for k, ((nombre, unidad), v) in enumerate(zip(FILAS_NUTRI, valores, strict=True))
    ]
    sal_sin_sal = round(sal - sal_ingrediente, 3)
    semaforo = dict(
        energia=kcal / CDO['energia'],
        proteinas=proteinas / CDO['proteinas'],
        lipidos=grasas / CDO['lipidos'],
        ags=saturadas / CDO['ags'],
        hc=hidratos / CDO['hc'],
        azucares=azucares / CDO['azucares'],
        fibra=fibra / CDO['fibra'],
        sal=sal / CDO['sal'],
        salSinSal=sal_sin_sal / CDO['sal'],
    )

    # Reparto de las kilocalorías (se calcula con el valor energético de cada nutriente).
    def aporte(g, kcal_g):
        return g * kcal_g / kcal if kcal else 0

    reparto = dict(
        fibra=aporte(fibra, 2),
        hc=aporte(hidratos - fibra if hidratos > fibra else hidratos, 4),
        lip=aporte(grasas, 9),
        prot=aporte(proteinas, 4),
        ags=aporte(saturadas, 9),
        agm=aporte(monoinsaturadas, 9),
        agp=aporte(insaturadas - monoinsaturadas, 9),
        almidon=aporte(max(hidratos - azucares, 0), 4),
        azucares=aporte(azucares, 4),
    )
    return (
        nutri,
        dict(plato=sal_sin_sal, g100=round(sal_sin_sal / p.racion * 100, 3)),
        {k: red(v, 4) for k, v in semaforo.items()},
        {k: red(v, 4) for k, v in reparto.items()},
    )


def ficha_de(p, codigos):
    nutri, sal_sin_sal, semaforo, reparto = nutricion_de(p)
    observaciones = [t for t in (p.observaciones, 'Conservación de este plato: ' + p.conservacion) if t]
    base = dict(
        tipo=p.tipo,
        tipo_alimento=p.alimento,
        comensal='General' if p.compartido_con else COMENSAL[p.centro],
        temporada=p.temporada,
        gramos_racion=str(p.racion),
        tecnica=p.tecnica,
        tiempo=str(p.tiempo),
        ingredientes=[dict(codigo=codigos[n], nombre=n, bruto=b, neto=neto) for n, b, neto in p.ingredientes],
        elaboracion=' '.join(f'{k}. {paso}' for k, paso in enumerate(p.pasos, 1)),
        observaciones=observaciones,
        alergenos=alergenos_de(p),
        dietas=dietas_de(p),
        nutri=nutri,
        sal_sin_sal=sal_sin_sal,
        sal_aproximada=p.sal_a_cero,
        semaforo=semaforo,
        reparto=reparto,
    )
    return contenido(base)


def construir():
    """Devuelve (base, {id_centro: {'fichas': [...]}})."""
    codigos = codigos_de_ingredientes()
    usados, por_centro = set(), {id_: [] for id_, _ in CENTROS}
    for p in PLATOS:
        id_ = base_id = slug(p.nombre)
        n = 1
        while id_ in usados:
            n += 1
            id_ = f'{base_id}-{n}'
        usados.add(id_)
        centros = [p.centro, *p.compartido_con]
        ficha = dict(id=id_, nombre=p.nombre, centros=centros, **ficha_de(p, codigos))
        for c in centros:
            por_centro[c].append(ficha)
    base = dict(
        generado='2026-12-01',
        aviso=AVISO,
        textos=TEXTOS,
        centros=[dict(id=i, nombre=n, tieneFichas=bool(por_centro[i])) for i, n in CENTROS],
    )
    return base, {c: dict(fichas=f) for c, f in por_centro.items() if f}


def volcar(ruta, datos):
    ruta.write_text(json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


def escribir():
    SALIDA_DIR.mkdir(parents=True, exist_ok=True)
    for viejo in SALIDA_DIR.glob('*.json'):
        viejo.unlink()
    base, centros = construir()
    volcar(SALIDA_DIR / 'base.json', base)
    for id_, datos in centros.items():
        volcar(SALIDA_DIR / f'{id_}.json', datos)
        print(f'{id_}.json: {len(datos["fichas"])} fichas')
    print(f'base.json: {len(base["centros"])} centros')


# ---------- pruebas ----------


def test():
    ing = [dict(nombre='A', bruto=5), dict(nombre='B', bruto=20), dict(nombre='C', bruto=None)]
    assert principal(ing) == 'B' and principal([dict(nombre='C', bruto=None)]) is None
    gl = [dict(nombre='Cereales con gluten', grupo='obligatorio')]
    assert estado(gl, [], ['Cereales con gluten'], [CELIACO]) == 'con'
    assert estado([], [CELIACO], ['Cereales con gluten'], [CELIACO]) == 'sin'
    assert estado([], [], ['Cereales con gluten'], [CELIACO]) == 'duda'
    base, centros = construir()
    assert len(PLATOS) == 23 and sum(c['tieneFichas'] for c in base['centros']) == 2
    ids = [f['id'] for d in centros.values() for f in d['fichas']]
    assert len(ids) == len(set(ids)) + 2  # los dos platos compartidos salen en los dos centros
    for d in centros.values():
        for f in d['fichas']:
            assert (
                len(f['nutri']) == 13
                and f['nutri'][0]['nombre'] == 'Energia (kcal)'
                and f['nutri'][12]['nombre'] == 'Sal'
            )
            assert f['nutri'][0]['plato'] > 0 and f['nutri'][12]['plato'] > 0, f['nombre']
            assert all(0 <= v <= 3 for v in f['semaforo'].values()), f['nombre']
            assert all(c in {x['id'] for x in base['centros']} for c in f['centros'])
    # cada JSON ya escrito coincide con lo que se generaría ahora
    for nombre, datos in [('base', base), *centros.items()]:
        ruta = SALIDA_DIR / f'{nombre}.json'
        assert (
            ruta.exists() and json.loads(ruta.read_text(encoding='utf-8')) == datos
        ), f'{ruta.name} desactualizado'
    print('OK: pruebas del generador superadas')


if __name__ == '__main__':
    test() if '--test' in sys.argv else escribir()
