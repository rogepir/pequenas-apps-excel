"""Genera los Excel de la carpeta demo/ y el documento con lo que debe salir en cada caso.

Todo es inventado (nombres, correos, centros y precios) e imita exportaciones típicas de programas de gestión.
Las cifras esperadas se calculan aquí, a partir de las líneas con las que se genera cada archivo;
nunca se leen de lo que devuelve la app. También se escribe demo/esperado.json, que lee
pruebas/pantalla-demo.prueba.js.

Uso (desde la carpeta de la app):  python3 herramientas/generar_excels.py
"""

import json
import random
import re
import sys
from decimal import ROUND_HALF_EVEN, Decimal
from pathlib import Path

import openpyxl

sys.dont_write_bytecode = True
AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
import excels_prueba as ex  # noqa: E402

D = ex.D
APP = AQUI.parent
SALIDA = APP / "demo"
SALIDA.mkdir(exist_ok=True)
ESPERADO = {}  # lo que lee la prueba de pantalla
LINEAS = []  # líneas del documento de resultados esperados


def n(cifras):
    return " / ".join(str(x) for x in cifras)


def eur(x):
    """1234.5 -> '1.234,50' (redondeo «al par» como la app)."""
    q = Decimal(repr(round(x, 6))).quantize(Decimal("0.01"), rounding=ROUND_HALF_EVEN)
    entero, dec = f"{q:.2f}".split(".")
    miles = f"{int(entero):,}".replace(",", ".")
    return f"{miles},{dec}"


PARAMS_TEXTO = " / ".join(eur(v) for v in ex.PARAMETROS.values())


def titulo(t):
    LINEAS.append("\n## " + t + "\n")


LINEAS.append("# Archivos de demo · lo que debe salir en cada caso\n")
LINEAS.append(
    "**Todo es inventado** (nombres, correos, centros y precios). Los archivos imitan "
    "exportaciones típicas de programas de gestión "
    "(exportación de ventas, pedidos diarios, guía de servir y hoja de cálculo anual). "
    "Las cifras esperadas se calculan al generar cada archivo (`herramientas/generar_excels.py`), no "
    "leyendo lo que "
    "devuelve la app. Para probar: abre `index.html` y arrastra los archivos a cada pantalla.\n"
)

# ================================================================ 1 · ventas del mes + hoja anual
titulo("1 · Números final de mes")
LINEAS.append(
    "Abre **Números final de mes** y arrastra a la vez el archivo de ventas y la hoja de cálculo anual. "
    "Se descarga un `…_actualitzat_….xlsx`; el original no se toca. Solo cambian las 4 celdas azules "
    "del mes.\n"
)
nov = ex.mes_ventas(D(2026, 11, 2), D(2026, 11, 30), semilla=5)
ex.ventas(SALIDA / "V1_Ventas_noviembre_2026.xlsx", nov)
e_nov = ex.cuenta(nov)
dinero, pax_resi, pax_cole = ex.totales(nov)
ene = ex.mes_ventas(D(2027, 1, 4), D(2027, 1, 29), semilla=6)
fin_any = [
    dict(entrega=D(2026, 12, 30), prod="completo", i=1, origen="cole"),
    dict(entrega=D(2026, 12, 30), prod="primero", i=2, origen="resi"),
]
ex.ventas(SALIDA / "V2_Ventas_enero_2027_con_2_dias_de_diciembre.xlsx", ene + fin_any)
e_ene, e_fin_any = ex.cuenta(ene), ex.cuenta(fin_any)
dic = ex.mes_ventas(D(2026, 12, 1), D(2026, 12, 31), semilla=7)
rezagos = [
    dict(entrega=D(2026, 11, 30), prod="completo", i=1, origen="cole"),
    dict(entrega=D(2026, 11, 30), prod="completo", i=2, origen="resi"),
    dict(entrega=D(2026, 11, 30), prod="segundo", i=3, origen="cole"),
]
ex.ventas(SALIDA / "V3_Ventas_diciembre_2026_con_3_dias_de_noviembre.xlsx", dic + rezagos)
e_dic, e_rez = ex.cuenta(dic), ex.cuenta(rezagos)
ex.calcul(
    SALIDA / "C1_Calcul_2026_hasta_octubre.xlsx",
    2026,
    {k: [200 + 10 * k, 40 + k, 50 + k, 60 + 2 * k] for k in range(10)},
)
ex.calcul(SALIDA / "C2_Calcul_2027_vacio.xlsx", 2027, {})
ESPERADO["ventas_nov"] = dict(desglose=e_nov, dinero=dinero, pax_resi=pax_resi, pax_cole=pax_cole)
ESPERADO["ventas_ene"] = dict(gener=e_ene, desembre=e_fin_any)
ESPERADO["ventas_dic"] = dict(desglose=e_dic, novembre=e_rez)

