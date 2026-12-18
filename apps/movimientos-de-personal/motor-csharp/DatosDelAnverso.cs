using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>
/// Lo que el anverso del DNI o la TIE lleva impreso y la banda MRZ no ha dado bien. Los rótulos se emparejan con su valor POR POSICIÓN
/// (el valor está justo debajo), porque por orden de líneas se pierden: una fecha pegada al número de soporte o dos rótulos en la misma caja.
/// Nada de aquí lleva dígito de control: solo queda en verde lo que dice lo mismo que la banda MRZ, que es una lectura independiente.
/// Y solo se mira el anverso de la misma persona: con otro DNI impreso (un familiar en el expediente) no se toma nada.
/// </summary>
public static partial class DatosDelAnverso
{
    // el sexo va justo antes de la fecha de validez: en la línea 2 de un DNI/TIE (posición 7) o de un pasaporte (posición 20), con un margen de uno
    static readonly (int desde, int hasta)[] PuestosDelSexo = { (6, 8), (19, 21) };


    /// <summary>Anversos del expediente que no llevan impreso el DNI/NIE de otra persona (si el de esta persona es de fiar).</summary>
    static List<Pagina> AnversosDeEstaPersona(List<Pagina> paginas, Dictionary<string, string> datos, bool filtra)
    {
        var dni = datos.GetValueOrDefault("dni_nie");
        bool fiable = filtra && Mrz.ValidDniNie(dni);
        bool EsDeOtro(Pagina p) => fiable && Extractor.FindDniNieInText(p.Lineas) is { } visto && !string.Equals(visto, dni, StringComparison.OrdinalIgnoreCase);
        return paginas.Where(p => p.Tipo == Clasificador.DniAnverso && !EsDeOtro(p)).ToList();
    }

    // ---------------------------------------------------------------- L63: fechas, sexo y nacionalidad
    public static void CompletaPorPosicion(List<Pagina> paginas, MrzResult? mrz, Dictionary<string, string> datos, List<string> dudosos, List<string> notas, Action<string, Pagina?, string> origen)
    {
        foreach (var pag in AnversosDeEstaPersona(paginas, datos, Mejoras.L63b_AnversoEstricto))
        {
            Pon("validez_documento", Valor(pag, EsRotuloValidez, Fecha), pag);
            Pon("fecha_nacimiento", Valor(pag, EsRotuloNacimiento, Fecha), pag);
            Pon("sexo", Valor(pag, r => r.StartsWith("SEX"), t => Texto.Plano(t) is "M" or "F" ? Texto.Plano(t) : null), pag);
            Pon("nacionalidad", Valor(pag, r => r.Contains("NACIONALIDAD") || r.Contains("NACIONALITAT"), Pais), pag);
        }

        void Pon(string campo, string? valor, Pagina pag)
        {
            if (valor == null) return;
            bool habia = datos.TryGetValue(campo, out var antes) && antes.Length > 0;
            if (habia && !dudosos.Contains(campo)) return;                       // lo que ya es seguro no se toca
            if (habia && campo is not ("nacionalidad" or "validez_documento")) return;
            // solo confirma la banda MRZ: lo que ya hubiera puede venir de este mismo anverso, y un papel no se confirma a sí mismo
            bool confirmado = campo == "nacionalidad" ? mrz?.Nacionalidad == valor : campo == "validez_documento" && LaBandaDiceLoMismo(paginas, mrz, valor);
            datos[campo] = valor;
            if (confirmado) dudosos.RemoveAll(d => d == campo); else if (!dudosos.Contains(campo)) dudosos.Add(campo);
            origen(campo, pag, confirmado ? "leído igual en el anverso y en la banda MRZ" : "texto del anverso, sin dígito de control: revisar");
            notas.Add($"{campo.Replace('_', ' ')}: tomado del anverso del documento{(confirmado ? " y confirmado con la banda MRZ" : "; compruébalo")}.");
        }
    }

    static bool EsRotuloNacimiento(string r) => r.Contains("NACIMIENTO") || r.EndsWith("NAC") || r.Contains("NACNAIX");

    /// <summary>La fecha que el anverso lleva impresa bajo su rótulo de nacimiento (por posición), o null. Sin dígito de control: solo sirve para contrastar, nunca para dar verde.</summary>
    internal static string? NacimientoImpreso(Pagina anverso) => Valor(anverso, EsRotuloNacimiento, Fecha);

    /// <summary>
    /// «VALIDEZ» en el DNI y la TIE. L76c: la tarjeta de identidad de la UE lo dice en inglés («DATE OF EXPIRY»), y hay quien lo pone como «CADUCIDAD»;
    /// se reconoce con el mismo reconocedor de rótulos del pasaporte, que no confunde la fecha de vencimiento con la de expedición.
    /// </summary>
    static bool EsRotuloValidez(string r) => r.Contains("VALIDEZ") || r.Contains("VALIDESA")
        || Mejoras.L76c_ValidezEnIngles && DatosDelPasaporte.Rotulo(r) is (DatosDelPasaporte.K.Vencimiento, >= ParecidoValidezMinimo);

    const double ParecidoValidezMinimo = 0.88;   // «NACIMIENTO» se parece a «VENCIMIENTO»; un rótulo de validez tiene que ser casi exacto

    static string? Pais(string t)
    {
        var p = Texto.Plano(t);
        if (p.Length != 3) return null;
        var (codigo, reparado, conocido) = Paises.Repara(p);
        return conocido && !reparado ? codigo : null;
    }

    static string? Fecha(string t) => RotuloYValor.Fecha(t);

    static string? Valor(Pagina pag, Func<string, bool> esRotulo, Func<string, string?> lee) => RotuloYValor.Valor(pag, esRotulo, lee);

    /// <summary>
    /// La banda MRZ da esa misma validez: la que ya se había leído de ella (con el dígito de control mal) o, si no se leyó, una fecha de
    /// su sitio en alguna banda del expediente: justo detrás del sexo. Con el siglo que le toca a una validez («30» es 2030, no 1930).
    /// Una fecha igual en otro punto de la banda (el nacimiento, el número de soporte, el DNI) no cuenta.
    /// </summary>
    static bool LaBandaDiceLoMismo(List<Pagina> paginas, MrzResult? mrz, string fecha)
    {
        var aammdd = fecha[8..10] + fecha[3..5] + fecha[..2];
        if (!Mejoras.L63b_AnversoEstricto) return paginas.SelectMany(p => p.Lineas).Any(l => Mrz.ParecidaAMrz(l) && l.Replace(" ", "").Contains(aammdd, StringComparison.Ordinal));   // antes: en cualquier sitio
        if (mrz?.ValidezDocumento == fecha) return true;
        if (Mrz.AAMMDDaFecha(aammdd, true) != fecha) return false;
        var tras = new Regex($"[MF<]{aammdd}\\d", RegexOptions.CultureInvariant);
        return paginas.SelectMany(p => p.Lineas).Where(Mrz.ParecidaAMrz).Select(l => l.Replace(" ", ""))
            .Any(l => tras.Matches(l).Any(m => PuestosDelSexo.Any(p => m.Index >= p.desde && m.Index <= p.hasta)));
    }
}
