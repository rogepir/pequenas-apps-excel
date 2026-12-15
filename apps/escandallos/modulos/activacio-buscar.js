/* =====================================================================
   ACTIVACIÓ · Elegir el producto de la tarifa (F-2c). El mismo gesto que en el generador de escandalls (R-26, «producto primero»):
   se escribe el producto y se busca en TODA la tarifa; al elegirlo salen los proveedores que lo tienen, del más barato al más caro.
   También se puede empezar por el proveedor.
   La BÚSQUEDA, la agrupación por COD_ARTICULO, el orden por precio y el desplegable NO se repiten aquí: son TARIFA.crearBD(...).buscarArticulos /
   buscarProductos / buscarProveedores (tarifa-reglas.js) y BUSCADOR (buscador.js). Lo que sí está aquí es el hilo entre los dos campos,
   porque en escandall.js vive dentro de esa pantalla, mezclado con la cantidad, la unidad y el producto manual.
   ACT_SEL.crear({ prov, listaProv, prod, listaProd, info, bd: () => BD|null, alElegir(oferta), alLimpiar() }) -> { oferta(), reiniciar(), enfocar() }
   Una «oferta» es lo que da la tarifa: { cod_proveedor, proveedor, cod_articulo, articulo, precio, um, fecha_desde }.
   Todo se pinta con textContent (lo hace BUSCADOR).
   ===================================================================== */