LINEAS.append("| Archivos | Debe salir |\n|---|---|")
LINEAS.append(
    "| `V1_Ventas_noviembre_2026` + `C1_Calcul_2026_hasta_octubre` | Desglose **Novembre 2026** "
    "(año de contrato "
    f"2026): sencers Cole / mitjos Cole / sencers Resi / mitjos Resi = **{n(e_nov)}**. Dinero neto "
    f"**{eur(dinero)} €**; comensales: **{pax_resi}** de la residencia y **{pax_cole}** del colegio. "
    f"Estado «buit al "
    "full». Acumulado del año: de enero a octubre ya llenos + noviembre «nou». Al descargar solo cambian "
    "C23:F23. Avisa de 1 correo desconocido (`persona009@extern.demo.example`, que cuenta como "
    "colegio); los "
    "correos `persona1@demo.example` y `persona3@demo.example` ya están en la lista de "
    "datos/correus-base.js. |"
)
LINEAS.append(
    "| `V2_Ventas_enero_2027_con_2_dias_de_diciembre` + `C2_Calcul_2027_vacio` | **El archivo cruza el "
    "cambio de año.** Principal: **Gener 2027** del contrato **2027** = "
    f"**{n(e_ene)}**. Además aparece **Desembre 2026** (entregas del 30/12) = **{n(e_fin_any)}**, sin "
    "marcar, y avisa de que falta la hoja de 2026. Enero se puede aplicar ya. |"
)
LINEAS.append(
    "| `V2…` + `C2…` + `C1…` (los tres a la vez) | Si marcas también diciembre, se descargan **dos** "
    "archivos: en C2 se rellena la fila 13 («Gener 2027») y en C1 la fila 24 («Desembre 2026»). |"
)
LINEAS.append(
    "| `V3_Ventas_diciembre_2026_con_3_dias_de_noviembre` + `C1…` | Principal: **Desembre 2026** = "
    f"**{n(e_dic)}**. Además aparece **Novembre 2026** (entregas del 30/11) = **{n(e_rez)}**, **sin "
    f"marcar** (no "
    "es el mes principal) y con aviso: no se aplica si no lo marcas. |"
)
LINEAS.append(
    "| `V1…` + `C1…` y luego «Descarrega» dos veces | La 2.ª vez dice «El full ja està al dia» "
    "(igual que lo que "
    "acabas de escribir) y deja descargar una copia. |"
)
LINEAS.append(
    "\n*Cómo se calculó:* cada archivo se genera con líneas conocidas (día, origen Cole/Resi, tipo "
    "de menú, "
    "devoluciones que restan, cancelados que no cuentan, bocadillos que no son menús). La fecha de "
    "cada venta es la "
    "**Fecha Entrega**. Las devoluciones restan y los cancelados no cuentan. Los precios son inventados "
    f"(menú completo {eur(ex.PRECIOS['completo'])} €, medio menú {eur(ex.PRECIOS['primero'])} / "
    f"{eur(ex.PRECIOS['segundo'])} €, bocadillo {eur(ex.PRECIOS['bocata'])} €) y los parámetros de la "
    f"hoja anual también ({PARAMS_TEXTO}).\n"
)

