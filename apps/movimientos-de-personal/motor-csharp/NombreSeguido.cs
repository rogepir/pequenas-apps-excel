using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// L91: ¿el otro papel trae el nombre SEGUIDO? «ANA EJEMPLO MUESTRA» contiene ANA y MUESTRA en orden, pero con una palabra en medio: no es el nombre «MUESTRA ANA»,
/// es otro nombre. Y «EJEMPLO» seguido de un «MUESTRA» pegado detrás tampoco es el apellido entero. Entre una pieza y la siguiente solo se admiten rótulos y
/// partículas («Apellidos:», «DE LA»); pegada delante o detrás no puede haber otra palabra con pinta de apellido.
/// </summary>
static class NombreSeguido
{
    /// <summary>Lo que puede ir entre dos piezas del nombre sin ser parte de él: rótulos, tratamientos y partículas.</summary>
    static readonly HashSet<string> Relleno = new(Cotejo.Particulas)
    {
        "APELLIDOS", "APELLIDO", "NOMBRE", "NOMBRES", "PRIMER", "SEGUNDO", "TITULAR", "NAME", "SURNAME", "SURNAMES", "FIRST", "LAST", "Y", "E", "D", "DON", "DONA", "SR", "SRA",
    };

    /// <summary>
    /// Rótulos impresos de un documento de identidad: en el anverso el OCR los lee en medio del nombre («APELLIDOS DEMO PRUEBA NOMBRE NACIMIENTO ANA LUZ»), porque van
    /// en columnas. Son rótulos, no apellidos: no rompen el nombre. Con las cifras sueltas (fechas, números) y las letras solas (sexo) se tratan igual.
    /// </summary>
    static readonly HashSet<string> Rotulos = new()
    {
        "NACIMIENTO", "NACIONALIDAD", "SEXO", "EMISION", "VALIDEZ", "SOPORTE", "NUM", "NIE", "DNI", "NIF", "FECHA", "LUGAR", "DOMICILIO", "EQUIPO", "VALID", "BIRTH", "DATE",
        "NATIONALITY", "SEX", "ISSUE", "EXPIRY", "SIGNATURE", "FIRMA", "PERMISO", "RESIDENCIA", "DOCUMENTO", "NACIONAL", "IDENTIDAD", "TARJETA",
        "APELIDOS", "ABIZENAK", "IZENA", "NOME", "REINO", "ESPANA", "SPAIN", "KINGDOM", "NATIONAL", "IDENTITY", "CARD", "RESIDENCE", "PERMIT",   // DNI y TIE bilingües
        "COGNOM", "COGNOMS", "SEGON", "NOM", "DADES", "HABITANT", "IDENTITAT", "PASAPORTE", "PASSPORT", "DIRECCION", "TELEFONO", "NACIDO", "NACIDA", "EDAD", "PROFESION", "ESTADO", "CIVIL",
        "ESPANOLA", "ESPANOL", "SOLTERO", "SOLTERA", "CASADO", "CASADA", "PADRON", "PADRO", "MUNICIPAL", "ANTIGUEDAD", "CATEGORIA", "EMPRESA", "TRABAJADOR", "TRABAJADORA",
    };

    static bool EsRotuloOCifras(string palabra) => Relleno.Contains(palabra) || Rotulos.Contains(palabra) || palabra.Length == 1 || palabra.All(char.IsAsciiDigit);

    /// <summary>Palabras de una frase que rodea al nombre y no son un apellido («CON NIF», «TITULARIDAD DE»).</summary>
    static readonly HashSet<string> NoEsApellido = new()
    {
        "CON", "NIF", "NIE", "DNI", "NUM", "NUMERO", "EN", "QUE", "PARA", "POR", "ES", "SON", "ESTA", "COMO", "TITULARIDAD", "TITULARES", "CUENTA", "CUENTAS", "BANCO", "CERTIFICA", "CERTIFICADO",
        "DOMICILIO", "FECHA", "ANTE", "SOLICITUD", "MAYOR", "EDAD", "VIGENTE", "ACTIVA", "ABIERTA", "IBAN", "SWIFT", "BIC", "ENTIDAD", "OFICINA", "SUCURSAL", "FIRMA", "SELLO", "FDO",
        "FIRMADO", "ATENTAMENTE", "ESPANA", "SEGUN", "LOS", "DATOS", "SEXO", "NACIDO", "NACIDA", "HIJO", "HIJA", "VECINO", "VECINA", "RESIDENTE", "PASAPORTE", "PROVISTO", "PROVISTA", "TITULAR",
    };

