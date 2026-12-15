namespace Lector.Core;

/// <summary>
/// L40: cuadra el domicilio leído en varios documentos. Hasta ahora se leía de UNA página y el callejero solo validaba la calle, de modo que un número de portal
/// equivocado salía sellado como cierto. El único dato duro sobre un número es que dos papeles independientes digan lo mismo; si no lo dicen, se avisa.
/// Nunca compone una dirección mezclando trozos: elige una lectura entera. Ante la duda, marca a revisar. Quien llama decide si consulta el interruptor L40.
/// </summary>
public static class CotejoDomicilio
{
    /// <summary>Una lectura de domicilio: el texto ya compuesto, de qué tipo de documento sale (nombres de <c>Clasificador</c>) y si el callejero validó su calle.</summary>
    public sealed record Lectura(string Texto, string Origen, bool Validada);

    /// <summary>El domicilio que se queda, si hay que marcarlo en amarillo, por qué (frase para el usuario) y cuántas lecturas no vacías había.</summary>
    public sealed record Resultado(string Texto, bool ARevisar, string Motivo, int Fuentes);

    /// <summary>Más fiable primero: el reverso del DNI, luego el volante de padrón (oficial, aunque puede estar desactualizado) y, el último, el certificado bancario.</summary>
    static readonly string[] Fiabilidad = { "dni_reverso", "empadronamiento", "certificado_bancario" };

    sealed record Grupo(string Clave, string Calle, string Resto, List<Lectura> Miembros);

    public static Resultado Cotejar(IReadOnlyList<Lectura> lecturas)
    {
        var validas = (lecturas ?? Array.Empty<Lectura>()).Where(l => l != null && Geo.Norm(l.Texto ?? "").Length > 0).ToList();
        if (validas.Count == 0) return new Resultado("", true, "No se leyó ningún domicilio.", 0);
        if (validas.Count == 1) return new Resultado(validas[0].Texto.Trim(), !validas[0].Validada, "", 1);

        var grupos = Agrupa(validas);
        if (grupos.Count == 1) return Coinciden(grupos[0].Miembros, validas.Count);

        bool calleDifiere = grupos.Select(g => g.Calle).Distinct().Count() > 1;
        bool restoDifiere = grupos.Select(g => g.Resto).Distinct().Count() > 1;
        // Solo cambia la forma de escribir (p. ej. falta el tipo de vía): no hay discrepancia de calle ni de número.
        if (!calleDifiere && !restoDifiere) return Coinciden(validas, validas.Count);
        return calleDifiere ? DifierenCalle(validas, grupos) : DifierenResto(validas, grupos);
    }

    // ---- Agrupar por texto normalizado, y separar calle de resto con el partidor de Callejero ----

    static List<Grupo> Agrupa(List<Lectura> validas)
    {
        var grupos = new List<Grupo>();
        foreach (var l in validas)
        {
            var clave = Geo.Norm(l.Texto);
            var g = grupos.FirstOrDefault(x => x.Clave == clave);
            if (g == null)
            {
                var p = Callejero.Partir(l.Texto);
                grupos.Add(new Grupo(clave, Geo.Norm(p.Tipo.Length > 0 ? p.Tipo + " " + p.Nombre : p.Nombre), Geo.Norm(p.Resto), new List<Lectura> { l }));
            }
            else g.Miembros.Add(l);
        }
        return grupos.Select(g => g with { Calle = CalleSinTipoSiFalta(g, grupos) }).ToList();
    }

    /// <summary>Si una lectura no trae tipo de vía y otra sí, no es una calle distinta: se compara solo el nombre. Si las dos traen tipo y es distinto, sí lo es.</summary>
    static string CalleSinTipoSiFalta(Grupo g, List<Grupo> todos)
    {
        var p = Callejero.Partir(g.Miembros[0].Texto);
        var tipos = todos.Select(o => Geo.Norm(Callejero.Partir(o.Miembros[0].Texto).Tipo)).ToList();
        bool algunoSinTipo = tipos.Any(t => t.Length == 0);
        // Los que SÍ traen tipo tienen que coincidir entre ellos. Si una lectura dice calle y otra avenida,
        // son dos calles distintas aunque una tercera lectura se haya dejado el tipo de vía.
        bool tiposCompatibles = tipos.Where(t => t.Length > 0).Distinct().Count() <= 1;
        return algunoSinTipo && tiposCompatibles ? Geo.Norm(p.Nombre) : g.Calle;
    }

