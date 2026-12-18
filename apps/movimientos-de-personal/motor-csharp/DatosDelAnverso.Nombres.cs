namespace Lector.Core;

// ---------------------------------------------------------------- L64: nombre y apellidos
public static partial class DatosDelAnverso
{
    const double ParecidoNombres = 0.8;
    const int LetrasBandaLlena = 26;      // con estas letras la línea de nombres de la MRZ (30) va llena y puede estar cortada
    static int RellenoMinimo => Mejoras.L64b_NombresEstricto ? 2 : 1;   // un solo carácter de más al final puede ser la última letra del nombre: hace falta una ristra
    const int DiferenciaMaxima = 4;       // letras de más de la banda con las que un anverso que no coincide aún se toma por el mismo nombre (los «<» leídos como letras); más es que al anverso le falta un campo. Si es el anverso el más largo, la banda va cortada y no hay límite
    static readonly string[] CamposNombre = { "primer_apellido", "segundo_apellido", "nombre" };

    /// <summary>
    /// La banda MRZ lleva todas las letras del nombre, pero el OCR se come a menudo los «&lt;» que separan apellidos y nombre. El anverso los da
    /// separados. Si las letras de los dos coinciden, el reparto bueno es el del anverso: en verde lo que la banda confirma letra a letra,
    /// a revisar el resto. Un anverso solo parecido se toma también, a revisar, y su página se suma a <paramref name="origenesIdentidad"/>: si no,
    /// el cotejo la contaría como «otro papel» y el anverso se confirmaría a sí mismo (solo lo puede confirmar un papel de verdad distinto).
    /// </summary>
    public static void RepartoDeNombres(List<Pagina> paginas, MrzResult mrz, Dictionary<string, string> datos, List<string> dudosos, List<string> notas,
        Action<string, Pagina?, string> origen, List<string> origenesIdentidad)
    {
        bool hayDuda = string.IsNullOrEmpty(mrz.Nombre) || CamposNombre.Any(dudosos.Contains);
        var banda = Texto.Plano(mrz.PrimerApellido) + Texto.Plano(mrz.SegundoApellido) + Texto.Plano(mrz.Nombre);
        if (!hayDuda || banda.Length < 6) return;

        (Dictionary<string, string> datos, Pagina pag, double parecido)? mejor = null;
        foreach (var pag in AnversosDeEstaPersona(paginas, datos, Mejoras.L64b_NombresEstricto))
            foreach (var lectura in new[] { pag, pag.Alternativa() })
            {
                var d = Fusion.LeeAnverso(lectura.Lineas);
                if (!d.ContainsKey("primer_apellido") || !d.ContainsKey("nombre")) continue;
                double r = Difflib.Ratio(Letras(d), SinRelleno(banda, Letras(d)));
                if (mejor == null || r > mejor.Value.parecido) mejor = (d, pag, r);
            }
        if (mejor == null || mejor.Value.parecido < ParecidoNombres) return;

        var (anverso, pagina, _) = mejor.Value; var letras = Letras(anverso);
        int confirmadas = LetrasConfirmadas(banda, letras);
        if (!Mejoras.L64b_NombresEstricto && confirmadas > 0) confirmadas = letras.Length;   // antes: todo o nada
        if (Mejoras.L64b_NombresEstricto && confirmadas == 0 && SinRelleno(banda, letras).Length - letras.Length > DiferenciaMaxima) return;
        // dos apellidos en una sola línea: el corte lo pone la app, no el documento
        bool corteDudoso = !anverso.ContainsKey("segundo_apellido") && anverso["primer_apellido"].Contains(' ');
        if (corteDudoso) { var p = anverso["primer_apellido"].Split(' ', 2); anverso["primer_apellido"] = p[0]; anverso["segundo_apellido"] = p[1]; }
        int hasta = 0;   // letras del anverso hasta el final de este campo: las que pasan de las confirmadas no las ha visto la banda
        foreach (var campo in CamposNombre)
        {
            if (anverso.TryGetValue(campo, out var v)) datos[campo] = v; else datos.Remove(campo);
            dudosos.RemoveAll(x => x == campo);
            hasta += Texto.Plano(anverso.GetValueOrDefault(campo)).Length;
            if (!datos.ContainsKey(campo)) continue;
            bool verde = confirmadas > 0 && hasta <= confirmadas && !(corteDudoso && campo != "nombre");
            if (!verde) { dudosos.Add(campo); if (Mejoras.L64b_NombresEstricto) origenesIdentidad.Add(pagina.Origen ?? ""); }
            origen(campo, pagina, verde ? "anverso, con las mismas letras que la banda MRZ" : "anverso, parecido a la banda MRZ: revisar");
        }
        notas.Add(confirmadas > 0 ? "Nombre y apellidos tomados del anverso: las letras coinciden con las de la banda MRZ." : "Nombre y apellidos tomados del anverso; la banda MRZ se leyó con algún fallo: compruébalos.");
    }

    /// <summary>Cuántas letras del anverso (desde el principio) confirma la banda: todas si son las mismas, las de la banda si va llena y el anverso sigue más allá, ninguna si no.</summary>
    static int LetrasConfirmadas(string banda, string letras)
    {
        if (letras == SinRelleno(banda, letras)) return letras.Length;
        return banda.Length >= LetrasBandaLlena && letras.StartsWith(banda, StringComparison.Ordinal) ? banda.Length : 0;
    }

    /// <summary>El relleno «&lt;&lt;&lt;» del final de la línea sale a veces como una ristra de letras (K, C, S…): se quita si es toda la misma familia.</summary>
    static string SinRelleno(string banda, string letras) =>
        banda.Length - letras.Length >= RellenoMinimo && banda[letras.Length..].All(c => "KCSEXL".Contains(c)) ? banda[..letras.Length] : banda;

    static string Letras(Dictionary<string, string> d) => string.Concat(CamposNombre.Select(c => Texto.Plano(d.GetValueOrDefault(c))));
}