    /// <summary>Solo para el taller: cuenta por qué se rechazó un papel (sin ningún texto leído). En producción es null.</summary>
    internal static Action<string>? Diagnostico;

    static bool PareceApellido(string palabra) => palabra.Length >= 3 && palabra.All(char.IsAsciiLetter) && !Relleno.Contains(palabra) && !Rotulos.Contains(palabra) && !NoEsApellido.Contains(palabra);

    /// <summary>Alguna de las formas de ordenar las piezas aparece seguida, sin palabras de por medio ni un apellido de más delante o detrás.</summary>
    public static bool Esta(Cotejo.Papel papel, List<List<string>> ordenes)
    {
        foreach (var piezas in ordenes.Where(o => o.Count > 0).Select(o => o).Distinct(new ListaIgual()))
            if (Busca(papel, piezas, 0, 0, new List<(int ini, int fin)>())) return true;
        return false;
    }

    sealed class ListaIgual : IEqualityComparer<List<string>>
    {
        public bool Equals(List<string>? a, List<string>? b) => a != null && b != null && a.SequenceEqual(b);
        public int GetHashCode(List<string> l) => string.Join("|", l).GetHashCode();
    }

    static bool Busca(Cotejo.Papel papel, List<string> piezas, int k, int desde, List<(int ini, int fin)> puestos)
    {
        if (k == piezas.Count) return SinExtras(papel, puestos[0].ini, puestos[^1].fin);
        foreach (var (ini, fin) in Apariciones(papel, piezas[k], desde))
        {
            if (k > 0 && !SoloRelleno(papel, puestos[^1].fin, ini)) continue;
            puestos.Add((ini, fin));
            bool bien = Busca(papel, piezas, k + 1, fin, puestos);
            puestos.RemoveAt(puestos.Count - 1);
            if (bien) return true;
        }
        return false;
    }

    static IEnumerable<(int ini, int fin)> Apariciones(Cotejo.Papel papel, string pieza, int desde)
    {
        if (pieza.Length >= Cotejo.TokenMin)
        {
            for (int i = papel.Plano.IndexOf(pieza, desde, StringComparison.Ordinal); i >= 0; i = papel.Plano.IndexOf(pieza, i + 1, StringComparison.Ordinal))
                yield return (i, i + pieza.Length);
            yield break;
        }
        foreach (var w in papel.Lineas)
            if (w.Desde >= desde && w.Texto == pieza) yield return (w.Desde, w.Desde + pieza.Length);
    }

    /// <summary>
    /// Entre el final de una pieza y el principio de la siguiente solo hay rótulos, partículas, cifras o letras sueltas, enteros. Solo cuentan las palabras de las líneas
    /// donde están las propias piezas: en una columna de formulario («Nom / PABLO / Segon cognom / MUESTRA») lo de en medio son rótulos y ruido del OCR, no apellidos;
    /// en una frase («Titular: ANA EJEMPLO MUESTRA») una palabra entre dos piezas sí es otro apellido.
    /// </summary>
    static bool SoloRelleno(Cotejo.Papel papel, int desde, int hasta)
    {
        if (hasta <= desde) return hasta == desde;
        int lineaAnterior = LineaEn(papel, desde - 1), lineaSiguiente = LineaEn(papel, hasta);
        foreach (var w in papel.Lineas)
        {
            int fin = w.Desde + w.Texto.Length;
            if (fin <= desde || w.Desde >= hasta) continue;
            if (w.Desde < desde || fin > hasta) return false;
            if (w.Linea != lineaAnterior && w.Linea != lineaSiguiente)
            {
                if (EsRenglonDeUnApellido(papel, w, lineaAnterior, lineaSiguiente)) { Diagnostico?.Invoke("entre:renglon_entero"); return false; }
                continue;
            }
            if (!EsRotuloOCifras(w.Texto)) { Diagnostico?.Invoke($"entre:largo={w.Texto.Length}:misma_linea_que={(w.Linea == lineaAnterior ? "anterior" : "siguiente")}"); return false; }
        }
        return true;
    }

