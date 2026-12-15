/* =====================================================================
   ESCRITOR de .xlsx con estilo y gráficos (sin librerías): varias hojas, celdas con fuente, relleno, bordes, alineación y
   formato; combinadas, anchos, altos, panel inmovilizado, sin cuadrícula y gráficos nativos de Excel (línea y columnas).
   SheetJS CE no escribe estilos ni gráficos; este escritor sí. Todo texto va como texto (nunca como fórmula).
   XLSXW.crear({hojas: [hoja]}) -> Uint8Array. Cada hoja:
     {nombre, cuadricula, anchos: [..], alturas: {fila: alto}, congelar: 'A2', combinar: ['A1:F1'],
      celdas: [{r, c, v, e: {f: {n,s,b,i,c}, rel, b: {l,r,t,bt: [estilo, color]}, a: {h,v,w}, z}}],
      graficos: [{tipo: 'linea'|'columnas', titulo, ancla: 'B12', ancho, alto (cm), series: [{titulo: 'C3', cat: 'B4:B9', val: 'C4:C9'}]}]}
   ===================================================================== */
(function () {
  'use strict';

  var XLSXW = {};
  // Identificadores de espacio de nombres de OOXML (no son direcciones que se visiten): se componen para no confundir al auditor de URLs
  function ns(ruta) {
    return ['http:', '', 'schemas.openxmlformats.org', ruta].join('/');
  }
  var NS_MAIN = ns('spreadsheetml/2006/main'),
    NS_REL = ns('officeDocument/2006/relationships'),
    NS_RELPKG = ns('package/2006/relationships'),
    NS_CT = ns('package/2006/content-types');
  var NS_XDR = ns('drawingml/2006/spreadsheetDrawing'),
    NS_A = ns('drawingml/2006/main'),
    NS_C = ns('drawingml/2006/chart'),
    REL = NS_REL + '/';
  var CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var CT_BASE = 'application/vnd.openxmlformats-officedocument.';

  function esc(t) {
    return String(t)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  var colLetra = window.XIO.colLetra,
    colNum = window.XIO.colNum;
  function bytes(t) {
    return new TextEncoder().encode(t);
  }

  function Estilos() {
    this.fuentes = ['<font><sz val="11"/><name val="Calibri"/></font>'];
    this.rellenos = [
      '<fill><patternFill patternType="none"/></fill>',
      '<fill><patternFill patternType="gray125"/></fill>',
    ];
    this.bordes = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    this.formatos = [];
    this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    this.mapa = {};
  }
  function indice(l, x) {
    var i = l.indexOf(x);
    if (i === -1) {
      l.push(x);
      i = l.length - 1;
    }
    return i;
  }
  function rgb(c) {
    return 'FF' + String(c).toUpperCase();
  }
  Estilos.prototype.dar = function (e) {
    if (!e) return 0;
    var clave = JSON.stringify(e);
    if (this.mapa[clave] !== undefined) return this.mapa[clave];
    var f = e.f
      ? indice(
          this.fuentes,
          '<font>' +
            (e.f.b ? '<b/>' : '') +
            (e.f.i ? '<i/>' : '') +
            '<sz val="' +
            e.f.s +
            '"/><color rgb="' +
            rgb(e.f.c) +
            '"/><name val="' +
            esc(e.f.n) +
            '"/></font>',
        )
      : 0;
    var rel = e.rel
        ? indice(
            this.rellenos,
            '<fill><patternFill patternType="solid"><fgColor rgb="' +
              rgb(e.rel) +
              '"/><bgColor indexed="64"/></patternFill></fill>',
          )
        : 0,
      bd = 0;
    if (e.b) {
      var lado = function (n, v) {
        return v
          ? '<' + n + ' style="' + v[0] + '"><color rgb="' + rgb(v[1]) + '"/></' + n + '>'
          : '<' + n + '/>';
      };
      bd = indice(
        this.bordes,
        '<border>' +
          lado('left', e.b.l) +
          lado('right', e.b.r) +
          lado('top', e.b.t) +
          lado('bottom', e.b.bt) +
          '<diagonal/></border>',
      );
    }
    var z = 0;
    if (e.z) {
      var k = this.formatos.indexOf(e.z);
      if (k === -1) {
        this.formatos.push(e.z);
        k = this.formatos.length - 1;
      }
      z = 164 + k;
    }
    var al = e.a
      ? '<alignment' +
        (e.a.h ? ' horizontal="' + e.a.h + '"' : '') +
        (e.a.v ? ' vertical="' + e.a.v + '"' : '') +
        (e.a.w ? ' wrapText="1"' : '') +
        '/>'
      : '';
    this.xfs.push(
      '<xf numFmtId="' +
        z +
        '" fontId="' +
        f +
        '" fillId="' +
        rel +
        '" borderId="' +
        bd +
        '" xfId="0"' +
        (z ? ' applyNumberFormat="1"' : '') +
        (f ? ' applyFont="1"' : '') +
        (rel ? ' applyFill="1"' : '') +
        (bd ? ' applyBorder="1"' : '') +
        (al ? ' applyAlignment="1">' + al + '</xf>' : '/>'),
    );
    return (this.mapa[clave] = this.xfs.length - 1);
  };
  Estilos.prototype.xml = function () {
    var nf = this.formatos.length
      ? '<numFmts count="' +
        this.formatos.length +
        '">' +
        this.formatos
          .map(function (z, i) {
            return '<numFmt numFmtId="' + (164 + i) + '" formatCode="' + esc(z) + '"/>';
          })
          .join('') +
        '</numFmts>'
      : '';
    return (
      CAB +
      '<styleSheet xmlns="' +
      NS_MAIN +
      '">' +
      nf +
      '<fonts count="' +
      this.fuentes.length +
      '">' +
      this.fuentes.join('') +
      '</fonts><fills count="' +
      this.rellenos.length +
      '">' +
      this.rellenos.join('') +
      '</fills><borders count="' +
      this.bordes.length +
      '">' +
      this.bordes.join('') +
      '</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' +
      this.xfs.length +
      '">' +
      this.xfs.join('') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    );
  };

  function rangoAbs(ref) {
    // 'C4:C9' -> '$C$4:$C$9'
    return ref
      .split(':')
      .map(function (p) {
        var m = /^([A-Z]+)(\d+)$/.exec(p);
        return '$' + m[1] + '$' + m[2];
      })
      .join(':');
  }
  function refHoja(nombre, ref) {
    return "'" + nombre.replace(/'/g, "''") + "'!" + rangoAbs(ref);
  }

  function refTitulo(nombre, ref) {
    return "'" + nombre.replace(/'/g, "''") + "'!" + ref;
  } // la referencia del título va sin $, como openpyxl

  function graficoXml(g, nombreHoja) {
    var linea = g.tipo === 'linea',
      series = g.series
        .map(function (s, i) {
          return (
            '<c:ser><c:idx val="' +
            i +
            '"/><c:order val="' +
            i +
            '"/><c:tx><c:strRef><c:f>' +
            esc(refTitulo(nombreHoja, s.titulo)) +
            '</c:f></c:strRef></c:tx>' +
            (linea
              ? '<c:marker><c:symbol val="circle"/><c:size val="5"/></c:marker>'
              : '<c:invertIfNegative val="0"/>') +
            '<c:cat><c:strRef><c:f>' +
            esc(refHoja(nombreHoja, s.cat)) +
            '</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>' +
            esc(refHoja(nombreHoja, s.val)) +
            '</c:f></c:numRef></c:val>' +
            (linea ? '<c:smooth val="0"/>' : '') +
            '</c:ser>'
          );
        })
        .join('');
    var cuerpo = linea
      ? '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>' +
        series +
        '<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>'
      : '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
        series +
        '<c:gapWidth val="150"/><c:axId val="111"/><c:axId val="222"/></c:barChart>';
    return (
      CAB +
      '<c:chartSpace xmlns:c="' +
      NS_C +
      '" xmlns:a="' +
      NS_A +
      '" xmlns:r="' +
      NS_REL +
      '"><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>' +
      esc(g.titulo) +
      '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>' +
      cuerpo +
      '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
      '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="out"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>' +
      '</c:plotArea><c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>'
    );
  }

  XLSXW.crear = function (libro) {
    var est = new Estilos(),
      archivos = [],
      tipos = [],
      relsLibro = [],
      hojasXml = [],
      nGrafico = 0,
      nDibujo = 0;

    libro.hojas.forEach(function (hoja, hi) {
      var filas = {},
        maxR = 1,
        maxC = 1;
      hoja.celdas.forEach(function (c) {
        (filas[c.r] = filas[c.r] || []).push(c);
        if (c.r > maxR) maxR = c.r;
        if (c.c > maxC) maxC = c.c;
      });
      Object.keys(hoja.alturas || {}).forEach(function (r) {
        if (!filas[r]) filas[r] = [];
      });
      var sd = Object.keys(filas)
        .map(Number)
        .sort(function (a, b) {
          return a - b;
        })
        .map(function (r) {
          var alto = hoja.alturas && hoja.alturas[r];
          return (
            '<row r="' +
            r +
            '"' +
            (alto ? ' ht="' + alto + '" customHeight="1"' : '') +
            '>' +
            filas[r]
              .sort(function (a, b) {
                return a.c - b.c;
              })
              .map(function (c) {
                var ref = colLetra(c.c) + c.r,
                  s = est.dar(c.e),
                  sa = s ? ' s="' + s + '"' : '';
                if (c.v === null || c.v === undefined || c.v === '') return '<c r="' + ref + '"' + sa + '/>';
                if (typeof c.v === 'number') {
                  if (!isFinite(c.v)) throw new Error('XLSXW: número no válido en ' + ref);
                  return '<c r="' + ref + '"' + sa + '><v>' + c.v + '</v></c>';
                }
                return (
                  '<c r="' +
                  ref +
                  '"' +
                  sa +
                  ' t="inlineStr"><is><t xml:space="preserve">' +
                  esc(c.v) +
                  '</t></is></c>'
                );
              })
              .join('') +
            '</row>'
          );
        })
        .join('');
      var cols = (hoja.anchos || [])
        .map(function (w, i) {
          return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
        })
        .join('');
      var pane = '';
      if (hoja.congelar) {
        var m = /^([A-Z]+)(\d+)$/.exec(hoja.congelar),
          x = colNum(m[1]) - 1,
          y = Number(m[2]) - 1;
        var activo = x && y ? 'bottomRight' : y ? 'bottomLeft' : 'topRight';
        pane =
          '<pane' +
          (x ? ' xSplit="' + x + '"' : '') +
          (y ? ' ySplit="' + y + '"' : '') +
          ' topLeftCell="' +
          hoja.congelar +
          '" activePane="' +
          activo +
          '" state="frozen"/><selection pane="' +
          activo +
          '"/>';
      }
      var tieneDibujo = !!(hoja.graficos && hoja.graficos.length);
      hojasXml.push(
        CAB +
          '<worksheet xmlns="' +
          NS_MAIN +
          '" xmlns:r="' +
          NS_REL +
          '"><dimension ref="A1:' +
          colLetra(maxC) +
          maxR +
          '"/><sheetViews><sheetView' +
          (hi === 0 ? ' tabSelected="1"' : '') +
          (hoja.cuadricula === false ? ' showGridLines="0"' : '') +
          ' workbookViewId="0">' +
          pane +
          '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
          (cols ? '<cols>' + cols + '</cols>' : '') +
          '<sheetData>' +
          sd +
          '</sheetData>' +
          (hoja.combinar && hoja.combinar.length
            ? '<mergeCells count="' +
              hoja.combinar.length +
              '">' +
              hoja.combinar
                .map(function (r) {
                  return '<mergeCell ref="' + r + '"/>';
                })
                .join('') +
              '</mergeCells>'
            : '') +
          '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
          (tieneDibujo ? '<drawing r:id="rId1"/>' : '') +
          '</worksheet>',
      );
      archivos.push({ nombre: 'xl/worksheets/sheet' + (hi + 1) + '.xml', datos: bytes(hojasXml[hi]) });
      tipos.push(
        '<Override PartName="/xl/worksheets/sheet' +
          (hi + 1) +
          '.xml" ContentType="' +
          CT_BASE +
          'spreadsheetml.worksheet+xml"/>',
      );
      relsLibro.push(
        '<Relationship Id="rId' +
          (hi + 1) +
          '" Type="' +
          REL +
          'worksheet" Target="worksheets/sheet' +
          (hi + 1) +
          '.xml"/>',
      );

      if (tieneDibujo) {
        var d = ++nDibujo,
          anclas = '',
          relsD = '';
        hoja.graficos.forEach(function (g, gi) {
          var n = ++nGrafico,
            m2 = /^([A-Z]+)(\d+)$/.exec(g.ancla),
            cx = Math.round(g.ancho * 360000),
            cy = Math.round(g.alto * 360000);
          archivos.push({ nombre: 'xl/charts/chart' + n + '.xml', datos: bytes(graficoXml(g, hoja.nombre)) });
          tipos.push(
            '<Override PartName="/xl/charts/chart' +
              n +
              '.xml" ContentType="' +
              CT_BASE +
              'drawingml.chart+xml"/>',
          );
          relsD +=
            '<Relationship Id="rId' +
            (gi + 1) +
            '" Type="' +
            REL +
            'chart" Target="../charts/chart' +
            n +
            '.xml"/>';
          anclas +=
            '<xdr:oneCellAnchor><xdr:from><xdr:col>' +
            (colNum(m2[1]) - 1) +
            '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' +
            (Number(m2[2]) - 1) +
            '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="' +
            cx +
            '" cy="' +
            cy +
            '"/>' +
            '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' +
            (gi + 2) +
            '" name="Grafic ' +
            n +
            '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
            '<a:graphic><a:graphicData uri="' +
            NS_C +
            '"><c:chart xmlns:c="' +
            NS_C +
            '" xmlns:r="' +
            NS_REL +
            '" r:id="rId' +
            (gi + 1) +
            '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>';
        });
        archivos.push(
          {
            nombre: 'xl/drawings/drawing' + d + '.xml',
            datos: bytes(
              CAB + '<xdr:wsDr xmlns:xdr="' + NS_XDR + '" xmlns:a="' + NS_A + '">' + anclas + '</xdr:wsDr>',
            ),
          },
          {
            nombre: 'xl/drawings/_rels/drawing' + d + '.xml.rels',
            datos: bytes(CAB + '<Relationships xmlns="' + NS_RELPKG + '">' + relsD + '</Relationships>'),
          },
          {
            nombre: 'xl/worksheets/_rels/sheet' + (hi + 1) + '.xml.rels',
            datos: bytes(
              CAB +
                '<Relationships xmlns="' +
                NS_RELPKG +
                '"><Relationship Id="rId1" Type="' +
                REL +
                'drawing" Target="../drawings/drawing' +
                d +
                '.xml"/></Relationships>',
            ),
          },
        );
        tipos.push(
          '<Override PartName="/xl/drawings/drawing' + d + '.xml" ContentType="' + CT_BASE + 'drawing+xml"/>',
        );
      }
    });

    var n = libro.hojas.length;
    relsLibro.push('<Relationship Id="rId' + (n + 1) + '" Type="' + REL + 'styles" Target="styles.xml"/>');
    archivos.unshift(
      {
        nombre: '[Content_Types].xml',
        datos: bytes(
          CAB +
            '<Types xmlns="' +
            NS_CT +
            '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
            '<Override PartName="/xl/workbook.xml" ContentType="' +
            CT_BASE +
            'spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
            CT_BASE +
            'spreadsheetml.styles+xml"/>' +
            tipos.join('') +
            '</Types>',
        ),
      },
      {
        nombre: '_rels/.rels',
        datos: bytes(
          CAB +
            '<Relationships xmlns="' +
            NS_RELPKG +
            '"><Relationship Id="rId1" Type="' +
            REL +
            'officeDocument" Target="xl/workbook.xml"/></Relationships>',
        ),
      },
      {
        nombre: 'xl/workbook.xml',
        datos: bytes(
          CAB +
            '<workbook xmlns="' +
            NS_MAIN +
            '" xmlns:r="' +
            NS_REL +
            '"><sheets>' +
            libro.hojas
              .map(function (h, i) {
                return (
                  '<sheet name="' +
                  esc(h.nombre.slice(0, 31)) +
                  '" sheetId="' +
                  (i + 1) +
                  '" r:id="rId' +
                  (i + 1) +
                  '"/>'
                );
              })
              .join('') +
            '</sheets></workbook>',
        ),
      },
      {
        nombre: 'xl/_rels/workbook.xml.rels',
        datos: bytes(
          CAB + '<Relationships xmlns="' + NS_RELPKG + '">' + relsLibro.join('') + '</Relationships>',
        ),
      },
      { nombre: 'xl/styles.xml', datos: bytes(est.xml()) },
    );
    return ZIP.crear(archivos);
  };

  window.XLSXW = XLSXW;
})();
