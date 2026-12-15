'use strict';

/** Las piezas de cifrado por separado (App.cifrado): llaves, IV y errores. El almacén entero se prueba aparte. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp } = require('./ayuda');

const { App } = cargarApp();
const { cifrado, almacenCifrado } = App;
const VUELTAS_DE_PRUEBA = 1000; // la derivación lenta de verdad ya se prueba en almacen-cifrado.test.js
const sal = () => cifrado.alAzar(cifrado.BYTES_SAL);
const envoltura = (contrasena, laSal = sal()) =>
  cifrado.derivarLlaveDeEnvoltura(contrasena, laSal, VUELTAS_DE_PRUEBA);

async function falla(promesa, codigo) {
  await assert.rejects(promesa, (error) => {
    assert.equal(error.codigo, codigo);
    return true;
  });
}

test('la llave de datos de la sesión no se puede exportar, ni la de envoltura', async () => {
  const llaveDeEnvoltura = await envoltura('Contrasena Demo 2026');
  const { llave } = await cifrado.crearLlaveDeDatos(llaveDeEnvoltura);
  assert.equal(llave.extractable, false);
  assert.equal(llaveDeEnvoltura.extractable, false);
  await assert.rejects(crypto.subtle.exportKey('raw', llave));
});

test('la llave de datos envuelta se abre con la misma contraseña y sal, y con otra no', async () => {
  const laSal = sal();
  const { llave, envuelta } = await cifrado.crearLlaveDeDatos(await envoltura('Contrasena Demo 2026', laSal));
  const cifrados = await cifrado.cifrarDatos(llave, { dato: 1 });
  const desenvuelta = await cifrado.desenvolverLlaveDeDatos(
    await envoltura('Contrasena Demo 2026', laSal),
    envuelta,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(await cifrado.descifrarDatos(desenvuelta, cifrados))), {
    dato: 1,
  });
  await falla(
    cifrado.desenvolverLlaveDeDatos(await envoltura('Otra contrasena 2026', laSal), envuelta),
    'CONTRASENA_INCORRECTA',
  );
  await falla(
    cifrado.desenvolverLlaveDeDatos(await envoltura('Contrasena Demo 2026', sal()), envuelta),
    'CONTRASENA_INCORRECTA',
  );
});

test('cada cifrado usa un IV de 12 bytes distinto, aunque el contenido sea el mismo', async () => {
  const { llave } = await cifrado.crearLlaveDeDatos(await envoltura('Contrasena Demo 2026'));
  const ivs = new Set();
  const cantidad = 300;
  for (let i = 0; i < cantidad; i++) {
    const { iv } = await cifrado.cifrarDatos(llave, { igual: true });
    assert.equal(cifrado.deBase64(iv).length, 12);
    ivs.add(iv);
  }
  assert.equal(ivs.size, cantidad);
});

test('la sal y el IV de la llave envuelta son nuevos en cada llave de datos', async () => {
  const llaveDeEnvoltura = await envoltura('Contrasena Demo 2026');
  const a = await cifrado.crearLlaveDeDatos(llaveDeEnvoltura);
  const b = await cifrado.crearLlaveDeDatos(llaveDeEnvoltura);
  assert.notEqual(a.envuelta.iv, b.envuelta.iv);
  assert.notEqual(a.envuelta.cifrada, b.envuelta.cifrada);
  assert.notEqual(Buffer.from(sal()).toString('hex'), Buffer.from(sal()).toString('hex'));
});

test('descifrar con otra llave de datos da «datos dañados», sin más detalle', async () => {
  const una = (await cifrado.crearLlaveDeDatos(await envoltura('Contrasena Demo 2026'))).llave;
  const otra = (await cifrado.crearLlaveDeDatos(await envoltura('Contrasena Demo 2026'))).llave;
  const datos = await cifrado.cifrarDatos(una, { secreto: 'Persona 01' });
  await assert.rejects(cifrado.descifrarDatos(otra, datos), (error) => {
    assert.equal(error.codigo, 'DATOS_DANADOS');
    assert.equal(error.message, 'Los datos guardados no se pueden leer.');
    return true;
  });
});

test('mensajeDeError enseña los mensajes propios y esconde cualquier otra excepción', () => {
  const propio = new cifrado.ErrorAlmacen('X', 'La contraseña no es correcta.');
  assert.equal(almacenCifrado.mensajeDeError(propio), 'La contraseña no es correcta.');
  for (const ajeno of [new TypeError('detalle interno'), new Error('/ruta/privada'), 'texto', null]) {
    assert.equal(almacenCifrado.mensajeDeError(ajeno), 'No se pudo completar la operación.');
  }
});