    /// <summary>
    /// «ANA / EJEMPLO / MUESTRA», cada palabra en su casilla del padrón: EJEMPLO está sola en el renglón que separa a las otras dos. Solo si los tres renglones son
    /// seguidos y de una palabra o pieza: en un formulario con más cosas en medio, lo que hay entre dos piezas es ruido.
    /// </summary>
    static bool EsRenglonDeUnApellido(Cotejo.Papel papel, Cotejo.Palabra w, int lineaAnterior, int lineaSiguiente) =>
        w.Linea == lineaAnterior + 1 && w.Linea == lineaSiguiente - 1 && PareceApellido(w.Texto) && papel.Lineas.Where(x => x.Linea == w.Linea).All(x => PareceApellido(x.Texto) || Relleno.Contains(x.Texto));

    /// <summary>Línea de la palabra que cubre esa posición del texto plano; -1 si ninguna.</summary>
    static int LineaEn(Cotejo.Papel papel, int posicion)
    {
        foreach (var w in papel.Lineas)
            if (posicion >= w.Desde && posicion < w.Desde + w.Texto.Length) return w.Linea;
        return -1;
    }

    static bool SinExtras(Cotejo.Papel papel, int ini, int fin)
    {
        var l = papel.Lineas;
        int primera = l.FindIndex(w => w.Desde + w.Texto.Length > ini), ultima = l.FindLastIndex(w => w.Desde < fin);
        if (primera < 0 || ultima < 0) return true;
        // delante: la palabra anterior, saltando partículas y rótulos pegados, no puede parecer un apellido
        if (l[primera].Desde == ini)
            for (int i = primera - 1; i >= 0 && l[i].PegadaALaSiguiente && l[i].Linea == l[primera].Linea; i--)
            {
                if (Relleno.Contains(l[i].Texto)) continue;
                if (PareceApellido(l[i].Texto)) { Diagnostico?.Invoke($"delante:largo={l[i].Texto.Length}"); return false; }
                break;
            }
        // detrás, igual
        if (l[ultima].Desde + l[ultima].Texto.Length == fin)
            for (int i = ultima + 1; i < l.Count && l[i - 1].PegadaALaSiguiente && l[i].Linea == l[ultima].Linea; i++)
            {
                if (Relleno.Contains(l[i].Texto)) continue;
                if (PareceApellido(l[i].Texto)) { Diagnostico?.Invoke($"detras:largo={l[i].Texto.Length}"); return false; }
                break;
            }
        return !ApellidoTrasElRotulo(l, primera);
    }

    /// <summary>En un documento de identidad: entre el rótulo «APELLIDOS» y el apellido que se leyó (todas las veces que sale) hay otro.</summary>
    public static bool FaltaElPrimerApellido(Cotejo.Papel papel, IReadOnlyList<string> primerApellido)
    {
        if (primerApellido.Count == 0) return false;
        var veces = Enumerable.Range(0, papel.Lineas.Count).Where(i => papel.Lineas[i].Texto == primerApellido[0]).ToList();
        return veces.Count > 0 && veces.All(i => ApellidoTrasElRotulo(papel.Lineas, i));
    }

    /// <summary>Renglones entre el rótulo «APELLIDOS» y la primera pieza: el anverso lleva un apellido en cada uno.</summary>
    const int RenglonesTrasElRotulo = 2;

    /// <summary>
    /// «APELLIDOS / EJEMPLO / MUESTRA / NOMBRE / ANA»: si lo leído es «MUESTRA, ANA», en el renglón entre el rótulo y MUESTRA hay otro apellido. El papel no confirma
    /// el nombre: dice que falta uno.
    /// </summary>
    static bool ApellidoTrasElRotulo(List<Cotejo.Palabra> l, int primera)
    {
        bool hayOtro = false;
        for (int i = primera - 1; i >= 0 && l[primera].Linea - l[i].Linea <= RenglonesTrasElRotulo; i--)
        {
            if (l[i].Texto is "APELLIDOS" or "SURNAMES" or "COGNOMS") return hayOtro && l[i].Linea != l[primera].Linea;
            if (l[i].Linea == l[primera].Linea) continue;
            if (PareceApellido(l[i].Texto)) hayOtro = true;
        }
        return false;
    }
}