(function () {
  'use strict';

  var ACT_SEL = {};
  var AYUDA_PROD = 'Escriu el producte (o tria abans un proveïdor)';

  function textoPrecio(o) {
    return o.precio > 0 ? CALC.fmt3Coma(o.precio) + ' €/' + o.um.toLowerCase() : 'sense preu';
  }
  ACT_SEL.textoPrecio = textoPrecio;

  ACT_SEL.crear = function (o) {
    var S = { prov: null, provAuto: false, grupo: null, oferta: null },
      despProv,
      despProd; // provAuto: el proveedor lo puso el propio producto (producto primero), no la persona

    function bd() {
      return o.bd();
    }
    function limpiar(vaciarCampo) {
      S.oferta = null;
      if (vaciarCampo) {
        S.grupo = null;
        o.prod.value = '';
      }
      o.alLimpiar();
    }
    function ponerAyuda(t) {
      o.info.textContent = t || '';
    }

    /* ---------- elegir ---------- */
    function elegirProducto(p) {
      S.oferta = p;
      o.prod.value = p.articulo.trim();
      ponerAyuda('');
      o.alElegir(p);
    }
    function elegirOferta(of) {
      S.grupo = null;
      S.prov = { cod: of.cod_proveedor, nombre: of.proveedor.trim() };
      S.provAuto = true;
      o.prov.value = S.prov.nombre;
      elegirProducto(of);
    }
    function mostrarOfertas(g, filtro) {
      // R-26 · los proveedores que tienen el producto, del más barato al más caro (ya vienen ordenados)
      var q = TARIFA.normalizar(filtro || ''),
        visibles = g.ofertas.filter(function (x) {
          return !q || TARIFA.normalizar(x.proveedor).indexOf(q) > -1;
        });
      despProv.mostrar(
        visibles.map(function (x) {
          return {
            izq: x.proveedor.trim(),
            dcha: textoPrecio(x),
            aviso: !(x.precio > 0),
            valor: { oferta: x },
          };
        }),
        g.ofertas.length + ' proveïdors tenen «' + g.articulo.trim() + '» · del més barat al més car',
        'Cap proveïdor coincideix',
      );
    }
    function elegirGrupo(g) {
      o.prod.value = g.articulo.trim();
      if (g.ofertas.length === 1) {
        elegirOferta(g.ofertas[0]);
        return;
      }
      S.prov = null;
      o.prov.value = '';
      limpiar(false);
      S.grupo = g;
      ponerAyuda('Tria el proveïdor de «' + g.articulo.trim() + '».');
      o.prov.focus();
      mostrarOfertas(g, '');
    }
    function elegirProveedor(v) {
      if (v.oferta) {
        elegirOferta(v.oferta);
        return;
      }
      S.grupo = null;
      S.prov = v;
      S.provAuto = false;
      o.prov.value = v.nombre;
      ponerAyuda('');
      o.prod.disabled = false;
      o.prod.placeholder = 'Escriu per buscar…';
      o.prod.value = '';
      limpiar(false);
      o.prod.focus();
    }

    /* ---------- buscar ---------- */
    function buscarProveedores() {
      var t = o.prov.value;
      if (S.prov && t !== S.prov.nombre) {
        S.prov = null;
        limpiar(true);
      }
      if (S.grupo && !t.trim()) {
        mostrarOfertas(S.grupo, '');
        return;
      }
      if (!bd()) {
        despProv.cerrar();
        return;
      }
      if (despProv.corto(t)) return; // E-03
      if (S.grupo) {
        mostrarOfertas(S.grupo, t);
        return;
      }
      var r = bd().buscarProveedores(t, 25);
      despProv.mostrar(
        r.map(function (p) {
          return {
            izq: p.proveedor.trim(),
            dcha: p.n_productos + ' prod.',
            valor: { cod: p.cod_proveedor, nombre: p.proveedor.trim() },
          };
        }),
        r.length + ' resultats',
        'Sense resultats',
      );
    }
    function buscarProductos() {
      var t = o.prod.value;
      if (S.oferta && t.trim() !== S.oferta.articulo.trim()) {
        limpiar(false);
        if (S.provAuto) {
          S.prov = null;
          S.provAuto = false;
          o.prov.value = '';
        } // se cambia de producto: el proveedor que venía con el anterior no se queda puesto
      }
      S.grupo = null;
      if (!bd()) {
        despProd.cerrar();
        return;
      }
      if (despProd.corto(t)) return; // E-03
      if (!S.prov) {
        // R-26 · producto primero: en toda la tarifa, agrupado por artículo
        var gr = bd().buscarArticulos(t, 40);
        despProd.mostrar(
          gr.map(function (g) {
            var x = g.ofertas[0],
              n = g.ofertas.length;
            return {
              izq: g.articulo.trim(),
              dcha:
                n === 1
                  ? textoPrecio(x) + ' · ' + x.proveedor.trim().slice(0, 22)
                  : n + ' proveïdors · des de ' + textoPrecio(x),
              aviso: !(x.precio > 0),
              valor: { grupo: g },
            };
          }),
          gr.length + ' resultats a tota la tarifa',
          'Sense resultats',
        );
        return;
      }
      var r = bd().buscarProductos(S.prov.cod, t, 40);
      despProd.mostrar(
        r.map(function (p) {
          return { izq: p.articulo.trim(), dcha: textoPrecio(p), aviso: !(p.precio > 0), valor: p };
        }),
        r.length + ' resultats · ' + S.prov.nombre,
        'Sense resultats',
      );
    }

    despProv = BUSCADOR.crear(o.prov, o.listaProv, elegirProveedor);
    despProd = BUSCADOR.crear(o.prod, o.listaProd, function (v) {
      if (v.grupo) elegirGrupo(v.grupo);
      else elegirProducto(v);
    });
    o.prov.addEventListener('input', buscarProveedores);
    o.prov.addEventListener('focus', function () {
      this.select();
      if (S.grupo) mostrarOfertas(S.grupo, '');
    });
    o.prod.addEventListener('input', buscarProductos);
    o.prod.addEventListener('focus', function () {
      if (S.oferta) this.select();
    });
    o.prod.placeholder = AYUDA_PROD;

    return {
      oferta: function () {
        return S.oferta;
      },
      // vacía los dos campos y la selección (tras añadir a la ronda, o al cambiar de tarifa)
      reiniciar: function () {
        S.prov = null;
        S.provAuto = false;
        S.grupo = null;
        o.prov.value = '';
        despProv.cerrar();
        despProd.cerrar();
        ponerAyuda('');
        o.prod.placeholder = AYUDA_PROD;
        limpiar(true);
      },
      enfocar: function () {
        o.prod.focus();
      },
    };
  };

  window.ACT_SEL = ACT_SEL;
})();
