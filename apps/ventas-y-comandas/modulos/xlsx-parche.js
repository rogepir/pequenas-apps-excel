/* =====================================================================
   PARCHE de un .xlsx existente: cambia SOLO el valor de unas celdas en el XML de la primera hoja y deja todo lo demás tal cual
   (fórmulas, estilos, anchos, celdas combinadas, gráficos…). Es lo que hace «Càlcul de menús» con el Excel real de contabilidad.
   El libro se marca para recalcularse al abrirlo (los resultados de las fórmulas se actualizan en Excel).
   XPATCH.aplicar(bytes, canvis) -> Promise<Uint8Array>; canvis = [{fila, col (1 = A), valor (número)}]
   ===================================================================== */
(function () {
  'use strict';

  var XPATCH = {};
  var DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  var colLetra = window.XIO.colLetra;
  function colNum(ref) {
    return window.XIO.colNum(/^[A-Z]+/.exec(ref)[0]);
  } // ref = 'C12'
  function analiza(texto) {
    var doc = new DOMParser().parseFromString(texto, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length)
      throw new Error("El full d'Excel té un XML que no es pot llegir.");
    return doc;
  }
  function serializa(doc) {
    return new TextEncoder().encode(DECL + new XMLSerializer().serializeToString(doc.documentElement));
  }
  function hijos(el, nombre) {
    return Array.prototype.filter.call(el.childNodes, function (n) {
      return n.nodeType === 1 && n.localName === nombre;
    });
  }
  function atributoRel(el) {
    // r:id sin depender del prefijo
    var a = Array.prototype.filter.call(el.attributes, function (x) {
      return x.localName === 'id';
    })[0];
    return a ? a.value : null;
  }

  // Ruta de la primera hoja dentro del ZIP: workbook.xml -> relaciones
  function rutaPrimeraHoja(wbDoc, relDoc) {
    var hojas = wbDoc.getElementsByTagName('sheet');
    if (!hojas.length) throw new Error('El llibre no té cap full.');
    var rid = atributoRel(hojas[0]),
      rels = relDoc.getElementsByTagName('Relationship');
    for (var i = 0; i < rels.length; i++) {
      if (rels[i].getAttribute('Id') === rid) {
        var t = rels[i].getAttribute('Target');
        return t.charAt(0) === '/' ? t.slice(1) : 'xl/' + t;
      }
    }
    throw new Error("No s'ha trobat el full dins del llibre.");
  }

  function ponValor(doc, fila, col, valor) {
    var sd = doc.getElementsByTagName('sheetData')[0],
      ns = sd.namespaceURI,
      row = null,
      i;
    var filas = hijos(sd, 'row');
    for (i = 0; i < filas.length; i++)
      if (Number(filas[i].getAttribute('r')) === fila) {
        row = filas[i];
        break;
      }
    if (!row) {
      // fila inexistente: se crea en su sitio
      row = doc.createElementNS(ns, 'row');
      row.setAttribute('r', String(fila));
      var despues =
        filas.filter(function (f) {
          return Number(f.getAttribute('r')) > fila;
        })[0] || null;
      sd.insertBefore(row, despues);
    }
    var ref = colLetra(col) + fila,
      celdas = hijos(row, 'c'),
      celda = null;
    for (i = 0; i < celdas.length; i++)
      if (celdas[i].getAttribute('r') === ref) {
        celda = celdas[i];
        break;
      }
    if (!celda) {
      celda = doc.createElementNS(ns, 'c');
      celda.setAttribute('r', ref);
      var sig =
        celdas.filter(function (c) {
          return colNum(c.getAttribute('r')) > col;
        })[0] || null;
      row.insertBefore(celda, sig);
    }
    // se queda el estilo (s); se quita el tipo, la fórmula y cualquier texto anterior
    celda.removeAttribute('t');
    Array.prototype.slice.call(celda.childNodes).forEach(function (n) {
      celda.removeChild(n);
    });
    var v = doc.createElementNS(ns, 'v');
    v.textContent = String(valor);
    celda.appendChild(v);
  }

  XPATCH.aplicar = function (bytes, canvis) {
    var entradas = ZIP.leer(bytes),
      por = {};
    entradas.forEach(function (e) {
      por[e.nombre] = e;
    });
    if (!por['xl/workbook.xml'] || !por['xl/_rels/workbook.xml.rels'])
      return Promise.reject(new Error("El fitxer no sembla un llibre d'Excel (.xlsx)."));
    return Promise.all([
      ZIP.descomprimir(por['xl/workbook.xml']),
      ZIP.descomprimir(por['xl/_rels/workbook.xml.rels']),
    ]).then(function (r) {
      var wbDoc = analiza(new TextDecoder().decode(r[0])),
        ruta = rutaPrimeraHoja(wbDoc, analiza(new TextDecoder().decode(r[1])));
      if (!por[ruta]) throw new Error('Falta el full dins del fitxer: ' + ruta);
      return ZIP.descomprimir(por[ruta]).then(function (h) {
        var doc = analiza(new TextDecoder().decode(h));
        canvis.forEach(function (c) {
          ponValor(doc, c.fila, c.col, c.valor);
        });
        var calc = wbDoc.getElementsByTagName('calcPr')[0];
        if (!calc) {
          calc = wbDoc.createElementNS(wbDoc.documentElement.namespaceURI, 'calcPr');
          wbDoc.documentElement.appendChild(calc);
        }
        calc.setAttribute('fullCalcOnLoad', '1');
        var rep = {};
        rep[ruta] = serializa(doc);
        rep['xl/workbook.xml'] = serializa(wbDoc);
        return ZIP.reescribir(entradas, rep);
      });
    });
  };

  window.XPATCH = XPATCH;
})();
