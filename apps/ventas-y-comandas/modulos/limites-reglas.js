/* =====================================================================
   REGLAS · Topes de lo que se lee y de lo que se guarda, y limpieza de texto (M.4 · seguridad y robustez)
   Implementa las reglas S-01…S-12 de docs/REGLAS_NEGOCIO.md; cada una va citada en la constante o función que la cumple.
   Lógica pura. Ningún tope toca un cálculo con datos buenos: son varias veces más grandes que lo real
   (ventas de un mes: unos miles de filas; PEDIDOS de un día: unos cientos; Guía de servir: un centenar de residentes; full Calcul: 13 meses).
   Lo que pasa de un tope no se corta en silencio: la app lo dice (mensaje o aviso) con el tope a la vista.
      ===================================================================== */
(function () {
  'use strict';

  var LIM = {};

  // --- Lo que se lee de un Excel ---
  LIM.MAX_FILAS = 50000; // S-02 · filas de una hoja (un mes de ventas: unos miles, 5.000 como mucho; 50.000 son 10 veces más y ocupan unos 50 MB descomprimidas)
  LIM.MAX_COLUMNAS = 300; // S-02 · columnas de una hoja (ventas 22, Guía de servir 11, full Calcul 12)
  LIM.MAX_ENTRADA_ZIP = 100 * 1024 * 1024; // S-01 · lo que ocupa descomprimida UNA parte del .xlsx (medido: 100.000 filas de ventas = 101 MB, 20 s con la pantalla congelada)
  LIM.MAX_TOTAL_ZIP = 300 * 1024 * 1024; // S-01 · y todas juntas
  LIM.MAX_PARTES_ZIP = 2000; // S-01 · un .xlsx normal tiene entre 10 y 40
  LIM.MAX_TEXTO_CELDA = 2000; // S-03 · letras de una celda de texto (el esmorzar más largo de verdad: unas 60)

  // --- Números que se leen o se escriben ---
  LIM.MAX_MULTIPLICADOR = 100; // S-09 · «Bistec (x3)»: más de 100 raciones de un plato en un solo pedido no es creíble
  LIM.MAX_UNIDADES_TEXTO = 20; // S-09 · «2 GALETES» en el esmorzar: más de 20 unidades de un extra al día no es creíble
  LIM.MAX_EXTRA_SETMANAL = 100; // S-09 · unidades de XOCOLATINA / BOLLITO / XOCOLATA / PASTA por semana y residente
  LIM.MAX_PREU = 1000; // S-10 · €/unidad de un extra del tarifario o precio genérico (valores habituales: de unos céntimos a pocos euros)
  LIM.MAX_PARAM_CALCUL = 100; // S-10 · bonificación por menú y equivalència del full Calcul (valores habituales: menos de 1 €)
  LIM.MAX_CIFRA_MES = 1000000; // S-10 · menús de un mes en una celda del full Calcul
  LIM.ANY_MIN = 2000; // S-08 y S-10 · fechas creíbles (y año del esmorzar): de 2000 a 2100
  LIM.ANY_MAX = 2100;

  // --- Lo que se guarda en el navegador (S-12) ---
  LIM.MAX_COPIA = 8 * 1024 * 1024; // una copia de informe en el historial (un informe real: unos 20-300 KB)
  LIM.MAX_HISTORIAL_CHARS = 1500000; // letras de JSON de las fichas del historial (el navegador da ~5 MB a TODAS las apps de la carpeta)
  LIM.MAX_PLATOS_GUARDADOS = 2000; // tipos de plato (1r / 2n) que se recuerdan
  LIM.MAX_NOMBRE_PLATO = 199; // letras de la clave de un tipo de plato guardado (la lectura ya ignoraba las de 200 o más: ahora no se guardan)
  LIM.MAX_NOMBRE_ARCHIVO = 80; // S-11 · letras del nombre de un archivo descargado SIN fecha ni extensión (el motor corta todo a 120)

  // Error con mensaje ya escrito para la persona (catalán, sin tecnicismos). Se muestra tal cual: lleva el nombre de los errores de Excel.
  LIM.errorUsuario = function (msg) {
    var e = new Error(msg);
    e.name = 'ExcelError';
    e.usuario = true;
    return e;
  };

  // S-03 · Sin caracteres de control ni invisibles (ancho cero, marcas de dirección, BOM). Los saltos de línea y tabuladores se dejan como están:
  // el texto del esmorzar puede llevarlos.
  var INVISIBLES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;
  LIM.limpia = function (t) {
    return String(t).replace(INVISIBLES, '');
  };

  // n letras como máximo (las que cuenta maxlength); si el corte parte un emoji por la mitad, se quita la mitad
  LIM.retalla = function (t, n) {
    t = String(t);
    if (t.length <= n) return t;
    var fin = t.charCodeAt(n - 1);
    return t.slice(0, fin >= 0xd800 && fin <= 0xdbff ? n - 1 : n);
  };
  // Un surrogate suelto (emoji partido) no se puede escribir en un archivo: se cambia por «�»
  LIM.sinSueltos = function (t) {
    return String(t).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '�');
  };

  /* S-03 · Texto de una celda -> {texto, recortado, limpiado}: sin invisibles y de MAX_TEXTO_CELDA letras como máximo */
  var SUCIO =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;
  LIM.celda = function (v) {
    var t = String(v);
    if (t.length <= LIM.MAX_TEXTO_CELDA && !SUCIO.test(t))
      return { texto: t, recortado: false, limpiado: false }; // camino rápido: casi todas las celdas
    var limpio = LIM.limpia(t);
    return {
      texto: LIM.sinSueltos(LIM.retalla(limpio, LIM.MAX_TEXTO_CELDA)),
      recortado: limpio.length > LIM.MAX_TEXTO_CELDA,
      limpiado: limpio.length !== t.length,
    };
  };

  // S-07 · ¿Es un número escrito con un espacio dentro («-4 ,20», «1 234,5»)? Se lee solo hasta el espacio: hay que avisar.
  var ESPACIO_EN_NUMERO = /\d\s+[\d.,]|[.,]\s+\d/;
  LIM.espacioEnNumero = function (t) {
    return ESPACIO_EN_NUMERO.test(String(t));
  };

  // S-08 · Una fecha 'AAAA-MM-DD' es real si existe en el calendario y su año es creíble (2000-2100)
  LIM.fechaReal = function (a, m, d) {
    if (!(a >= LIM.ANY_MIN && a <= LIM.ANY_MAX) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return false;
    var f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
  };
  LIM.fechaIsoReal = function (iso) {
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
      LIM.fechaReal(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10)))
    );
  };

  // S-09 y S-10 · ¿Un entero cabe en lo creíble (0 .. max)? Para multiplicadores, unidades de texto y parámetros del full Calcul.
  LIM.enRango = function (x, max) {
    return typeof x === 'number' && isFinite(x) && x >= 0 && x <= max;
  };

  /* ---------- Avisos de lo que se ha tenido que tocar al leer ----------
     Una frase por cada regla que ha actuado: S-04 (errores), S-07 (espacios), S-05 (totales), S-08 (fechas), S-09 y S-06 (cantidades: el importe
     minúsculo de S-06 se cuenta ahí), S-03 (recortadas y limpiadas). */
  var CAMPOS_LECTURA = ['errores', 'recortadas', 'limpiadas', 'espacios', 'totales', 'fechas', 'cantidades'];
  LIM.nuevaLectura = function () {
    var l = {};
    CAMPOS_LECTURA.forEach(function (k) {
      l[k] = 0;
    });
    return l;
  };
  LIM.sumaLectura = function (a, b) {
    var l = LIM.nuevaLectura();
    CAMPOS_LECTURA.forEach(function (k) {
      l[k] = ((a && a[k]) || 0) + ((b && b[k]) || 0);
    });
    return l;
  };
  function pl(n, uno, varios) {
    return n + ' ' + (n === 1 ? uno : varios);
  }
  // Frases (catalán) para la pantalla: una por cada cosa que ha habido que tocar. Sin nada que avisar -> lista vacía.
  LIM.avisosLectura = function (l) {
    var a = [];
    if (!l) return a;
    if (l.errores)
      a.push(
        pl(
          l.errores,
          "cel·la del fitxer porta un error d'Excel",
          "cel·les del fitxer porten un error d'Excel",
        ) +
          " (#N/A, #REF!, #DIV/0!…) i s'ha llegit com a text. Les files afectades poden quedar fora o comptar-se mal: revisa-les a l'Excel d'origen.",
      );
    if (l.espacios)
      a.push(
        pl(l.espacios, 'import porta un espai dins del número', 'imports porten un espai dins del número') +
          " (per exemple «-4 ,20») i només s'ha llegit fins a l'espai. Revisa'ls a l'Excel d'origen.",
      );
    if (l.totales)
      a.push(
        pl(l.totales, 'fila de TOTAL o SUBTOTAL ignorada', 'files de TOTAL o SUBTOTAL ignorades') +
          ': no són vendes.',
      );
    if (l.fechas)
      a.push(
        pl(l.fechas, 'data impossible', 'dates impossibles') +
          ' (31/02, un any fora de ' +
          LIM.ANY_MIN +
          '-' +
          LIM.ANY_MAX +
          '…) tractades com a «sense data».',
      );
    if (l.cantidades)
      a.push(
        pl(l.cantidades, 'quantitat fora del que és creïble', 'quantitats fora del que és creïble') +
          ' (més de ' +
          LIM.MAX_MULTIPLICADOR +
          ' racions o ' +
          LIM.MAX_UNIDADES_TEXTO +
          " unitats en un sol lloc, o un número impossible) no s'han comptat. Revisa-les a l'Excel d'origen.",
      );
    if (l.recortadas)
      a.push(
        pl(l.recortadas, 'cel·la tenia', 'cel·les tenien') +
          ' més de ' +
          LIM.MAX_TEXTO_CELDA +
          " lletres i s'han retallat.",
      );
    if (l.limpiadas)
      a.push(
        pl(l.limpiadas, 'cel·la portava', 'cel·les portaven') +
          " caràcters de control o invisibles, que s'han tret.",
      );
    return a;
  };

  /* S-01 · El .xlsx, antes de abrirlo. Es un ZIP: empieza por «PK». Se mira también cuánto ocuparía descomprimido
     (un ZIP trampa de 900 KB puede ocupar gigas y colgar el navegador). bytes: Uint8Array.
     Lanza errorUsuario con el motivo; si todo está bien no devuelve nada. */
  LIM.esOle = function (bytes) {
    return (
      bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
    );
  };
  LIM.comprovaXlsx = function (bytes) {
    var n = bytes.length;
    if (n === 0) throw LIM.errorUsuario('El fitxer està buit (0 bytes).');
    if (LIM.esOle(bytes)) {
      throw LIM.errorUsuario(
        "Aquest fitxer és un Excel antic (.xls) o un Excel protegit amb contrasenya. Obre'l a Excel i desa'l com a «Llibre d'Excel (.xlsx)» sense contrasenya.",
      );
    }
    if (n < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
      throw LIM.errorUsuario(
        "Aquest fitxer no és un Excel (.xlsx): el contingut no coincideix amb l'extensió.",
      );
    }
    var malmes = LIM.errorUsuario(
      "El fitxer d'Excel està malmès o incomplet. Torna'l a desar des d'Excel (o torna a copiar-lo) i prova-ho de nou.",
    );
    var dv = new DataView(bytes.buffer, bytes.byteOffset, n),
      eocd = -1;
    for (var i = n - 22; i >= Math.max(0, n - 22 - 65535); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw malmes;
    var partes = dv.getUint16(eocd + 10, true),
      pos = dv.getUint32(eocd + 16, true),
      suma = 0;
    if (partes > LIM.MAX_PARTES_ZIP)
      throw LIM.errorUsuario(
        'El fitxer té massa parts (' +
          partes +
          ") per ser un Excel d'aquest Motor (màxim " +
          LIM.MAX_PARTES_ZIP +
          ').',
      );
    for (var k = 0; k < partes; k++) {
      if (pos + 46 > n || dv.getUint32(pos, true) !== 0x02014b50) throw malmes;
      var tam = dv.getUint32(pos + 24, true);
      suma += tam;
      if (tam > LIM.MAX_ENTRADA_ZIP || suma > LIM.MAX_TOTAL_ZIP) {
        throw LIM.errorUsuario(
          'El fitxer és massa gran per llegir-lo amb seguretat: descomprimit passa de ' +
            (LIM.MAX_ENTRADA_ZIP >> 20) +
            " MB en una sola part. Un Excel d'aquest Motor hauria de pesar uns pocs MB.",
        );
      }
      pos += 46 + dv.getUint16(pos + 28, true) + dv.getUint16(pos + 30, true) + dv.getUint16(pos + 32, true);
    }
  };

  // S-11 · Nombre de archivo de salida: el nombre del original sin extensión, recortado, para que «_actualitzat_…xlsx» quepa en los 120 del motor
  LIM.raizNombre = function (nombre) {
    return LIM.retalla(LIM.limpia(nombre), LIM.MAX_NOMBRE_ARCHIVO);
  };

  /* Los avisos del motor al elegir archivo (js/brigada.js, no se toca) salen en castellano: aquí se dicen en catalán.
     Acepta un Error o un texto. Lo que no es de esos dos avisos pasa tal cual. El tope sale del propio aviso, no se repite aquí.
     F3-15 · .xls ya no está entre los tipos admitidos (la librería no lo lee bien), así que el aviso dice cómo convertirlo:
     es la única pista que le queda al usuario. Vale igual si el aviso llega en castellano (motor viejo) o ya en catalán. */
  var AV_TIPO = /^Tipo de archivo no admitido: ([\s\S]*) \(se aceptan ([^()]*)\)$/,
    AV_TAM = /^Archivo demasiado grande \(máx\. (\d+) MB\)$/;
  var AV_TIPO_CA = /^Aquest tipus de fitxer no es pot carregar aquí: «([\s\S]*)»\. S'accepten: ([^()]*)\.$/;
  var PISTA_XLS =
    " És un Excel antic: obre'l amb l'Excel i fes «Anomena i desa» triant «Llibre d'Excel (*.xlsx)».";
  function pistaXls(nombre) {
    return /\.xls$/i.test(String(nombre).trim()) ? PISTA_XLS : '';
  }
  LIM.traduce = function (e) {
    var m = e && e.message !== undefined ? e.message : String(e),
      t = AV_TIPO.exec(m),
      g = AV_TAM.exec(m),
      c = AV_TIPO_CA.exec(m);
    if (t)
      return (
        'Aquest tipus de fitxer no es pot carregar aquí: «' +
        t[1] +
        "». S'accepten: " +
        t[2] +
        '.' +
        pistaXls(t[1])
      );
    if (g) return 'El fitxer és massa gran (màxim ' + g[1] + ' MB).';
    if (c) return m + pistaXls(c[1]);
    return m;
  };

  window.LIM = LIM;
})();
