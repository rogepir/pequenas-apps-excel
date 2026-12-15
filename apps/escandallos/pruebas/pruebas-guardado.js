/* Pruebas F-1 · Guardar solo al pulsar «Desa» (R-46) y avisar de lo que no está guardado (R-47).
   Aquí va la lógica (HIST.guardar con id, GUARD.*). Que Excel, PDF y .json no escriban en el historial, y que la pantalla avise, no se prueba aquí:
   esta página no puede pulsar botones de otra.
   Todo contra un almacén falso: estas pruebas no tocan el historial de verdad de quien abra pruebas.html. */
(function () {
  'use strict';
  var P = BR.prueba,
    eq = BR.igual;

  function almFalso(inicial) {
    var d = { historial: inicial || [] };
    return {
      d: d,
      leer: function (k, def) {
        return k in d ? d[k] : def;
      },
      escribir: function (k, v) {
        d[k] = JSON.parse(JSON.stringify(v));
        return true;
      },
    };
  }
  function esc(cliente, pax) {
    return {
      cliente: cliente,
      evento: 'Sopar',
      fecha: '01/01/2026',
      pax: pax,
      horas_mano_obra: 1,
      lineas: [
        {
          descripcion: 'Pa',
          cantidad: 2,
          precio_unitario: 1.5,
          um: 'KG',
          es_material: false,
          cod_proveedor: '',
          cod_articulo: '',
          nombre_tiquet: '',
          visible_tiquet: true,
        },
      ],
    };
  }
  function viejo(id, guardat) {
    return { id: id, guardat: guardat, datos: ALM.aDict(esc('Viejo ' + id, 1), guardat) };
  }
  function clientes(H) {
    return H.listar().map(function (x) {
      return x.datos.client;
    });
  }

  P(
    'R-46 guardar con el id de uno que ya está en el historial lo ACTUALIZA: sigue habiendo uno, con el mismo id y los datos nuevos',
    function () {
      var H = HIST.crear(almFalso()),
        a = H.guardar(esc('Primera', 10));
      var b = H.guardar(esc('Segunda', 25), a.id);
      eq(b.id, a.id, 'mismo id');
      eq(H.listar().length, 1, 'no hay copia');
      eq([H.listar()[0].datos.client, H.listar()[0].datos.pax], ['Segunda', 25], 'con los datos nuevos');
    },
  );
  P('R-46 guardar tres veces seguidas con el mismo id deja UNO (antes dejaba tres)', function () {
    var H = HIST.crear(almFalso()),
      a = H.guardar(esc('X', 1));
    H.guardar(esc('X', 2), a.id);
    H.guardar(esc('X', 3), a.id);
    eq(H.listar().length, 1);
    eq(H.listar()[0].datos.pax, 3, 'el último valor');
  });
  P('R-46 guardar SIN id (o «com a còpia») crea otro y lo anterior no cambia', function () {
    var H = HIST.crear(almFalso()),
      a = H.guardar(esc('Original', 10)),
      b = H.guardar(esc('Copia', 10));
    eq(a.id === b.id, false, 'ids distintos');
    eq(clientes(H).sort(), ['Copia', 'Original']);
    eq(
      H.listar().filter(function (x) {
        return x.id === a.id;
      })[0].datos.client,
      'Original',
      'el original no se toca',
    );
  });
  P(
    'R-46 si el id ya no está en el historial (se eliminó), guarda como nuevo en vez de fallar o perderlo',
    function () {
      var H = HIST.crear(almFalso([viejo('v1', '2026-01-01T10:00:00')])),
        r = H.guardar(esc('Nuevo', 5), 'no-existe');
      eq(r !== null && r.id !== 'no-existe', true, 'se guarda con id propio');
      eq(H.listar().length, 2, 'y lo que había sigue');
      eq(
        H.guardar(esc('N', 1), 42 /* no es texto */).id !== undefined,
        true,
        'un id que no es texto no rompe nada',
      );
    },
  );
  P('R-46 actualizar no toca los otros, y el actualizado pasa a ser el más reciente', function () {
    var H = HIST.crear(
      almFalso([
        viejo('v1', '2026-01-01T10:00:00'),
        viejo('v2', '2026-02-01T10:00:00'),
        viejo('v3', '2026-03-01T10:00:00'),
      ]),
    );
    H.guardar(esc('Cambiado', 7), 'v1');
    eq(
      H.listar().map(function (x) {
        return x.id;
      }),
      ['v1', 'v3', 'v2'],
      'v1 arriba, el resto en su orden',
    );
    eq(clientes(H), ['Cambiado', 'Viejo v3', 'Viejo v2']);
  });
  P(
    'R-46 con el historial en el tope (500) actualizar no tira el más viejo; crear uno nuevo sí tira uno',
    function () {
      var l = [],
        i,
        z = function (n) {
          return (n < 10 ? '0' : '') + n;
        };
      for (i = 0; i < 500; i++)
        l.push(
          viejo(
            'm' + i,
            '2025-' + z(1 + (i % 12)) + '-' + z(1 + (Math.floor(i / 12) % 28)) + 'T' + z(i % 24) + ':00:00',
          ),
        );
      var a = almFalso(JSON.parse(JSON.stringify(l))),
        H = HIST.crear(a),
        n0 = H.listar().length;
      H.guardar(esc('Act', 1), 'm0');
      eq([n0, H.listar().length], [500, 500], 'actualizar: siguen 500');
      eq(
        H.listar().filter(function (x) {
          return x.id === 'm0';
        }).length,
        1,
        'y m0 no se duplicó',
      );
      H.guardar(esc('Otro', 1));
      eq(H.listar().length, 500, 'crear uno nuevo en el tope: sigue en 500 (tira el más viejo)');
    },
  );
  P('R-46 si el navegador no deja escribir, actualizar tampoco pierde lo que había', function () {
    var a = almFalso([viejo('v1', '2026-01-01T10:00:00')]);
    a.escribir = function () {
      return false;
    };
    var H = HIST.crear(a);
    eq(H.guardar(esc('Nuevo', 1), 'v1'), null, 'dice que no se guardó');
    eq(a.d.historial[0].datos.client, 'Viejo v1', 'lo guardado antes sigue igual');
  });

  P('R-47 hay cambios sin guardar solo si se ha tocado algo Y hay líneas', function () {
    eq([GUARD.hayPendiente(true, 3), GUARD.hayPendiente(true, 1)], [true, true]);
    eq(GUARD.hayPendiente(false, 3), false, 'recién guardado o abierto');
    eq(GUARD.hayPendiente(true, 0), false, 'sin líneas no hay nada que perder (ni se puede guardar)');
    eq(
      [GUARD.hayPendiente(undefined, 2), GUARD.hayPendiente(null, 2), GUARD.hayPendiente(1, 2)],
      [false, false, true],
      'valores raros no rompen',
    );
  });
  P(
    'R-47 el chip: «pendiente» manda; «desat» solo si está en el historial y tiene líneas; si no, nada',
    function () {
      eq(GUARD.estado(true, 2, null), 'pendiente', 'nuevo y tocado');
      eq(GUARD.estado(true, 2, 'abc'), 'pendiente', 'guardado pero tocado después');
      eq(GUARD.estado(false, 2, 'abc'), 'desat');
      eq(GUARD.estado(false, 2, null), '', 'abierto de un archivo: no está en el historial, no se dice nada');
      eq(GUARD.estado(false, 0, 'abc'), '', 'sin líneas nada');
      eq(GUARD.estado(true, 0, null), '');
    },
  );
  P(
    'R-46 el mensaje tras guardar distingue: nuevo, actualizado, copia, y «el que tenías ya no estaba»',
    function () {
      eq(GUARD.mensajeDesar({ id: 'n' }, null, false), "Desat a l'historial.");
      eq(GUARD.mensajeDesar({ id: 'a' }, 'a', false), "Pressupost actualitzat a l'historial.");
      eq(GUARD.mensajeDesar({ id: 'b' }, 'a', true), "Desat com a còpia nova a l'historial.");
      eq(
        /ja no era a l'historial/.test(GUARD.mensajeDesar({ id: 'b' }, 'a', false)),
        true,
        'si el id previo ya no estaba, lo dice',
      );
    },
  );
  P('R-47 el aviso al exportar solo sale si hay algo sin guardar', function () {
    eq(GUARD.avisoExportar(false), '');
    eq(/«Desa»/.test(GUARD.avisoExportar(true)), true);
  });
})();
