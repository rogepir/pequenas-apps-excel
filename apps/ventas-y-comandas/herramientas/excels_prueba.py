"""Generadores de los Excel de demostración: imitan exportaciones típicas de programas de gestión.

Todos los datos son 100 % inventados.

Los usa generar_excels.py. Nada de lo que sale aquí corresponde a una persona, un centro o un precio reales.
"""

import datetime as dt
import random

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill

D = dt.date

CAB_VENTAS = [
    "Centro",
    "Ticket",
    "Tarjeta",
    "Usuario",
    "Mail",
    "Nombre",
    "Tipo",
    "Estado",
    "Fecha contable",
    "Fecha Entrega",
    "Linea",
    "Precio",
    "Cantidad",
    "Nómina",
    "Total Ticket",
    "Total Linea",
    "Facturación",
    "Origen",
    "Lugar",
    "Pago",
    "Código",
    "Producto",
]
CODIGO_CENTRO = "DEMO01"
PRODUCTOS = {
    "completo": ("Menú Completo", 900101),
    "primero": ("Medio Menú Primero", 900102),
    "segundo": ("Medio Menú Segundo", 900103),
    "bocata": ("Bocadillo de jamón serrano", 900104),
}
PRECIOS = {"completo": 5, "primero": 2, "segundo": 3, "bocata": 3}  # inventados

NOMBRES = [
    "Aina Prova",
    "Biel Exemple",
    "Carla Inventada",
    "Dani Fictici",
    "Eva Mostra",
    "Ferran Test",
    "Gemma Falsa",
    "Hugo Simulat",
    "Irene Demo",
    "Joan Proves",
    "Karla Model",
    "Lluc Imaginari",
    "Marta Assaig",
    "Nil Ficticio",
    "Olga Mostrari",
    "Pau Inventat",
    "Queralt Test",
    "Roc Exemple",
    "Sira Prova",
    "Toni Demo",
]

# Origen de cada comensal -> dominio del correo (la app reconoce resi.demo y cole.demo por el dominio;
# los «pers_*» son los correos de datos/correus-base.js, que solo se conocen por su huella).
DOMINIOS = {"resi": "resi.demo.example", "cole": "cole.demo.example", "extern": "extern.demo.example"}
PERSONALES = {"pers_resi": "persona1@demo.example", "pers_cole": "persona3@demo.example"}


def correo(i, origen):
    if origen in PERSONALES:
        return PERSONALES[origen]
    return f"persona{i:03d}@{DOMINIOS[origen]}"


def limpiar_meta(wb):
    """Autor «demo» y fechas fijas: el mismo archivo cada vez que se genera."""
    p = wb.properties
    p.creator = "demo"
    p.lastModifiedBy = "demo"
    p.created = p.modified = dt.datetime(2026, 12, 1)


def ventas(ruta, lineas, hoja_extra=True):
    """Excel de ventas (pestaña «Datos», 22 columnas, fechas reales de Excel).

    lineas = [dict(entrega: date, contab: date|None, tipo: 'Venta'|'Devolución',
    estado: 'Aceptado'|'Cancelado', prod: clave de PRODUCTOS, n: cantidad, i: nº de persona,
    origen: clave de DOMINIOS o PERSONALES)]
    """
    wb = openpyxl.Workbook()
    if hoja_extra:  # el real trae además hojas de tablas dinámicas, que no influyen: una de relleno
        resumen = wb.active
        resumen.title = "Resumen"
        resumen["A1"] = "Ventas (hoja de relleno de la demo)"
        ws = wb.create_sheet("Datos")
    else:
        ws = wb.active
        ws.title = "Datos"
    ws.append(CAB_VENTAS)
    for k, linea in enumerate(lineas):
        nombre_prod, cod = PRODUCTOS[linea["prod"]]
        precio = PRECIOS[linea["prod"]]
        n = linea.get("n", 1)
        dev = linea.get("tipo", "Venta") == "Devolución"
        i = linea.get("i", k % 20)
        importe = precio * n * (1 if dev else -1)
        nombre = NOMBRES[i % len(NOMBRES)] if linea.get("nombre", True) else ""
        ws.append(
            [
                CODIGO_CENTRO,
                f"DM{4000000 + k:08d}",
                f"9000{1000000 + i:010d}",
                f"usuari{i:03d}",
                correo(i, linea.get("origen", "cole")),
                nombre,
                linea.get("tipo", "Venta"),
                linea.get("estado", "Aceptado"),
                dt.datetime.combine(linea.get("contab") or linea["entrega"], dt.time()),
                dt.datetime.combine(linea["entrega"], dt.time()),
                600000 + k,
                round(precio * (1 if dev else -1), 2),
                -n if dev else n,
                0,
                round(importe, 2),
                round(importe, 2),
                0,
                "Programa",
                "Comedor",
                "VISA",
                cod,
                nombre_prod,
            ]
        )
    for fila in ws.iter_rows(min_row=2, min_col=9, max_col=10):
        for c in fila:
            c.number_format = "yyyy-mm-dd hh:mm:ss"
    limpiar_meta(wb)
    wb.save(ruta)


