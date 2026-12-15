/* =====================================================================
   ZIP mínimo para generar y reescribir archivos .xlsx sin librerías.
   ZIP.crear([{nombre, datos: Uint8Array}]) -> Uint8Array (sin compresión).
   ZIP.leer(bytes) -> entradas del ZIP (con su contenido comprimido tal cual) · ZIP.descomprimir(entrada) -> Promise<Uint8Array>
   ZIP.reescribir(entradas, reemplazos) -> Uint8Array: copia las entradas sin tocarlas y cambia solo las indicadas.
   Solo nombres ASCII/UTF-8. Sin red, sin eval. La descompresión usa DecompressionStream del navegador.
   ===================================================================== */
(function () {
  'use strict';

  var ZIP = {};
  var TABLA = (function () {
    var t = [],
      c,
      n,
      k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  ZIP.crc32 = function (bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  function u16(v, n) {
    v.push(n & 0xff, (n >>> 8) & 0xff);
  }
  function u32(v, n) {
    v.push(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff);
  }

  // Escribe un ZIP a partir de entradas {nombre, metodo, crc, tamComp, tamOrig, datos (comprimidos tal cual), hora, dia}
  function escribe(entradas) {
    var partes = [],
      central = [],
      pos = 0;
    entradas.forEach(function (e) {
      var nom = Array.from(new TextEncoder().encode(e.nombre)),
        utf8 = nom.some(function (b) {
          return b > 127;
        }),
        flags = utf8 ? 0x0800 : 0,
        cab = [];
      u32(cab, 0x04034b50);
      u16(cab, 20);
      u16(cab, flags);
      u16(cab, e.metodo);
      u16(cab, e.hora);
      u16(cab, e.dia);
      u32(cab, e.crc);
      u32(cab, e.tamComp);
      u32(cab, e.tamOrig);
      u16(cab, nom.length);
      u16(cab, 0);
      var local = new Uint8Array(cab.concat(nom));
      partes.push(local, e.datos);
      var ent = [];
      u32(ent, 0x02014b50);
      u16(ent, 20);
      u16(ent, 20);
      u16(ent, flags);
      u16(ent, e.metodo);
      u16(ent, e.hora);
      u16(ent, e.dia);
      u32(ent, e.crc);
      u32(ent, e.tamComp);
      u32(ent, e.tamOrig);
      u16(ent, nom.length);
      u16(ent, 0);
      u16(ent, 0);
      u16(ent, 0);
      u16(ent, 0);
      u32(ent, 0);
      u32(ent, pos);
      central.push(new Uint8Array(ent.concat(nom)));
      pos += local.length + e.datos.length;
    });
    var tamCentral = central.reduce(function (s, c) {
        return s + c.length;
      }, 0),
      fin = [];
    u32(fin, 0x06054b50);
    u16(fin, 0);
    u16(fin, 0);
    u16(fin, entradas.length);
    u16(fin, entradas.length);
    u32(fin, tamCentral);
    u32(fin, pos);
    u16(fin, 0);
    var todo = partes.concat(central, [new Uint8Array(fin)]),
      total = todo.reduce(function (s, p) {
        return s + p.length;
      }, 0),
      out = new Uint8Array(total),
      o = 0;
    todo.forEach(function (p) {
      out.set(p, o);
      o += p.length;
    });
    return out;
  }

  ZIP.crear = function (archivos, fecha) {
    fecha = fecha || new Date();
    var hora = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
    var dia =
      ((Math.max(fecha.getFullYear(), 1980) - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
    return escribe(
      archivos.map(function (a) {
        return {
          nombre: a.nombre,
          metodo: 0,
          crc: ZIP.crc32(a.datos),
          tamComp: a.datos.length,
          tamOrig: a.datos.length,
          datos: a.datos,
          hora: hora,
          dia: dia,
        };
      }),
    );
  };

  /* Lee el directorio central. Cada entrada: {nombre, metodo, crc, tamComp, tamOrig, datos, hora, dia}. */
  ZIP.leer = function (bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      fin = -1,
      i;
    for (i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
      if (dv.getUint32(i, true) === 0x06054b50) {
        fin = i;
        break;
      }
    if (fin < 0) throw new Error('El fitxer no és un ZIP/Excel vàlid.');
    var n = dv.getUint16(fin + 10, true),
      p = dv.getUint32(fin + 16, true),
      out = [];
    for (i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Directori ZIP malmès.');
      var metodo = dv.getUint16(p + 10, true),
        hora = dv.getUint16(p + 12, true),
        dia = dv.getUint16(p + 14, true),
        crc = dv.getUint32(p + 16, true);
      var tamComp = dv.getUint32(p + 20, true),
        tamOrig = dv.getUint32(p + 24, true),
        lNom = dv.getUint16(p + 28, true),
        lExt = dv.getUint16(p + 30, true),
        lCom = dv.getUint16(p + 32, true),
        off = dv.getUint32(p + 42, true);
      if (tamComp === 0xffffffff || off === 0xffffffff)
        throw new Error('Els fitxers ZIP64 no són compatibles.');
      var nombre = new TextDecoder('utf-8').decode(bytes.subarray(p + 46, p + 46 + lNom));
      var ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      out.push({
        nombre: nombre,
        metodo: metodo,
        crc: crc,
        tamComp: tamComp,
        tamOrig: tamOrig,
        datos: bytes.subarray(ini, ini + tamComp),
        hora: hora,
        dia: dia,
      });
      p += 46 + lNom + lExt + lCom;
    }
    return out;
  };

  ZIP.descomprimir = function (e) {
    if (e.metodo === 0) return Promise.resolve(e.datos);
    if (e.metodo !== 8) return Promise.reject(new Error('Compressió ZIP no admesa (' + e.metodo + ').'));
    var flujo = new Blob([e.datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(flujo).arrayBuffer().then(function (b) {
      return new Uint8Array(b);
    });
  };

  ZIP.reescribir = function (entradas, reemplazos) {
    // reemplazos = {nombre: Uint8Array}
    return escribe(
      entradas.map(function (e) {
        var nuevo = reemplazos[e.nombre];
        return nuevo
          ? {
              nombre: e.nombre,
              metodo: 0,
              crc: ZIP.crc32(nuevo),
              tamComp: nuevo.length,
              tamOrig: nuevo.length,
              datos: nuevo,
              hora: e.hora,
              dia: e.dia,
            }
          : e;
      }),
    );
  };

  window.ZIP = ZIP;
})();
