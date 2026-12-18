using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L104: el reverso de un DNI/NIE al que le falta el rótulo «DOMICILIO» (tapado, borroso) y el de «LUGAR DE NACIMIENTO». El orden del reverso es fijo: calle, población,
/// provincia y, debajo, el lugar de nacimiento (que también es población + provincia) y la filiación («PADRE / MADRE»). Sin rótulos, la dirección es la PRIMERA terna
/// calle + población del callejero + su provincia, y solo si debajo hay otra cosa que la deje claro (el lugar de nacimiento o la filiación): una página con solo el
/// lugar de nacimiento (población + provincia sin calle encima) no da domicilio. Todo a revisar: lo decide el orden de las líneas, no un rótulo.
/// </summary>
public static class DomicilioSinRotulo
{
    const int PalabrasMaximasDeUnaPoblacion = 5;
    const int LetrasMinimasDeLaCalle = 4;
    const int FilasQueSeMiranDebajo = 4;
    static readonly Regex ReFechaYLugar = new(@"^\d{2}\s?\d{2}\s?\d{4}\s*[A-Za-z]{3,}", RegexOptions.CultureInvariant);
    // lo que no puede ser una calle: rótulos de otros bloques y de la oficina que expide el documento
    static readonly string[] NoEsCalle = { "NACIMIENTO", "NAIXEMENT", "PLACEOFBIRTH", "HIJO", "FILL", "PADRES", "PARES", "DOMICIL", "ADDRESS", "OBSERVACIONES", "REMARKS", "ISSUING", "AUTORIDAD", "EQUIPO", "EQUIP", "ESPANA" };
    static readonly string[] SenalesDeNacimiento = { "NACIMIENTO", "NAIXEMENT", "PLACEOFBIRTH", "HIJO", "FILL", "PADRES", "PARES" };
    const string ConfundiblesConC = "O0QGDE";

    sealed record Fila(string Texto, string Otro);

    /// <summary>La dirección (domicilio, población, provincia) del reverso, o vacío si la página no la deja clara.</summary>
    public static Dictionary<string, string> Extrae(Pagina pag, Func<string, bool> esProvincia)
    {
        var filas = pag.Filas().Select(f => new Fila(Texto.Colapsa(string.Join(" ", f.Select(c => c.Texto.Trim()))), Texto.Colapsa(string.Join(" ", f.Select(c => (c.TextoOtro ?? c.Texto).Trim())))))
            .Where(f => f.Texto.Length > 1 && !Mrz.ParecidaAMrz(f.Texto)).ToList();
        if (filas.Any(f => ReFechaYLugar.IsMatch(f.Texto))) return new();   // el reverso de la TIE lleva la dirección debajo del lugar de nacimiento: otro orden
        for (int i = 2; i < filas.Count; i++)
        {
            if (!EsProvincia(filas[i].Texto, esProvincia) || !EsPoblacion(filas[i - 1].Texto) || !EsCalle(filas[i - 2])) continue;
            if (!HayNacimientoDebajo(filas, i + 1)) return new();
            return new() { ["domicilio"] = Calle(filas[i - 2]), ["poblacion"] = filas[i - 1].Texto, ["provincia"] = filas[i].Texto };
        }
        return new();
    }

    static bool SinCifras(string t) => !t.Any(char.IsDigit);

    static bool EsProvincia(string t, Func<string, bool> esProvincia) => SinCifras(t) && t.Split(' ').Length <= 3 && esProvincia(t);

    static bool EsPoblacion(string t) => SinCifras(t) && t.Split(' ').Length <= PalabrasMaximasDeUnaPoblacion && Geo.NormalizaPoblacion(t).validada;

    /// <summary>Una línea con letras que no es un rótulo de otro bloque ni una población o provincia (el lugar de nacimiento no puede hacer de calle).</summary>
    static bool EsCalle(Fila f)
    {
        var plano = Texto.Plano(f.Texto);
        if (plano.Count(char.IsLetter) < LetrasMinimasDeLaCalle || NoEsCalle.Any(plano.Contains)) return false;
        return !(SinCifras(f.Texto) && (EsPoblacion(f.Texto) || Geo.NormalizaProvincia(f.Texto).validada));
    }

    /// <summary>Debajo de la provincia viene el lugar de nacimiento (otra población + provincia) o la filiación («A / B»), o el rótulo de alguno de los dos.</summary>
    static bool HayNacimientoDebajo(List<Fila> filas, int desde)
    {
        var debajo = filas.Skip(desde).Take(FilasQueSeMiranDebajo).ToList();
        for (int k = 0; k + 1 < debajo.Count; k++)
            if (EsPoblacion(debajo[k].Texto) && Geo.NormalizaProvincia(debajo[k + 1].Texto).validada && SinCifras(debajo[k + 1].Texto)) return true;
        return debajo.Any(f => Regex.IsMatch(f.Texto, @"\p{L}\s?/\s?\p{L}") || SenalesDeNacimiento.Any(Texto.Plano(f.Texto).Contains));
    }

    /// <summary>
    /// L109: un reconocedor lee «OPIRINEU SN ENT» y el otro «CPIRINEUSNENT»: el tipo de vía «C» va pegado a la calle. Si el otro lee «C» + las mismas letras y el primer
    /// carácter del primero es de los que se confunden con una C, es «C PIRINEU SN ENT».
    /// </summary>
    static string Calle(Fila f)
    {
        if (!Mejoras.L109_TipoDeViaPegado) return f.Texto;
        var uno = Texto.Plano(f.Texto); var otro = Texto.Plano(f.Otro);
        if (uno.Length < 4 || uno.Length != otro.Length || otro[0] != 'C' || uno[0] == 'C' || !ConfundiblesConC.Contains(uno[0]) || uno[1..] != otro[1..]) return f.Texto;
        var palabras = f.Texto.Split(' ').ToList();
        if (palabras[0].Length == 1) palabras[0] = "C"; else { palabras[0] = palabras[0][1..]; palabras.Insert(0, "C"); }
        return string.Join(" ", palabras);
    }
}