def dias_laborables(inicio, fin):
    d = inicio
    while d <= fin:
        if d.weekday() < 5:
            yield d
        d += dt.timedelta(days=1)


def mes_ventas(inicio, fin, semilla=1, resi=14, cole=30, devoluciones=2, cancelados=3, extern=1):
    """Líneas de un mes de ventas.

    Cada día laborable: menús de Cole y Resi, algún medio menú, bocadillos, a veces devoluciones, cancelados,
    un comensal de dominio desconocido y, alguna vez, uno de los correos personales conocidos.
    """
    rnd = random.Random(semilla)
    out = []
    for d in dias_laborables(inicio, fin):
        for i in range(rnd.randint(cole - 5, cole)):
            prod = rnd.choice(["completo", "completo", "completo", "primero", "segundo"])
            out.append(dict(entrega=d, prod=prod, i=i % 20, origen="cole"))
        for i in range(rnd.randint(resi - 3, resi)):
            out.append(
                dict(
                    entrega=d,
                    prod=rnd.choice(["completo", "completo", "primero", "segundo"]),
                    i=i % 20,
                    origen="resi",
                )
            )
        out.append(dict(entrega=d, prod="bocata", i=3, origen="cole"))
        for _ in range(devoluciones if rnd.random() < 0.3 else 0):
            out.append(dict(entrega=d, prod="completo", tipo="Devolución", i=5, origen="cole"))
        for _ in range(cancelados if rnd.random() < 0.2 else 0):
            out.append(dict(entrega=d, prod="completo", estado="Cancelado", i=7, origen="cole"))
        if extern and rnd.random() < 0.15:
            out.append(dict(entrega=d, prod="completo", i=9, origen="extern"))
        if rnd.random() < 0.2:
            out.append(dict(entrega=d, prod="completo", i=11, origen=rnd.choice(["pers_resi", "pers_cole"])))
    return out


def cuenta(lineas):
    """Lo que DEBE salir: (sencers cole, mitjos cole, sencers resi, mitjos resi) de las líneas aceptadas.

    Las devoluciones restan, los cancelados y los bocadillos no cuentan; el origen «extern» cuenta como Cole.
    """
    t = [0, 0, 0, 0]
    for linea in lineas:
        if linea.get("estado", "Aceptado") != "Aceptado" or linea["prod"] == "bocata":
            continue
        n = linea.get("n", 1) * (-1 if linea.get("tipo") == "Devolución" else 1)
        resi = linea.get("origen", "cole") in ("resi", "pers_resi")
        t[(2 if resi else 0) + (0 if linea["prod"] == "completo" else 1)] += n
    return t


def totales(lineas):
    """Dinero neto y comensales (líneas con importe positivo) por origen, solo líneas aceptadas."""
    dinero, pax_resi, pax_cole = 0.0, 0, 0
    for linea in lineas:
        if linea.get("estado", "Aceptado") != "Aceptado":
            continue
        n = linea.get("n", 1)
        if linea.get("tipo") == "Devolución":
            dinero -= PRECIOS[linea["prod"]] * n
            continue
        dinero += PRECIOS[linea["prod"]] * n
        if linea.get("origen", "cole") in ("resi", "pers_resi"):
            pax_resi += n
        else:
            pax_cole += n
    return round(dinero, 2), pax_resi, pax_cole


