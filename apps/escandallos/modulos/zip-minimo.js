/* =====================================================================
   ZIP mínimo (sin compresión) para generar archivos .xlsx sin librerías.
   ZIP.crear([{nombre, datos: Uint8Array}]) -> Uint8Array. Solo nombres ASCII. Sin red, sin eval.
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

  ZIP.crear = function (archivos, fecha) {
    fecha = fecha || new Date();
    var hora = (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1);
    var dia =
      ((Math.max(fecha.getFullYear(), 1980) - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate();
    var partes = [],
      central = [],
      pos = 0;
    archivos.forEach(function (a) {
      if (!/^[\x20-\x7E]+$/.test(a.nombre)) throw new Error('ZIP: nombre no válido ' + a.nombre);
      var nom = Array.from(a.nombre).map(function (c) {
        return c.charCodeAt(0);
      });
      var crc = ZIP.crc32(a.datos),
        tam = a.datos.length,
        cab = [];
      u32(cab, 0x04034b50);
      u16(cab, 20);
      u16(cab, 0);
      u16(cab, 0);
      u16(cab, hora);
      u16(cab, dia);
      u32(cab, crc);
      u32(cab, tam);
      u32(cab, tam);
      u16(cab, nom.length);
      u16(cab, 0);
      var local = new Uint8Array(cab.concat(nom));
      partes.push(local, a.datos);
      var ent = [];
      u32(ent, 0x02014b50);
      u16(ent, 20);
      u16(ent, 20);
      u16(ent, 0);
      u16(ent, 0);
      u16(ent, hora);
      u16(ent, dia);
      u32(ent, crc);
      u32(ent, tam);
      u32(ent, tam);
      u16(ent, nom.length);
      u16(ent, 0);
      u16(ent, 0);
      u16(ent, 0);
      u16(ent, 0);
      u32(ent, 0);
      u32(ent, pos);
      central.push(new Uint8Array(ent.concat(nom)));
      pos += local.length + tam;
    });
    var tamCentral = central.reduce(function (s, c) {
        return s + c.length;
      }, 0),
      fin = [];
    u32(fin, 0x06054b50);
    u16(fin, 0);
    u16(fin, 0);
    u16(fin, archivos.length);
    u16(fin, archivos.length);
    u32(fin, tamCentral);
    u32(fin, pos);
    u16(fin, 0);
    var todo = partes.concat(central, [new Uint8Array(fin)]),
      total = todo.reduce(function (s, p) {
        return s + p.length;
      }, 0);
    var out = new Uint8Array(total),
      o = 0;
    todo.forEach(function (p) {
      out.set(p, o);
      o += p.length;
    });
    return out;
  };

  window.ZIP = ZIP;
})();