# ================================================================ 2 · pedidos diarios
titulo("2 · Menús menjador")
LINEAS.append(
    "Abre **Menús menjador** y arrastra el archivo de pedidos. La primera vez pregunta qué plato es "
    "1r y cuál 2n "
    "(viene sugerido: pulsa **Desa**). Después **Previsualitza i imprimeix**: verás cada hoja en A4 "
    "con la letra "
    "ya ajustada.\n"
)
mie = ex.dia_pedidos(D(2026, 11, 25), n13=12, n14=18, n15=0, semilla=11)
vie = ex.dia_pedidos(D(2026, 11, 27), n13=14, n14=20, n15=6, semilla=21)
gran = ex.dia_pedidos(D(2026, 11, 26), n13=90, n14=90, semilla=31, cancelados=5)
raros = ex.dia_pedidos(D(2026, 11, 26), n13=8, n14=0, n15=0, semilla=41, cancelados=4, sin_nombre=3, x2=3)
raros.append(
    dict(
        i=30,
        fecha=D(2026, 11, 26),
        hora="13:00",
        platos=[("Paella de marisc", 1)],
        nombre="Comensal Hora Rara",
    )
)
raros.append(
    dict(
        i=31,
        fecha=D(2026, 11, 26),
        hora="cap hora",
        platos=[("Sopa de pasta", 1)],
        nombre="Comensal Sin Hora",
    )
)
ex.pedidos(SALIDA / "P1_Pedidos_miercoles_normal.xlsx", mie)
ex.pedidos(SALIDA / "P2_Pedidos_viernes_con_bistec.xlsx", vie)
ex.pedidos(SALIDA / "P3_Pedidos_dia_grande_90_por_turno.xlsx", gran)
ex.pedidos(SALIDA / "P4_Pedidos_casos_raros.xlsx", raros)


def aceptados(lista, hora=None):
    return [
        c for c in lista if c.get("estado", "Aceptado") == "Aceptado" and (hora is None or c["hora"] == hora)
    ]


def bistec(lista):
    out = {}
    for c in aceptados(lista):
        if any("Bistec" in t for t, _ in c["platos"]):
            out[c["hora"]] = out.get(c["hora"], 0) + 1
    return out


def por_hora(lista, horas):
    return [len(aceptados(lista, h)) for h in horas]


ESPERADO["pedidos"] = dict(
    mie=dict(total=len(aceptados(mie)), horas=por_hora(mie, ("13:00", "14:00"))),
    vie=dict(total=len(aceptados(vie)), horas=por_hora(vie, ("13:00", "14:00", "15:00")), bistec=bistec(vie)),
    gran=dict(total=len(aceptados(gran)), horas=por_hora(gran, ("13:00", "14:00"))),
)
LINEAS.append("| Archivo | Debe salir |\n|---|---|")
LINEAS.append(
    f"| `P1_Pedidos_miercoles_normal` | Fecha **25/11/2026 (dimecres)**. **{len(aceptados(mie))} "
    f"comensales** (los "
    f"cancelados no cuentan). Hojas: **Cuina** + **Menjador 13:00** ({len(aceptados(mie, '13:00'))} "
    f"comensales) + "
    f"**Menjador 14:00** ({len(aceptados(mie, '14:00'))}). **No** sale la de bistec. En el comedor, "
    f"cada comensal con "
    "su «1r …» y «2n …» (o «–») por orden alfabético; los sin nombre salen con la parte del correo "
    "(«Persona000»). |"
)
b = bistec(vie)
LINEAS.append(
    "| `P2_Pedidos_viernes_con_bistec` | Fecha **27/11/2026 (divendres)** → la casilla «Inclou el "
    "full de bistec» "
    f"sale marcada. Hojas: Cuina, Menjador 13:00 ({len(aceptados(vie, '13:00'))}), 14:00 "
    f"({len(aceptados(vie, '14:00'))}), 15:00 ({len(aceptados(vie, '15:00'))}) y **Bistec** con solo "
    f"quien pidió "
    f"bistec: **{' / '.join(str(b.get(h, 0)) for h in ('13:00', '14:00', '15:00'))}** (13:00 / 14:00 "
    f"/ 15:00), "
    "separado por hora. |"
)
LINEAS.append(
    "| `P3_Pedidos_dia_grande_90_por_turno` | **90 comensales** a las 13:00 y 90 a las 14:00. Cada hoja "
    "de comedor cabe "
    "en **un solo A4** con la letra baja (unos 8–9 pt, 2 columnas). La de cocina también en un A4. |"
)
LINEAS.append(
    "| `P4_Pedidos_casos_raros` | Casos raros: 4 cancelados fuera; 3 sin nombre (salen con el "
    "correo); 3 con «(x2)» "
    "(salen «(x2)» y en cocina cuentan doble); un plato **«Paella de marisc»** que pregunta el tipo (sin "
    "sugerencia: tú decides); un comensal con **hora ilegible** («cap hora») → aviso «Hora no "
    "reconeguda» y hoja "
    "aparte «Menjador Hora no reconeguda». |"
)
LINEAS.append(
    "\nPara el **ajuste a una página**: en la vista previa, bajo cada hoja pone «Lletra N pt · M "
    "columnes · cap en 1 "
    "full A4». Si una hoja no cupiera ni con la letra mínima legible, avisa y la reparte en varios "
    "A4 (no se pierde "
    "ninguna línea). Desmarca la casilla de una hoja para no imprimirla.\n"
)

