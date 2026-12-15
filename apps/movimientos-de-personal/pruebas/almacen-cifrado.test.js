'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha, plano } = require('./ayuda');

const { App } = cargarApp();
const { almacenCifrado } = App;
const CLAVE = almacenCifrado.CLAVE_ALMACEN;
const CONTRASENA = 'Contrasena Demo 2026';

/** Almacenamiento en memoria con la misma forma que Kit.pantalla.almacen (guarda y lee JSON). */
function memoria() {
  const mapa = new Map();
  return {
    guardar: (clave, datos) => (mapa.set(clave, JSON.stringify(datos)), true),
    leer: (clave) => (mapa.has(clave) ? JSON.parse(mapa.get(clave)) : null),
    borrar: (clave) => mapa.delete(clave),
    crudo: (clave) => mapa.get(clave),
  };
}

const nuevo = (almacenamiento, dia = '16/03/2026') =>
  almacenCifrado.nuevo({ almacenamiento, hoy: () => fecha(dia) });

async function falla(promesa, codigo) {
  await assert.rejects(promesa, (error) => {
    assert.equal(error.codigo, codigo);
    return true;
  });
}

test('crear, guardar, cerrar y volver a abrir devuelve lo mismo', async () => {
  const memo = memoria();
  const almacen = nuevo(memo);
  await almacen.crear(CONTRASENA);
  assert.ok(almacen.abierto() && almacen.existe());
  const coleccion = { '00001234S': { datos: { nombre: 'Persona 01' }, ultimoUso: '2026-03-16' } };
  await almacen.guardar(coleccion);
  almacen.cerrar();
  assert.ok(!almacen.abierto());
  assert.deepEqual(plano(await nuevo(memo).abrir(CONTRASENA)), coleccion);
});

test('nada en claro: ni nombres, ni DNI, ni la contraseña', async () => {
  const memo = memoria();
  const almacen = nuevo(memo);
  await almacen.crear(CONTRASENA);
  await almacen.guardar({ '00001234S': { datos: { nombre: 'Persona 01', apellidos: 'Apellidos Demo' } } });
  const guardado = memo.crudo(CLAVE);
  for (const secreto of ['Persona', 'Apellidos', '00001234S', CONTRASENA])
    assert.ok(!guardado.includes(secreto));
  const sobre = JSON.parse(guardado);
  assert.equal(sobre.kdf.algoritmo, 'PBKDF2-SHA256');
  assert.equal(sobre.kdf.vueltas, 600000);
});

test('IV nuevo en cada guardado: el mismo contenido da texto cifrado distinto', async () => {
  const memo = memoria();
  const almacen = nuevo(memo);
  await almacen.crear(CONTRASENA);
  const ivs = new Set();
  const cifrados = new Set();
  for (let i = 0; i < 4; i++) {
    await almacen.guardar({ a: 1 });
    const { datos } = JSON.parse(memo.crudo(CLAVE));
    ivs.add(datos.iv);
    cifrados.add(datos.cifrado);
  }
  assert.equal(ivs.size, 4);
  assert.equal(cifrados.size, 4);
});

test('una contraseña equivocada no abre nada', async () => {
  const memo = memoria();
  await nuevo(memo).crear(CONTRASENA);
  const otro = nuevo(memo);
  await falla(otro.abrir('Otra contrasena 1234'), 'CONTRASENA_INCORRECTA');
  assert.ok(!otro.abierto());
});

test('contraseñas débiles: corta o sin cifras o sin letras', async () => {
  const almacen = nuevo(memoria());
  for (const debil of ['corta1', 'sololetrasaquimucho', '1234567890123']) {
    await falla(almacen.crear(debil), 'CONTRASENA_DEBIL');
  }
  assert.equal(almacenCifrado.problemaDeContrasena('Contrasena Demo 2026'), '');
});

test('sin sesión no se puede guardar; no se pisa un guardado existente', async () => {
  const memo = memoria();
  const almacen = nuevo(memo);
  await almacen.crear(CONTRASENA);
  almacen.cerrar();
  await falla(almacen.guardar({}), 'CERRADO');
  await falla(nuevo(memo).crear(CONTRASENA), 'YA_EXISTE');
});

test('un sobre manipulado se rechaza: pocas vueltas, datos alterados', async () => {
  const memo = memoria();
  await nuevo(memo).crear(CONTRASENA);
  const sobre = JSON.parse(memo.crudo(CLAVE));
  const rebajado = memoria();
  rebajado.guardar(CLAVE, { ...sobre, kdf: { ...sobre.kdf, vueltas: 1000 } });
  await falla(nuevo(rebajado).abrir(CONTRASENA), 'DATOS_DANADOS');
  const alterado = memoria();
  const cifrado = Buffer.from(sobre.datos.cifrado, 'base64');
  cifrado[0] ^= 1;
  alterado.guardar(CLAVE, { ...sobre, datos: { ...sobre.datos, cifrado: cifrado.toString('base64') } });
  await falla(nuevo(alterado).abrir(CONTRASENA), 'DATOS_DANADOS');
});

