/**
 * App.clasificadorAcumulador — las evidencias que suma una página al clasificarla. Cada evidencia es
 * { id, tipo, peso, dura, enCabecera }: nunca lleva texto del documento, solo qué señal fue y cuánto pesa.
 * Se crea uno por página: nada se comparte entre páginas.
 */
(function (raiz) {
  'use strict';

  const DECIMALES = 1000;
  const redondear = (peso) => Math.round(peso * DECIMALES) / DECIMALES;

  function crear() {
    let evidencias = [];
    const quitar = (cuando) => {
      const antes = evidencias.length;
      evidencias = evidencias.filter((evidencia) => !cuando(evidencia));
      return evidencias.length < antes;
    };
    return {
      /** Suma una señal (si pesa algo). `dura`: dato con control propio; `enCabecera`: estaba arriba. */
      suma(id, tipo, peso, dura = false, enCabecera = false) {
        if (peso > 0) evidencias.push({ id, tipo, peso: redondear(peso), dura, enCabecera });
      },
      total: (tipo, ...salvo) =>
        evidencias.filter((e) => e.tipo === tipo && !salvo.includes(e.id)).reduce((s, e) => s + e.peso, 0),
      hay: (id, minimo = 0) => evidencias.some((e) => e.id === id && e.peso >= minimo),
      /** Quita las evidencias de un tipo: todas, o solo las de unos ids, o las que cumplan una función. */
      quita(tipo, ...criterio) {
        const [primero] = criterio;
        const cumple =
          typeof primero === 'function' ? primero : (e) => criterio.length === 0 || criterio.includes(e.id);
        return quitar((e) => e.tipo === tipo && cumple(e));
      },
      lista: () => evidencias.map((e) => ({ ...e })),
    };
  }

  raiz.App.clasificadorAcumulador = { crear };
})(typeof window !== 'undefined' ? window : globalThis);