# ================================================================ 3 · guía de servir (extras de desayuno)
titulo("3 · Números esmorzar")
# Cada texto de la guía con los extras que DEBE cobrar (lo que sobra de una bebida y un sólido incluidos).
POOL = {
    "LLET + PA + FORMATGE": [],
    "C/LLET + EMBOTIT + PA MOTLLE": [],
    "CEREALS + LLET + CACAU": [],
    "TE + 2 GALETES + MERMELADA": ["MERMELADA"],
    "LLET SOJA + PA + PERNILL DOLÇ": [],
    "CAFE + MAGDALENA + IOGURT": ["IOGURT"],
    "LLET + ENTREPA PERNIL": [],
    "CAFE SOLUBLE + PA + FORMATGET + KIWI": ["KIWI"],
    "LLET S/LACTOSA + GALETES + NATILLAS": ["NATILLAS"],  # no está en el tarifario: precio genérico
    "CACAU + PA MOTLLE + MANTEGA + SUPLEMENT": [],
    "LLET SENSE LACTOSA + 2 PLATAN": ["PLATAN", "PLATAN"],
    "LLET + PA": [],
    "TE + GALETES": [],
}
FILLA = [
    ("LLET + PA + FILLA", "LLET + PA"),
    ("TE + GALETES + FILLA IOGURT", "TE + GALETES"),
    ("LLET + PA + PERNILL + FILLA", "LLET + PA + PERNILL"),
]
PLANTAS = [f"Planta {k}" for k in range(1, 5)]
PRECIO_GENERICO = 1  # el de la pantalla por defecto
PRECIO_SEMANAL = {"XOCOLATINA": 1, "XOCOLATA": 1, "BOLLITO": 1, "PASTA": 1}  # los de la app
MES, ANY = 10, 2026  # noviembre (0-11)
DIAS, SEMANAS = 30, round(30 / 7, 4)


def tarifario():
    texto = (APP / "datos" / "tarifari-base.js").read_text(encoding="utf-8")
    pares = re.findall(r"(?:'([^']+)'|\b([A-Z]+)):\s*([0-9.]+)", texto)
    return {(a or b): float(v) for a, b, v in pares}


def precio_de(nombre, tarifa):
    """Gana el nombre más largo del tarifario contenido en el extra; si no hay, el precio genérico."""
    claves = [k for k in tarifa if k in nombre]
    if not claves:
        return PRECIO_GENERICO, False
    return tarifa[max(claves, key=len)], True


