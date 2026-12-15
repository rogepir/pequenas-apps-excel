/* =====================================================================
   REGLAS · Topes de lo que se lee y de lo que se guarda, y limpieza de texto (seguridad y robustez)
   Lógica pura. Ningún tope toca un cálculo con datos buenos: son varias veces más grandes que lo real
   (una tarifa grande tiene unas decenas de miles de productos, unos cientos de proveedores y nombres de unas 40 letras).
   Lo que pasa de un tope no se corta en silencio: la app lo dice (mensaje o aviso) con el tope a la vista.
   ===================================================================== */
(function () {
  'use strict';

  var LIM = {};

  // --- Excel de tarifas ---
  LIM.MAX_FILAS_TARIFA = 150000; // filas de datos de la hoja BBDD (una tarifa grande tiene bastantes menos)
  LIM.MAX_PRODUCTOS = 100000; // productos distintos (proveedor + artículo)
  LIM.MAX_PROVEEDORES = 5000;
  LIM.MAX_ENTRADA_ZIP = 100 * 1024 * 1024; // lo que ocupa descomprimida UNA parte del .xlsx (la hoja de una tarifa grande, unas decenas de MB)
  LIM.MAX_TOTAL_ZIP = 300 * 1024 * 1024; // y todas juntas
  LIM.MAX_PARTES_ZIP = 5000;
  LIM.MAX_NOMBRE = 200; // letras de un proveedor o artículo
  LIM.MAX_COD = 40;
  LIM.MAX_UM = 20;
  LIM.MAX_PRECIO = 1000000; // €/unidad de la tarifa; más no es creíble
  // Por debajo de esto no es un precio, es un número denormal colado en el Excel (5e-324 y similares):
  // entraba como precio válido, se veía 0,00 € y facturaba cero, pero NO contaba como «sense preu»,
  // así que el producto parecía tener precio y salía gratis. Un milionésimo de euro por unidad deja
  // sitio de sobra al precio por gramo más barato de cualquier tarifa. Supuesta.
  LIM.MIN_PRECIO = 1e-6;

  // --- Escandall (.json, historial, pantalla) ---
  LIM.MAX_BYTES_JSON = 2 * 1024 * 1024; // un presupuesto guardado normal pesa unos 10 KB
  LIM.MAX_BYTES_COPIA = 8 * 1024 * 1024; // una copia entera del historial
  LIM.MAX_LINEAS = 500;
  LIM.MAX_CLIENTE = 120; // = maxlength de los campos de la pantalla
  LIM.MAX_FECHA = 40;
  LIM.MAX_DESCRIPCION = 200;
  LIM.MAX_NOM_TIQUET = 120;
  LIM.MAX_PAX = 1000000;
  LIM.MAX_HORAS = 100000;
  LIM.MAX_CANTIDAD = 1000000000;
  LIM.MAX_PRECIO_LINEA = 1000000;
  // Configuració (X-02): topes al guardar (dialogos-config.js) y al leer lo guardado (ajustes-historial.js). Valores de fábrica: 20 · 1,25 · 20 %.
  LIM.MAX_MANO_BASE = 10000; // €/hora base
  LIM.MAX_MANO_FACTOR = 100;
  LIM.MAX_BENEFICIO_PCT = 1000; // en %, como se escribe en el campo
  LIM.MAX_HISTORIAL_CHARS = 2000000; // letras de JSON del historial (el navegador da ~5 MB a TODAS las apps de la carpeta)
  LIM.MAX_NOMBRE_ARCHIVO = 90; // letras del nombre sin la fecha y la extensión (el motor corta todo a 120)

  // Un tope se escribe con miles y punto («1.000.000.000»). CALC.fmtGComa imita el %g de Python y daría «1e+09»,
  // ilegible en un aviso. Los topes se añadieron después de la primera versión.
  LIM.miles = function (n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };

  // Error con mensaje ya escrito para la persona (catalán, sin tecnicismos). Cualquier otro error viene de una librería.
  LIM.errorUsuario = function (msg) {
    var e = new Error(msg);
    e.usuario = true;
    return e;
  };

  // Sin caracteres de control ni invisibles (ancho cero, marcas de dirección, BOM); saltos y tabuladores -> espacio
  var INVISIBLES =
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
  LIM.limpia = function (t) {
    return String(t)
      .replace(/[\t\r\n\u2028\u2029]+/g, ' ')
      .replace(INVISIBLES, '')
      .trim();
  };

  // n letras como máximo (las que cuenta maxlength); si el corte parte un emoji por la mitad, se quita la mitad
  LIM.retalla = function (t, n) {
    t = String(t);
    if (t.length <= n) return t;
    var fin = t.charCodeAt(n - 1);
    return t.slice(0, fin >= 0xd800 && fin <= 0xdbff ? n - 1 : n);
  };
  // Un surrogate suelto (emoji partido) no se puede escribir en un archivo: se cambia por «\uFFFD»
  LIM.sinSueltos = function (t) {
    return String(t).replace(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
      '\uFFFD',
    );
  };

  /* Texto de la persona -> {texto, recortado}: limpio, sin invisibles y de n letras como máximo */
  LIM.texto = function (v, n) {
    var t = LIM.sinSueltos(LIM.limpia(v === null || v === undefined ? '' : v));
    return { texto: LIM.retalla(t, n), recortado: t.length > n };
  };

  /* El .xlsx, antes de abrirlo. Es un ZIP: empieza por «PK». Se mira también cuánto ocuparía descomprimido
     (un ZIP trampa de 400 KB puede ocupar gigas). bytes: Uint8Array. Lanza errorUsuario con el motivo; si todo está bien no devuelve nada. */
  LIM.comprovaXlsx = function (bytes) {
    var n = bytes.length;
    if (n === 0) throw LIM.errorUsuario('El fitxer està buit (0 bytes).');
    if (n >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      throw LIM.errorUsuario(
        "Aquest fitxer és un Excel antic (.xls) o un Excel protegit amb contrasenya. Obre'l a Excel i desa'l com a «Llibre d'Excel (.xlsx)» sense contrasenya.",
      );
    }
    if (n < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
      throw LIM.errorUsuario(
        "Aquest fitxer no és un Excel (.xlsx): el contingut no coincideix amb l'extensió. Tria el llistat de tarifes desat des d'Excel.",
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
      throw LIM.errorUsuario("El fitxer té massa parts per ser un llistat de tarifes d'Excel.");
    for (var k = 0; k < partes; k++) {
      if (pos + 46 > n || dv.getUint32(pos, true) !== 0x02014b50) throw malmes;
      var tam = dv.getUint32(pos + 24, true);
      suma += tam;
      if (tam > LIM.MAX_ENTRADA_ZIP || suma > LIM.MAX_TOTAL_ZIP) {
        throw LIM.errorUsuario(
          'El fitxer és massa gran per llegir-lo amb seguretat (descomprimit passa de ' +
            (LIM.MAX_ENTRADA_ZIP >> 20) +
            " MB en una sola part). El llistat de tarifes d'Excel hauria de pesar uns pocs MB.",
        );
      }
      pos += 46 + dv.getUint16(pos + 28, true) + dv.getUint16(pos + 30, true) + dv.getUint16(pos + 32, true);
    }
  };

  // Los avisos del motor al elegir archivo salen en castellano: aquí se dicen en catalán
  LIM.traduce = function (e) {
    var m = e && e.message ? e.message : String(e);
    if (/^Archivo demasiado grande/.test(m)) return 'El fitxer és massa gran (màxim 25 MB).';
    if (/^Tipo de archivo no admitido/.test(m)) return 'Aquest tipus de fitxer no es pot obrir aquí.';
    return m;
  };

  window.LIM = LIM;
})();
