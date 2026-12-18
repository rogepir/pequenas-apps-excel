namespace Lector.Core;

/// <summary>
/// L62: el final de la dirección (portal, piso, puerta) solo queda en verde si dos reconocedores lo leyeron de verdad igual.
/// <see cref="RestoDomicilio"/> compara los textos; esta clase comprueba además que la segunda lectura existió: una caja sin
/// segunda lectura conserva su texto en <see cref="Pagina.Alternativa"/> y «coincidiría» consigo misma sin que nadie la contrastara.
/// </summary>
public static class ContrasteDomicilio
{
    /// <summary>Un carácter leído con menos confianza que esta cifra no se da por confirmado, ni siquiera si el otro reconocedor lee lo mismo.</summary>
    const float ConfianzaMinimaCaracter = 0.5f;

    /// <param name="Texto">La dirección con su final ya arreglado.</param>
    /// <param name="Contrastado">Se puede dar el final por bueno sin revisar.</param>
    public sealed record Resultado(string Texto, bool Contrastado);

    public static Resultado Evalua(Pagina pagina, Correccion primera, IEnumerable<string> cps, Func<string, bool>? esProvincia)
    {
        var otraLeida = Domicilio.Extrae(pagina.Alternativa(), esProvincia).GetValueOrDefault("domicilio");
        var (texto, contrastado) = RestoDomicilio.Contrasta(primera, otraLeida, Callejero.Corregir(otraLeida, cps));
        if (contrastado && Mejoras.L62b_ContrasteReal && !TramoLeidoDosVeces(pagina, primera.Resto)) contrastado = false;
        return new Resultado(texto, contrastado);
    }

    /// <summary>
    /// El final de la dirección (<paramref name="resto"/>, tal como se leyó) aparece en la página y todas las cajas que lo forman tienen
    /// segunda lectura fiable y letras seguras. Si no se encuentra en la página (otra fuente de texto), no se puede asegurar: false.
    /// Si aparece más de una vez, tienen que cumplirlo todas.
    /// </summary>
    public static bool TramoLeidoDosVeces(Pagina pagina, string resto)
    {
        var buscado = RestoDomicilio.Plano(resto);
        if (buscado.Length == 0) return false;
        var letras = Letras(pagina);
        var plano = new string(letras.Select(l => l.Letra).ToArray());
        bool encontrado = false;
        for (int i = plano.IndexOf(buscado, StringComparison.Ordinal); i >= 0; i = plano.IndexOf(buscado, i + 1, StringComparison.Ordinal))
        {
            encontrado = true;
            if (letras.Skip(i).Take(buscado.Length).Any(l => !l.Caja.TieneSegundaLectura || l.Confianza < ConfianzaMinimaCaracter)) return false;
        }
        return encontrado;
    }

    sealed record LetraDeCaja(char Letra, Caja Caja, float Confianza);

    /// <summary>Las letras y cifras de la página en orden de lectura, con su caja y su confianza (1 si no se sabe: lectura sin datos por carácter).</summary>
    static List<LetraDeCaja> Letras(Pagina pagina)
    {
        var salida = new List<LetraDeCaja>();
        foreach (var caja in pagina.Filas().SelectMany(f => f))
        {
            var texto = caja.Texto;
            bool alineada = caja.ConfCaracteres != null && caja.ConfCaracteres.Length == texto.Length;
            for (int i = 0; i < texto.Length; i++)
            {
                var plano = RestoDomicilio.Plano(char.ToUpperInvariant(texto[i]).ToString());
                if (plano.Length == 1) salida.Add(new LetraDeCaja(plano[0], caja, alineada ? caja.ConfCaracteres![i] : 1f));
            }
        }
        return salida;
    }
}
