/*
 * Callejero de DEMOSTRACIÓN: solo las calles inventadas de los documentos de muestra (demo/documentos) y algunas
 * parecidas a propósito, para probar que la corrección de la calle respeta su umbral de parecido (0,86).
 * No hay ninguna calle real. Ejemplo de calles que NO se cambian aunque se parezcan: «Ensayos» no sustituye a
 * «Ensayo», porque su parecido (0,83) no llega al umbral.
 *
 * Formato para cargar otro callejero (por ejemplo, el del INE de una provincia): un archivo que deje
 * `window.CallejeroDatos = { vias: { '<código postal>': ['<TIPO>|<Nombre>', …] } }` y se cargue con <script> en
 * lugar de este en `index.html`. Cada vía es el tipo de vía (`CL`, `AV`, `PL`, `CAMI`… como el INE) y el nombre,
 * separados por «|»; el nombre puede llevar el artículo detrás, entre paréntesis, como el INE: `Prueba (de la)`
 * se lee «de la Prueba». Los códigos postales son de 5 cifras (con ceros) y no hace falta que estén todos: solo
 * se comprueba la calle de los códigos postales que figuran.
 */
window.CallejeroDatos = {
  vias: {
    '28912': ['CL|Prueba (de la)', 'CL|Pradera (de la)', 'CL|Puerta (de la)'],
    '46934': ['AV|Ensayo (del)', 'AV|Ensayos (de los)', 'AV|Ensayo Viejo (del)'],
    '41905': ['PL|Simulacro (del)', 'PL|Simulador (del)', 'PL|Simulacro Nuevo (del)'],
    '08917': ['CL|Borrador (del)', 'CL|Bordador (del)', 'CL|Pinar Seco (del)'],
    '50921': ['CAMI|Maqueta (de la)', 'CAMI|Maquina (de la)'],
  },
};