    // ---- Las reglas ----

    static Resultado Coinciden(List<Lectura> miembros, int fuentes)
    {
        var elegida = Elige(miembros);
        // Dos lecturas del MISMO tipo de documento pueden ser el mismo papel leído dos veces: no son confirmación independiente.
        if (!Independientes(miembros))
            return new Resultado(elegida.Texto.Trim(), !miembros.Any(m => m.Validada), (miembros.Any(m => string.IsNullOrWhiteSpace(m.Origen))
                    ? "Las lecturas coinciden, pero no se sabe de qué documento sale alguna: no cuenta como confirmación."
                    : "Las lecturas coinciden, pero salen del mismo tipo de documento: no cuentan como confirmación."), fuentes);
        return new Resultado(elegida.Texto.Trim(), false, $"{(miembros.Count == 2 ? "Dos documentos coinciden" : "Varios documentos coinciden")}: {Lista(miembros.Select(m => Nombre(m.Origen)).Distinct())}.", fuentes);
    }

    static Resultado DifierenCalle(List<Lectura> validas, List<Grupo> grupos)
    {
        var validadas = validas.Where(l => l.Validada).ToList();
        // Si solo una calle existe en el callejero, esa manda. Si no, decide la fiabilidad del documento:
        // «validas[0]» era el orden alfabético del nombre del archivo, que no significa nada.
        var elegida = validadas.Count == 1 ? validadas[0] : Elige(validas);
        return new Resultado(elegida.Texto.Trim(), true, "Los documentos no dicen la misma calle. " + Alternativas(elegida, grupos), validas.Count);
    }

    static Resultado DifierenResto(List<Lectura> validas, List<Grupo> grupos)
    {
        var elegida = Elige(validas);
        return new Resultado(elegida.Texto.Trim(), true, "El número o el piso no coinciden entre documentos. " + Alternativas(elegida, grupos), validas.Count);
    }

    /// <summary>Entre lecturas, la de documento más fiable (los textos comparten calle, así que «validada» casi no distingue) y, a igualdad, la validada con el callejero; a igualdad total, la primera.</summary>
    static Lectura Elige(IEnumerable<Lectura> lecturas) =>
        lecturas.Select((l, i) => (l, i)).OrderBy(x => Rango(x.l.Origen)).ThenBy(x => x.l.Validada ? 0 : 1).ThenBy(x => x.i).First().l;

    static int Rango(string? origen)
    {
        var i = Array.IndexOf(Fiabilidad, (origen ?? "").Trim());
        return i < 0 ? Fiabilidad.Length : i;
    }

    static bool Independientes(List<Lectura> miembros) =>
        miembros.Where(m => !string.IsNullOrWhiteSpace(m.Origen)).Select(m => m.Origen.Trim()).Distinct().Count() >= 2;

    // ---- Frases para el usuario ----

    static string Alternativas(Lectura elegida, List<Grupo> grupos)
    {
        var otras = grupos.Where(g => g.Clave != Geo.Norm(elegida.Texto)).Select(g => $"{Nombre(g.Miembros[0].Origen)} dice «{g.Miembros[0].Texto.Trim()}»");
        return $"Se ha dejado «{elegida.Texto.Trim()}» ({Nombre(elegida.Origen)}); {string.Join("; ", otras)}.";
    }

    static string Lista(IEnumerable<string> nombres) => string.Join(" y ", nombres);

    static string Nombre(string? origen) => (origen ?? "").Trim() switch
    {
        "dni_reverso" => "el reverso del DNI",
        "empadronamiento" => "el volante de empadronamiento",
        "certificado_bancario" => "el certificado bancario",
        "" => "otro documento",
        var o => "el documento «" + o.Replace('_', ' ') + "»",
    };
}