def guia(ruta, con_filla):
    """Escribe la guía y devuelve lo que debe salir (residentes y total por planta, extras no reconocidos)."""
    rnd = random.Random(77)
    tarifa = tarifario()
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    cab = [
        "RESIDENT",
        "DIETA",
        "ESMORZARS",
        "XOCOLATINA",
        "BOLLITO",
        "XOCOLATA",
        "PASTA",
        "SUC / GELATINA",
        "DINAR 1r",
        "DINAR 2n",
        "OBSERVACIONS ESMORZARS",
    ]
    plantas, no_reconocidos, n_filla = {}, [], 0
    for pl in PLANTAS:
        ws = wb.create_sheet(pl)
        ws.append(["GUIA DE SERVIR · " + pl.upper()])
        ws.append([])
        ws.append(cab)
        for i in range(rnd.randint(9, 12)):
            texto = rnd.choice(list(POOL))
            extras = POOL[texto]
            if i in (1, 4) and pl in ("Planta 1", "Planta 3", "Planta 4"):
                con, sin = FILLA[(i + len(pl)) % len(FILLA)]
                texto = con if con_filla else sin
                extras = []  # lo marcado FILLA no se cobra
                n_filla += 1 if con_filla else 0
            semanales = [
                rnd.choice([None, None, 1, 2]),
                rnd.choice([None, None, 1]),
                rnd.choice([None, None, 1]),
                rnd.choice([None, None, 1, 2]),
            ]
            dieta = rnd.choice(["Basal", "Diabètica", "Turmix", None])
            ws.append(
                [
                    f"Resident P{pl.split()[-1]}-{i + 1:02d}",
                    dieta,
                    texto,
                    *semanales,
                    None,
                    "x",
                    "y",
                    None,
                ]
            )
            diario = 0.0
            for e in extras:
                p, conocido = precio_de(e, tarifa)
                diario += p
                if not conocido and e not in no_reconocidos:
                    no_reconocidos.append(e)
            semanal = sum(
                (q or 0) * PRECIO_SEMANAL[c]
                for q, c in zip(semanales, ["XOCOLATINA", "BOLLITO", "XOCOLATA", "PASTA"], strict=True)
            )
            p = plantas.setdefault(pl, dict(residents=0, total=0.0))
            p["residents"] += 1
            p["total"] += diario * DIAS + semanal * SEMANAS
        ws.append(["TOTAL"] + [None] * 10)
    for extra in ("CUINA", "INSTRUCCIONS"):
        wb.create_sheet(extra).append(["no es una planta"])
    ex.limpiar_meta(wb)
    wb.save(ruta)
    total = sum(p["total"] for p in plantas.values())
    return dict(
        residents=sum(p["residents"] for p in plantas.values()),
        total=round(total, 2),
        plantas={k: dict(residents=v["residents"], total=round(v["total"], 2)) for k, v in plantas.items()},
        no_reconocidos=no_reconocidos,
        filla=n_filla,
    )


g1 = guia(SALIDA / "G1_Guia_de_servir_noviembre_2026.xlsx", False)
g2 = guia(SALIDA / "G2_Guia_de_servir_con_FILLA.xlsx", True)
ESPERADO["guia"] = dict(g1=g1, g2=g2, mes=MES, any=ANY, precio=PRECIO_GENERICO)
LINEAS.append(
    f"Elige **Novembre**, año **2026**, precio genérico **{eur(PRECIO_GENERICO)} €** y arrastra la "
    f"guía. Pestañas de "
    "planta: Planta 1 … Planta 4. Se ignoran `CUINA` e `INSTRUCCIONS`, que no son plantas. "
    "Todos los precios del tarifario "
    "(`datos/tarifari-base.js`) son inventados.\n"
)
LINEAS.append("| Archivo | Debe salir |\n|---|---|")
por_planta = "; ".join(f"{k}: {v['residents']} res. {eur(v['total'])} €" for k, v in g1["plantas"].items())
LINEAS.append(
    f"| `G1_Guia_de_servir_noviembre_2026` | **{g1['residents']} residentes**, facturación total "
    f"**{eur(g1['total'])} €** (Novembre = 30 días, 4,2857 semanas). Por planta: {por_planta}. Extras "
    f"que no "
    f"están en el tarifario y se cobran al precio genérico: {', '.join(g1['no_reconocidos'])}. |"
)
LINEAS.append(
    f"| `G2_Guia_de_servir_con_FILLA` | Algunos residentes llevan productos marcados **FILLA** "
    f"({g2['filla']} en "
    f"total): se ven con precio 0 y **no se cobran**. Total **{eur(g2['total'])} €** ({g2['residents']} "
    "residentes), igual que G1, y avisa de que hay productos FILLA. |"
)
LINEAS.append(
    "\n*Cómo se calculó:* para cada texto de desayuno de la guía se anotó a mano qué extras se "
    "cobran (lo que sobra "
    "de una bebida y un sólido incluidos), se buscó su precio en el tarifario (gana el nombre más "
    "largo contenido) "
    "y se multiplicó por los días del mes; los extras semanales, por las semanas.\n"
)

LINEAS.append(
    "\n---\nGenerado por `herramientas/generar_excels.py`; los archivos se pueden regenerar cuando "
    "haga falta.\n"
)
(SALIDA / "RESULTADOS_ESPERADOS.md").write_text("\n".join(LINEAS), encoding="utf-8")
(SALIDA / "esperado.json").write_text(json.dumps(ESPERADO, indent=2, ensure_ascii=False), encoding="utf-8")
print("ok:", len(list(SALIDA.glob("*.xlsx"))), "Excel + RESULTADOS_ESPERADOS.md + esperado.json")
