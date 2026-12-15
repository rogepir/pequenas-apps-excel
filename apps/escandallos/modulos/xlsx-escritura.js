/* =====================================================================
   ESCRITOR de .xlsx con estilo (sin librerías): una hoja, celdas con fuente, relleno, bordes, alineación y formato
   de número; celdas combinadas, anchos, altos, panel inmovilizado, sin cuadrícula y una imagen PNG.
   SheetJS CE no escribe estilos; este escritor sí. Todo texto va como texto (nada se interpreta como fórmula; los que empiezan por = + - @ llevan además quotePrefix).
   XLSXW.crear(hoja) -> Uint8Array (el .xlsx). Estructura de `hoja`:
     {nombre, cuadricula: false, anchos: [..], alturas: {fila: alto}, congelar: 'A11', combinar: ['A1:F1'],
      celdas: [{r, c, v, e: estilo}], imagen: {png: Uint8Array, ancho, alto} (anclada en A1, píxeles)}
     estilo = {f: {n, s, b, i, c}, rel: 'RRGGBB', b: {l|r|t|bt: [estilo, 'RRGGBB']}, a: {h, v, w}, z: 'formato'}
   ===================================================================== */
(function () {
  'use strict';

  var XLSXW = {};
  // Identificadores de espacio de nombres de OOXML (no son direcciones que se visiten): se componen aquí
  function ns(host, ruta) {
    return ['http:', '', host, ruta].join('/');
  }
  var NS_MAIN = ns('schemas.openxmlformats.org', 'spreadsheetml/2006/main');
  var NS_REL = ns('schemas.openxmlformats.org', 'officeDocument/2006/relationships');
  var NS_RELPKG = ns('schemas.openxmlformats.org', 'package/2006/relationships');
  var NS_CT = ns('schemas.openxmlformats.org', 'package/2006/content-types');
  var NS_XDR = ns('schemas.openxmlformats.org', 'drawingml/2006/spreadsheetDrawing');
  var NS_A = ns('schemas.openxmlformats.org', 'drawingml/2006/main');
  var REL = NS_REL + '/';
  var CAB = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  function esc(t) {
    // XML: escapa y quita caracteres de control que el formato no admite
    return String(t)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function colLetra(c) {
    var s = '';
    while (c > 0) {
      var m = (c - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      c = Math.floor((c - 1) / 26);
    }
    return s;
  }
  function bytes(texto) {
    return new TextEncoder().encode(texto);
  }
  function base64(b64) {
    var s = atob(b64),
      u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  XLSXW.base64 = base64;

  // Registro de estilos: cada combinación distinta recibe un índice (xf)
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
  function indice(lista, xml) {
    var i = lista.indexOf(xml);
    if (i === -1) {
      lista.push(xml);
      i = lista.length - 1;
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
      : 0;
    var bd = 0;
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
    var xf =
      '<xf numFmtId="' +
      z +
      '" fontId="' +
      f +
      '" fillId="' +
      rel +
      '" borderId="' +
      bd +
      '" xfId="0"' +
      (e.q ? ' quotePrefix="1"' : '') +
      (z ? ' applyNumberFormat="1"' : '') +
      (f ? ' applyFont="1"' : '') +
      (rel ? ' applyFill="1"' : '') +
      (bd ? ' applyBorder="1"' : '') +
      (al ? ' applyAlignment="1">' + al + '</xf>' : '/>');
    this.xfs.push(xf);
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
      '</fonts>' +
      '<fills count="' +
      this.rellenos.length +
      '">' +
      this.rellenos.join('') +
      '</fills>' +
      '<borders count="' +
      this.bordes.length +
      '">' +
      this.bordes.join('') +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' +
      this.xfs.length +
      '">' +
      this.xfs.join('') +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    );
  };

  XLSXW.crear = function (hoja) {
    var est = new Estilos(),
      filas = {},
      maxR = 1,
      maxC = 1;
    hoja.celdas.forEach(function (c) {
      (filas[c.r] = filas[c.r] || []).push(c);
      if (c.r > maxR) maxR = c.r;
      if (c.c > maxC) maxC = c.c;
    });
    var sd = Object.keys(filas)
      .map(Number)
      .sort(function (a, b) {
        return a - b;
      })
      .map(function (r) {
        var alto = hoja.alturas && hoja.alturas[r];
        var celdas = filas[r]
          .sort(function (a, b) {
            return a.c - b.c;
          })
          .map(function (c) {
            // Un texto que empieza por = + - @ (o tabulador / retorno) es SIEMPRE texto en el .xlsx (t="inlineStr", nunca <f>); además va con «quotePrefix»: Excel no lo
            // convierte en fórmula ni cuando alguien hace doble clic en la celda y pulsa Intro. El texto no cambia: no se le añade ningún apóstrofo.
            var peligro = typeof c.v === 'string' && /^[=+\-@\t\r]/.test(c.v);
            var ref = colLetra(c.c) + c.r,
              s = est.dar(peligro ? Object.assign({}, c.e || {}, { q: true }) : c.e),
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
          .join('');
        return (
          '<row r="' + r + '"' + (alto ? ' ht="' + alto + '" customHeight="1"' : '') + '>' + celdas + '</row>'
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
        y = Number(m[2]) - 1;
      pane =
        '<pane ySplit="' +
        y +
        '" topLeftCell="' +
        hoja.congelar +
        '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>';
    }
    var hojaXml =
      CAB +
      '<worksheet xmlns="' +
      NS_MAIN +
      '" xmlns:r="' +
      NS_REL +
      '"><dimension ref="A1:' +
      colLetra(maxC) +
      maxR +
      '"/>' +
      '<sheetViews><sheetView' +
      (hoja.cuadricula === false ? ' showGridLines="0"' : '') +
      ' workbookViewId="0">' +
      pane +
      '</sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>' +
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
      (hoja.imagen ? '<drawing r:id="rId1"/>' : '') +
      '</worksheet>';

    var archivos = [
      {
        nombre: '[Content_Types].xml',
        datos: bytes(
          CAB +
            '<Types xmlns="' +
            NS_CT +
            '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
            '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
            (hoja.imagen
              ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
              : '') +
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
            '"><sheets><sheet name="' +
            esc(hoja.nombre.slice(0, 31)) +
            '" sheetId="1" r:id="rId1"/></sheets></workbook>',
        ),
      },
      {
        nombre: 'xl/_rels/workbook.xml.rels',
        datos: bytes(
          CAB +
            '<Relationships xmlns="' +
            NS_RELPKG +
            '"><Relationship Id="rId1" Type="' +
            REL +
            'worksheet" Target="worksheets/sheet1.xml"/>' +
            '<Relationship Id="rId2" Type="' +
            REL +
            'styles" Target="styles.xml"/></Relationships>',
        ),
      },
      { nombre: 'xl/styles.xml', datos: bytes(est.xml()) },
      { nombre: 'xl/worksheets/sheet1.xml', datos: bytes(hojaXml) },
    ];
    if (hoja.imagen) {
      var cx = Math.round(hoja.imagen.ancho * 9525),
        cy = Math.round(hoja.imagen.alto * 9525);
      archivos.push(
        {
          nombre: 'xl/worksheets/_rels/sheet1.xml.rels',
          datos: bytes(
            CAB +
              '<Relationships xmlns="' +
              NS_RELPKG +
              '"><Relationship Id="rId1" Type="' +
              REL +
              'drawing" Target="../drawings/drawing1.xml"/></Relationships>',
          ),
        },
        {
          nombre: 'xl/drawings/drawing1.xml',
          datos: bytes(
            CAB +
              '<xdr:wsDr xmlns:xdr="' +
              NS_XDR +
              '" xmlns:a="' +
              NS_A +
              '"><xdr:oneCellAnchor>' +
              '<xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="' +
              cx +
              '" cy="' +
              cy +
              '"/>' +
              '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Logo"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="' +
              NS_REL +
              '" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
              '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
              cx +
              '" cy="' +
              cy +
              '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>',
          ),
        },
        {
          nombre: 'xl/drawings/_rels/drawing1.xml.rels',
          datos: bytes(
            CAB +
              '<Relationships xmlns="' +
              NS_RELPKG +
              '"><Relationship Id="rId1" Type="' +
              REL +
              'image" Target="../media/image1.png"/></Relationships>',
          ),
        },
        { nombre: 'xl/media/image1.png', datos: hoja.imagen.png },
      );
    }
    return ZIP.crear(archivos);
  };

  window.XLSXW = XLSXW;
})();
