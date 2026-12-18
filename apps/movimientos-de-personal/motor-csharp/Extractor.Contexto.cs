namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>
    /// Lo que los pasos de <see cref="Extrae"/> se van pasando: las páginas leídas, lo ya extraído, lo dudoso, las notas y de dónde sale cada dato.
    /// Antes todo esto eran variables sueltas de un único método de 500 líneas; ahora cada paso es una función con nombre y este es su estado compartido.
    /// </summary>
    sealed class Contexto
    {
        public Contexto(List<Pagina> paginas, Func<Pagina, List<string>>? releeBandas) { Paginas = paginas; ReleeBandas = releeBandas; }

        public List<Pagina> Paginas { get; }
        /// <summary>Segunda lectura de una página por franjas (la da el motor OCR); null si no hay motor, como en las pruebas.</summary>
        public Func<Pagina, List<string>>? ReleeBandas { get; }
        public Dictionary<string, string> Datos { get; } = new();
        /// <summary>Se reasigna (no solo se amplía) en el cotejo, de ahí el «set».</summary>
        public List<string> Dudosos { get; set; } = new();
        public List<string> Notas { get; } = new();
        public Dictionary<string, string> Proc { get; } = new();
        /// <summary>Los archivos de los que sale la identidad, para que el cotejo del final no se confirme con ellos mismos.</summary>
        public List<string> OrigenesIdentidad { get; } = new();
        /// <summary>Campos de nombre que ya vienen de la fusión de lecturas (el cotejo final no los da por confirmados).</summary>
        public HashSet<string> DeFusion { get; } = new();
        /// <summary>L91b: la línea 3 de la banda empieza más a la derecha que las otras: el principio de los apellidos está tapado.</summary>
        public bool NombresTapados { get; set; }

        public void Origen(string campo, Pagina? pag, string como) =>
            Proc[campo] = pag == null ? como : $"{Path.GetFileName(pag.Origen ?? "")} · {Clasificador.Describe(pag.Tipo)} · {como}";

        public void SetDefault(string campo, string valor) { if (!Datos.ContainsKey(campo)) Datos[campo] = valor; }

        public List<Pagina> Para(string campo) => Clasificador.PaginasQueAportan(Paginas, campo);

        /// <summary>Marca un campo a revisar una sola vez.</summary>
        public void ARevisar(string campo) { if (!Dudosos.Contains(campo)) Dudosos.Add(campo); }

        public ResultadoExtraccion Resultado()
        {
            var r = new ResultadoExtraccion();
            foreach (var kv in Datos) { var v = Normaliza(kv.Key, kv.Value); if (v.Length > 0) r.Datos[kv.Key] = v; }
            r.Dudosos = Dudosos.Distinct().OrderBy(x => x, StringComparer.Ordinal).ToList();
            r.Notas = string.Join(" ", Notas);
            foreach (var kv in Proc) if (r.Datos.ContainsKey(kv.Key)) r.Procedencia[kv.Key] = kv.Value;
            return r;
        }
    }
}