test('M-12: sin abrir en 120 días se borra todo; antes, no', async () => {
  const memo = memoria();
  await nuevo(memo, '16/03/2026').crear(CONTRASENA);
  assert.equal(nuevo(memo, '13/07/2026').borrarSiCaducado(), false); // 119 días
  assert.ok(nuevo(memo).existe());
  assert.equal(nuevo(memo, '14/07/2026').borrarSiCaducado(), true); // 120 días
  assert.ok(!nuevo(memo).existe());
});

test('borrarTodo olvida la llave y el contenido', async () => {
  const memo = memoria();
  const almacen = nuevo(memo);
  await almacen.crear(CONTRASENA);
  almacen.borrarTodo();
  assert.ok(!almacen.abierto() && !almacen.existe());
});

test('sin Web Crypto la app avisa y no guarda', async () => {
  const contexto = cargarApp();
  contexto.crypto = undefined;
  const almacen = contexto.App.almacenCifrado.nuevo({
    almacenamiento: memoria(),
    hoy: () => fecha('16/03/2026'),
  });
  assert.equal(almacen.disponible(), false);
  await falla(almacen.crear(CONTRASENA), 'SIN_SOPORTE');
});

// --- Manipulación y datos rotos -----------------------------------------------------------------

/** Cambia un bit del byte `posicion` de un texto en base64 y lo devuelve en base64. */
function cambiarByte(base64, posicion) {
  const bytes = Buffer.from(base64, 'base64');
  bytes[posicion] ^= 1;
  return bytes.toString('base64');
}

/** Almacén con datos de prueba ya guardados; devuelve la memoria y el sobre tal como quedó. */
async function almacenConDatos() {
  const memo = memoria();
  const almacen = nuevo(memo);
  await almacen.crear(CONTRASENA);
  await almacen.guardar({ '00001234S': { datos: { nombre: 'Persona 01' }, ultimoUso: '2026-03-16' } });
  return { memo, sobre: JSON.parse(memo.crudo(CLAVE)) };
}

async function abreComoDatosDanados(sobreModificado) {
  const memo = memoria();
  memo.guardar(CLAVE, sobreModificado);
  const almacen = nuevo(memo);
  await assert.rejects(almacen.abrir(CONTRASENA), (error) => {
    assert.ok(error instanceof almacenCifrado.ErrorAlmacen, 'error propio, no una excepción cualquiera');
    assert.ok(['DATOS_DANADOS', 'CONTRASENA_INCORRECTA'].includes(error.codigo), error.codigo);
    assert.ok(error.message.length > 10, 'con un mensaje que se pueda enseñar');
    return true;
  });
  assert.ok(!almacen.abierto(), 'no deja la sesión abierta');
}

test('M-11 un byte cambiado en los datos cifrados da un error claro, nunca datos distintos', async () => {
  const { sobre } = await almacenConDatos();
  const largo = Buffer.from(sobre.datos.cifrado, 'base64').length;
  for (const posicion of [0, Math.floor(largo / 2), largo - 1]) {
    // la última posición es la etiqueta de autenticación de AES-GCM
    const memo = memoria();
    memo.guardar(CLAVE, {
      ...sobre,
      datos: { ...sobre.datos, cifrado: cambiarByte(sobre.datos.cifrado, posicion) },
    });
    await falla(nuevo(memo).abrir(CONTRASENA), 'DATOS_DANADOS');
  }
});

test('M-11 el IV, la llave envuelta y la sal tampoco se pueden tocar sin que salte el error', async () => {
  const { sobre } = await almacenConDatos();
  await abreComoDatosDanados({ ...sobre, datos: { ...sobre.datos, iv: cambiarByte(sobre.datos.iv, 0) } });
  await abreComoDatosDanados({ ...sobre, llave: { ...sobre.llave, iv: cambiarByte(sobre.llave.iv, 3) } });
  await abreComoDatosDanados({
    ...sobre,
    llave: { ...sobre.llave, cifrada: cambiarByte(sobre.llave.cifrada, 5) },
  });
  await abreComoDatosDanados({ ...sobre, kdf: { ...sobre.kdf, sal: cambiarByte(sobre.kdf.sal, 0) } });
});

test('M-11 los datos y la llave envuelta no se pueden intercambiar (están atados a su uso)', async () => {
  const { sobre } = await almacenConDatos();
  await abreComoDatosDanados({ ...sobre, datos: { iv: sobre.llave.iv, cifrado: sobre.llave.cifrada } });
});

test('M-11 un sobre incompleto, con otro tipo de dato o con texto que no es base64 se rechaza', async () => {
  const { sobre } = await almacenConDatos();
  for (const roto of [
    {},
    { ...sobre, version: 2 },
    { ...sobre, llave: null },
    { ...sobre, datos: undefined },
    { ...sobre, kdf: { ...sobre.kdf, sal: '%%%no-es-base64%%%' } },
    { ...sobre, kdf: { ...sobre.kdf, vueltas: '600000' } },
    { ...sobre, datos: { iv: '¿?', cifrado: sobre.datos.cifrado } },
    { ...sobre, datos: { iv: sobre.datos.iv, cifrado: '' } },
  ]) {
    await abreComoDatosDanados(roto);
  }
});

