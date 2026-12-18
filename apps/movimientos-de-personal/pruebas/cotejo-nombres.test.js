'use strict';

/** Cotejo de nombres: piezas cortas, orden y nombre seguido en el otro papel. Nombres inventados. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, fecha } = require('./ayuda');

const { App } = cargarApp();
const { cotejo, lecturaPaginas } = App;
const HOY = fecha('16/03/2026');
const DNI = '00002774Z';

/** Un papel que no es de identidad (una nómina, un certificado): el nombre se exige seguido. */
const huella = (texto) => ({ ...cotejo.huella(texto, lecturaPaginas.leer(texto, HOY)), deIdentidad: false });
const confirma = (texto, apellidos, nombre) =>
  cotejo.confirma(
    huella(texto),
    DNI,
    cotejo.piezasDeNombre(apellidos, nombre),
    cotejo.ordenesDeNombre(apellidos, nombre),
  );

test('una pieza de 3 letras solo vale como palabra entera', () => {
  assert.equal(confirma(`Titular: GIL PAZ ROSA NIF ${DNI}`, 'GIL PAZ', 'ROSA'), true);
  assert.equal(confirma(`Titular: GILBERTO PAZ ROSA NIF ${DNI}`, 'GIL PAZ', 'ROSA'), false);
});

test('las piezas van en el orden del reparto: apellidos y nombre, o nombre y apellidos', () => {
  assert.equal(confirma(`Titular: SOLER VIDAL ENRIQUE NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), true);
  assert.equal(confirma(`Titular: ENRIQUE SOLER VIDAL NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), true);
  assert.equal(confirma(`Titular: VIDAL SOLER ENRIQUE NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), false);
});

test('el nombre tiene que ir seguido: con otra palabra en medio es otro nombre', () => {
  assert.equal(confirma(`Titular: ENRIQUE MOLINA SOLER VIDAL NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), false);
  assert.equal(confirma(`Titular: SOLER VIDAL BOSCH ENRIQUE NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), false);
});

test('un apellido de más pegado delante o detrás no confirma el nombre', () => {
  assert.equal(confirma(`Titular: FLORES SOLER VIDAL ENRIQUE NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), false);
  assert.equal(confirma(`Titular: SOLER VIDAL ENRIQUE MARTIN NIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'), false);
});

test('rótulos y partículas entre las piezas no rompen el nombre', () => {
  assert.equal(
    confirma(`Apellidos: SOLER DE LA VIDAL\nNombre: ENRIQUE\nNIF ${DNI}`, 'SOLER VIDAL', 'ENRIQUE'),
    true,
  );
});

test('un documento de identidad, con sus columnas mezcladas, solo se mira en orden', () => {
  const anverso = `APELLIDOS\nSOLER\nVIDAL\nNOMBRE\nENRIQUE\nSEXO\nM\nNACIONALIDAD\nESP\nNUM SOPORTE\nDNI ${DNI}`;
  const papel = { ...huella(anverso), deIdentidad: true };
  const piezas = cotejo.piezasDeNombre('SOLER VIDAL', 'ENRIQUE');
  assert.equal(cotejo.confirma(papel, DNI, piezas, cotejo.ordenesDeNombre('SOLER VIDAL', 'ENRIQUE')), true);
  assert.equal(cotejo.confirma(papel, DNI, piezas, cotejo.ordenesDeNombre('VIDAL SOLER', 'ENRIQUE')), false);
});
