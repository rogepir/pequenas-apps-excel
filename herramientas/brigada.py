"""Sistema visual «Brigada» para los Excels de demostración que generan las apps.

Uso: from brigada import registrar_estilos, lienzo, kpi, pestana, imprimir, leyenda, limpiar_meta
"""

from openpyxl.styles import Alignment, Border, Font, NamedStyle, PatternFill, Side

FONT = 'Aptos'
C = dict(
    GRAFITO='22262B',
    G600='5C646C',
    G200='E1E4E7',
    G100='E9ECEE',
    G75='EEF0F2',
    G50='F4F6F7',
    TEAL='1F6F6A',
    TEAL_OSC='174F4B',
    TEAL_CL='E3EFEE',
    TEAL_BAR='7FB5B0',
    ENT_BG='EAF2FB',
    ENT_TX='1D4F91',
    ENT_BD='B9D0EC',
    SUP_BG='FFF4D6',
    SUP_BD='E8C766',
    OK='2E7D4F',
    AMBAR='B07A12',
    ROJO='C0392B',
    AL_BG='FBE4E1',
    AL_TX='9B2C20',
    AL_BD='F0B6AE',
)


def fill(h):
    return PatternFill('solid', start_color=h, end_color=h)


def thin(h):
    return Side(style='thin', color=h)


EUR2 = '#,##0.00 €;(#,##0.00 €);"–"'
EUR3 = '#,##0.000 €;(#,##0.000 €);"–"'
PCT = '0.0%;(0.0%);"–"'
NUM = '#,##0;(#,##0);"–"'
QTY = '#,##0.000;(#,##0.000);"–"'
HRS = '0.0" h";(0.0" h");"–"'


def registrar_estilos(wb):
    def ns(name, fg, bg=None, bold=False, size=10, border=None):
        s = NamedStyle(name=name)
        s.font = Font(name=FONT, size=size, bold=bold, color=fg)
        if bg:
            s.fill = fill(bg)
        if border:
            s.border = border
        s.alignment = Alignment(vertical='center')
        if name not in wb.named_styles:
            wb.add_named_style(s)

    def box(h):
        return Border(left=thin(h), right=thin(h), top=thin(h), bottom=thin(h))

    under = Border(bottom=thin(C['G75']))
    ns('br_entrada', C['ENT_TX'], C['ENT_BG'], border=box(C['ENT_BD']))
    ns('br_formula', C['GRAFITO'], border=under)
    ns('br_enlace', C['TEAL'], border=under)
    ns('br_supuesto', C['ENT_TX'], C['SUP_BG'], border=box(C['SUP_BD']))
    ns('br_subtotal', C['TEAL_OSC'], C['TEAL_CL'], bold=True)
    ns('br_total', 'FFFFFF', C['TEAL'], bold=True, size=11)
    ns('br_alerta', C['AL_TX'], C['AL_BG'], bold=True, border=box(C['AL_BD']))
    ns(
        'br_cabecera',
        C['GRAFITO'],
        C['G100'],
        bold=True,
        size=9,
        border=Border(bottom=Side(style='medium', color=C['GRAFITO'])),
    )
    ns('br_seccion', C['G600'], C['G50'], bold=True, size=8, border=Border(bottom=thin(C['G200'])))
    ns('br_texto', C['GRAFITO'], border=under)


def lienzo(ws, titulo, subtitulo, ultima_col):
    ws.sheet_view.showGridLines = False
    ws.column_dimensions['A'].width = 2
    ws.row_dimensions[1].height = 34
    ws.row_dimensions[2].height = 8
    for col in range(2, ultima_col + 1):
        ws.cell(1, col).fill = fill(C['GRAFITO'])
    t = ws.cell(1, 2, titulo)
    t.font = Font(name=FONT, size=18, bold=True, color='FFFFFF')
    t.alignment = Alignment(vertical='center', indent=1)
    s = ws.cell(1, ultima_col, subtitulo)
    s.font = Font(name=FONT, size=9, color='AEB4BB')
    s.alignment = Alignment(horizontal='right', vertical='center')


def kpi(ws, col, etiqueta, formula, fmt, alerta=False, span=1):
    acc = C['ROJO'] if alerta else C['TEAL']
    if span > 1:
        ws.merge_cells(start_row=3, start_column=col, end_row=3, end_column=col + span - 1)
        ws.merge_cells(start_row=4, start_column=col, end_row=4, end_column=col + span - 1)
    for cc in range(col, col + span):
        for r in (3, 4):
            ws.cell(r, cc).fill = fill(C['G50'])
        ws.cell(3, cc).border = Border(top=Side(style='thick', color=acc))
    e = ws.cell(3, col, etiqueta.upper())
    v = ws.cell(4, col, formula)
    e.font = Font(name=FONT, size=8, color=C['G600'])
    e.alignment = Alignment(indent=1, vertical='center')
    v.font = Font(name=FONT, size=18, bold=True, color=acc if alerta else C['GRAFITO'])
    v.number_format = fmt
    v.alignment = Alignment(indent=1, vertical='center')
    ws.row_dimensions[4].height = 28
    ws.row_dimensions[5].height = 10


TAB = {'Índice': C['GRAFITO'], 'Maestros': C['G600'], 'Producto': C['AMBAR'], 'Resultados': C['TEAL']}


def pestana(ws, rol):
    ws.sheet_properties.tabColor = TAB[rol]


def imprimir(ws, ultima, cab_row, land=True):
    ws.page_setup.orientation = 'landscape' if land else 'portrait'
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_options.horizontalCentered = True
    ws.page_margins.left = ws.page_margins.right = 0.4
    ws.page_margins.top = ws.page_margins.bottom = 0.5
    ws.print_title_rows = f'{cab_row}:{cab_row}'
    ws.print_area = f'B1:{ultima}'
    ws.oddFooter.left.text = '&A'
    ws.oddFooter.center.text = 'Página &P de &N'
    ws.oddFooter.right.text = '&D'


def leyenda(ws, row, col, txt):
    c = ws.cell(row, col, txt)
    c.font = Font(name=FONT, size=8, color=C['G600'])


def limpiar_meta(wb):
    """Deja como autor «Demo» y borra cualquier otro dato del archivo."""
    p = wb.properties
    p.creator = 'Demo'
    p.lastModifiedBy = 'Demo'
    p.title = None