test('M-11 contraseña errónea: no abre, no cambia lo guardado y la buena sigue funcionando', async () => {
  const { memo } = await almacenConDatos();
  const antes = memo.crudo(CLAVE);
  for (const mala of ['', 'x', 'contrasena demo 2026', 'Contrasena Demo 2026 ']) {
    await falla(nuevo(memo).abrir(mala), 'CONTRASENA_INCORRECTA');
  }
  assert.equal(memo.crudo(CLAVE), antes);
  const coleccion = await nuevo(memo).abrir(CONTRASENA);
  assert.equal(coleccion['00001234S'].datos.nombre, 'Persona 01');
});

test('M-11 la misma contraseña escrita con acento compuesto o descompuesto abre igual (NFKC)', async () => {
  const memo = memoria();
  await nuevo(memo).crear('Contraseña 1234 ñandú'.normalize('NFC'));
  await nuevo(memo).abrir('Contraseña 1234 ñandú'.normalize('NFD'));
});

test('M-11 con localStorage roto (JSON mal formado) la app no se cae: es como no tener guardado', async () => {
  const { cargar } = require('../../../comun/pruebas/cargar');
  const contexto = cargar(['comun/js/texto.js', 'comun/js/pantalla.js']);
  const guardado = new Map([[CLAVE, '{"version":1,"kdf":{"algoritmo":"PBKDF2-SH']]);
  contexto.localStorage = {
    getItem: (clave) => guardado.get(clave) ?? null,
    setItem: (clave, valor) => guardado.set(clave, valor),
    removeItem: (clave) => guardado.delete(clave),
  };
  const almacen = almacenCifrado.nuevo({
    almacenamiento: contexto.Kit.pantalla.almacen,
    hoy: () => fecha('16/03/2026'),
  });
  assert.equal(almacen.existe(), false);
  assert.equal(almacen.borrarSiCaducado(), false);
  await falla(almacen.abrir(CONTRASENA), 'DATOS_DANADOS');
  await almacen.crear(CONTRASENA); // y se puede empezar de nuevo encima del resto
  assert.ok(JSON.parse(guardado.get(CLAVE)).datos);
});

test('M-11 con JSON válido pero de otra forma (lista, número, texto) tampoco se abre ni se borra por error', async () => {
  for (const intruso of [[], 7, 'texto', { version: 1 }]) {
    const memo = memoria();
    memo.guardar(CLAVE, intruso);
    const almacen = nuevo(memo);
    assert.equal(almacen.borrarSiCaducado(), false, JSON.stringify(intruso));
    if (almacen.existe()) await falla(almacen.abrir(CONTRASENA), 'DATOS_DANADOS');
  }
});

test('M-12 con el reloj simulado: abrir reinicia el plazo y se borra a los 120 días exactos sin abrir', async () => {
  const memo = memoria();
  let dia = fecha('01/01/2026');
  const almacen = almacenCifrado.nuevo({ almacenamiento: memo, hoy: () => dia });
  await almacen.crear(CONTRASENA);
  dia = fecha('30/04/2026'); // 119 días después
  assert.equal(almacen.borrarSiCaducado(), false);
  await almacen.abrir(CONTRASENA);
  await almacen.guardar({ a: 1 }); // lo que hace la app al abrir: el último uso pasa a hoy
  dia = fecha('28/08/2026'); // 120 días desde el 30/04
  assert.equal(almacen.borrarSiCaducado(), true);
  assert.ok(!almacen.existe() && !almacen.abierto());
  assert.equal(memo.crudo(CLAVE), undefined);
});

test('M-12 el plazo se cuenta en días de calendario: cruza un año bisiesto y un cambio de hora', async () => {
  const memo = memoria();
  await nuevo(memo, '01/11/2027').crear(CONTRASENA);
  assert.equal(nuevo(memo, '28/02/2028').borrarSiCaducado(), false); // 119 días (2028 es bisiesto)
  assert.equal(nuevo(memo, '29/02/2028').borrarSiCaducado(), true); // 120 días
});

test('M-12 una fecha de último uso ilegible o futura no borra nada', async () => {
  const { sobre } = await almacenConDatos();
  for (const ultimoUso of ['', 'ayer', '2026-13-45', undefined, null, 20260316]) {
    const memo = memoria();
    memo.guardar(CLAVE, { ...sobre, ultimoUso });
    assert.equal(nuevo(memo, '16/03/2030').borrarSiCaducado(), false, String(ultimoUso));
    assert.ok(nuevo(memo).existe());
  }
  const futuro = memoria();
  futuro.guardar(CLAVE, { ...sobre, ultimoUso: '2030-01-01' });
  assert.equal(nuevo(futuro, '16/03/2026').borrarSiCaducado(), false);
});