# ---------------------------------------------------------------- hoja de cálculo anual (año de contrato)
MESES = [
    "Gener {a}",
    "Febrer {a}",
    "Març {a}",
    "Abril {a}",
    "Maig {a}",
    "Juny {a}",
    "Juliol {a}",
    "Agost {a}",
    "Setembre {a}",
    "Octubre {a}",
    "Novembre {a}",
    "Desembre {a}",
]
PARAMETROS = dict(bonif_sencer=1, bonif_mitja=1, equivalencia=0.5)  # inventados


def calcul(ruta, any_inicio, cifras=None, bonif_sencer=None, bonif_mitja=None, equivalencia=None):
    """Hoja anual de un año de contrato (enero a diciembre). cifras = {índice de fila 0..11: [sC, mC, sR, mR]}."""
    bonif_sencer = PARAMETROS["bonif_sencer"] if bonif_sencer is None else bonif_sencer
    bonif_mitja = PARAMETROS["bonif_mitja"] if bonif_mitja is None else bonif_mitja
    equivalencia = PARAMETROS["equivalencia"] if equivalencia is None else equivalencia
    cifras = cifras or {}
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Menús"
    a = any_inicio
    azul = PatternFill("solid", fgColor="EAF2FB")
    negrita = Font(bold=True)
    ws["B1"] = "Càlcul de menús · Cole + Residència"
    ws["L1"] = f"Any contracte {a} · gener – desembre {a}"
    titulos = (
        ("B", "BONIFICACIÓ CLIENT – ANY (€)"),
        ("E", "MENÚS PROFESSORS – EQ."),
        ("H", "MENÚS SENCERS – TOTAL"),
        ("J", "MITJOS MENÚS – TOTAL"),
    )
    for col, t in titulos:
        ws[col + "3"] = t
        ws[col + "3"].font = negrita
    ws["B4"], ws["E4"], ws["H4"], ws["J4"] = "=K25", "=L25", "=G25", "=H25"
    ws["B6"] = "PARÀMETRES"
    ws["C6"] = "Bonificació al client per menú sencer (€)"
    ws["G6"] = bonif_sencer
    ws["C7"] = "Bonificació al client per mitjà menú (€)"
    ws["G7"] = bonif_mitja
    ws["C8"] = "Equivalència: 1 mitjà menú = x sencer"
    ws["G8"] = equivalencia
    cabeceras = [
        "Mes",
        "Sencers\nCole",
        "Mitjos\nCole",
        "Sencers\nResi",
        "Mitjos\nResi",
        "Total\nSencers",
        "Total\nMitjos",
        "Bonif.\nSencers (€)",
        "Bonif.\nMitjos (€)",
        "Bonificació client\n(€)",
        "Menús prof.\n(eq.)",
    ]
    for c, t in zip("BCDEFGHIJKL", cabeceras, strict=True):
        ws[c + "12"] = t
        ws[c + "12"].font = negrita
        ws[c + "12"].alignment = Alignment(wrap_text=True, horizontal="center")
    for k, plantilla in enumerate(MESES):
        f = 13 + k
        ws[f"B{f}"] = plantilla.format(a=a)
        for j, c in enumerate("CDEF"):
            ws[f"{c}{f}"].fill = azul
            if k in cifras and cifras[k][j] is not None:
                ws[f"{c}{f}"] = cifras[k][j]
        ws[f"G{f}"] = f'=IF(AND(C{f}="",E{f}=""),"",C{f}+E{f})'
        ws[f"H{f}"] = f'=IF(AND(D{f}="",F{f}=""),"",D{f}+F{f})'
        ws[f"I{f}"] = f'=IF(G{f}="","",G{f}*$G$6)'
        ws[f"J{f}"] = f'=IF(H{f}="","",H{f}*$G$7)'
        ws[f"K{f}"] = f'=IF(AND(I{f}="",J{f}=""),"",I{f}+J{f})'
        ws[f"L{f}"] = f'=IF(AND(C{f}="",D{f}=""),"",C{f}+D{f}*$G$8)'
    ws["B25"] = "TOTAL ANY"
    for c in "CDEFGHIJKL":
        ws[c + "25"] = f"=SUM({c}13:{c}24)"
        ws[c + "25"].font = negrita
    ws["B27"] = f"Any de contracte: de l'1 de gener al 31 de desembre de {a}. Cel·les blaves = dades a omplir cada mes."
    for c, w in zip("ABCDEFGHIJKL", [2, 24, 11, 11, 11, 11, 11, 11, 13, 13, 14, 14], strict=True):
        ws.column_dimensions[c].width = w
    for rango in ("B3:D3", "E3:G3", "H3:I3", "J3:L3"):
        ws.merge_cells(rango)
    ws.freeze_panes = "C13"
    limpiar_meta(wb)
    wb.save(ruta)


# ---------------------------------------------------------------- pedidos diarios
CAB_PEDIDOS = [
    "Número de ticket",
    "Comensal",
    "Teléfono",
    "Email",
    "F.pedido",
    "Hora entr.",
    "Lugar entr.",
    "Ubicación",
    "Menú",
    "Observ.",
    "Estado",
]
PRIMEROS = [
    "Judías verdes con patatas al vapor",
    "Llentíes estofades amb carbassa",
    "Empedrado de alubias",
    "Sopa de pasta",
    "Crema de verduras",
]
SEGUNDOS = [
    "Pollo a la catalana",
    "Pechuga de pollo a la plancha",
    "Bistec de ternera a la plancha",
    "Merluza al horno",
    "Butifarra a la brasa",
]


def hora_pedido(fecha, hora):
    """«d/m/aaaa HH:MM:00»; una hora que no es HH:MM (caso raro de la demo) se escribe tal cual."""
    if len(hora) == 5 and hora[2] == ":":
        return f"{fecha.day}/{fecha.month}/{fecha.year} {hora}:00"
    return hora


def pedidos(ruta, comensales):
    """Excel de pedidos diarios (pestaña «Datos»): una fila por plato y un ticket por comensal.

    comensales = [dict(nombre, i: nº, fecha: date, hora: 'HH:MM', platos: [(texto, n)], estado, obs)].
    «Hora entr.» va como TEXTO «d/m/aaaa HH:MM:SS», como en una exportación típica.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Datos"
    ws.append(CAB_PEDIDOS)
    for k, c in enumerate(comensales):
        f = c["fecha"]
        for nombre_plato, n in c["platos"]:
            ws.append(
                [
                    f"DM{3000000 + k:08d}",
                    c.get("nombre", NOMBRES[c["i"] % len(NOMBRES)]) or None,
                    None,
                    correo(c["i"], "resi" if c["i"] % 3 == 0 else "cole"),
                    f"{f.year}/{f.month}/{f.day - 1 if f.day > 1 else 1} 12:05:09",
                    hora_pedido(f, c["hora"]),
                    "Menjador",
                    "Comedor",
                    nombre_plato + (f" (x{n})" if n > 1 else ""),
                    c.get("obs"),
                    c.get("estado", "Aceptado"),
                ]
            )
    limpiar_meta(wb)
    wb.save(ruta)


def dia_pedidos(fecha, n13=12, n14=18, n15=0, semilla=1, cancelados=3, sin_nombre=1, x2=1):
    """Un día de pedidos: comensales por turno (casi todos 1r + 2n), algún cancelado, sin nombre y (x2)."""
    rnd = random.Random(semilla)
    out, i = [], 0
    for hora, n in (("13:00", n13), ("14:00", n14), ("15:00", n15)):
        for _ in range(n):
            platos = [(rnd.choice(PRIMEROS), 1), (rnd.choice(SEGUNDOS), 1)]
            r = rnd.random()
            if r < 0.2:
                platos = platos[:1]
            elif r < 0.4:
                platos = platos[1:]
            out.append(dict(i=i, fecha=fecha, hora=hora, platos=platos))
            i += 1
    for k in range(min(sin_nombre, len(out))):
        out[k]["nombre"] = None
    for k in range(min(x2, len(out))):
        out[-1 - k]["platos"] = [(out[-1 - k]["platos"][-1][0], 2)]
    for k in range(cancelados):
        platos = [(rnd.choice(PRIMEROS), 1), (rnd.choice(SEGUNDOS), 1)]
        out.append(dict(i=i + k, fecha=fecha, hora="13:00", platos=platos, estado="Cancelado"))
    return out
