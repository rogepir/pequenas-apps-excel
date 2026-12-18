using System.Text.RegularExpressions;

namespace Lector.Core;

// ---------------------------------------------------------------- L74: qué se toma del pasaporte y cuándo queda en verde
public static partial class DatosDelPasaporte
{
    /// <summary>
    /// Completa la identidad con lo que el pasaporte lleva impreso. Solo rellena lo que falta (nunca pisa un dato seguro) y todo va a revisar,
    /// salvo lo que confirma un trozo fiable de la banda MRZ de esa misma página (L74b). Reglas de cautela:
    ///   · el pasaporte de otra persona (otra fecha de nacimiento, otros apellidos que los ya leídos) no aporta nada;
    ///   · con dos pasaportes de personas distintas y nada que diga cuál es el del candidato, ninguno;
    ///   · si la identidad del expediente es una TIE o un DNI (banda TD1), la validez y el número de soporte son de ESE documento: no se toman del pasaporte;
    ///   · nunca da DNI/NIE ni domicilio.
    /// </summary>
    public static void Completa(List<Pagina> paginas, MrzResult? mrz, Dictionary<string, string> datos, List<string> dudosos, List<string> notas,
        Action<string, Pagina?, string> origen, List<string> origenesIdentidad)
    {
        var candidatas = paginas.Select(p => (pag: p, lec: Lee(p))).Where(t => t.lec != null).Select(t => (t.pag, lec: t.lec!)).ToList();
        candidatas = candidatas.Where(t => !DeOtraPersona(t.lec, datos, dudosos)).ToList();
        if (candidatas.Count == 0) return;
        if (candidatas.Skip(1).Any(t => !MismaPersona(candidatas[0].lec, t.lec))) return;   // dos personas y nada que diga cuál es el candidato
        var (pag, lec) = candidatas.OrderByDescending(t => Cuenta(t.lec)).First();

        bool esLaIdentidad = mrz == null || mrz.EsTd3;
        bool conBanda = Mejoras.L74b_PasaporteConfirmadoPorBanda;
        var banda = LineasDeLaBanda(pag);
        var puestos = new List<string>();

        bool Falta(string k) => !datos.TryGetValue(k, out var v) || v.Length == 0;
        void Pon(string campo, string valor, bool verde, string quien)
        {
            datos[campo] = valor;
            if (verde && conBanda) dudosos.RemoveAll(d => d == campo); else if (!dudosos.Contains(campo)) dudosos.Add(campo);
            origen(campo, pag, verde && conBanda ? $"{quien}; la banda MRZ dice lo mismo" : $"{quien}, sin dígito de control: revisar");
            puestos.Add(campo.Replace('_', ' '));
        }
        const string Impreso = "pasaporte, leído por su rótulo";

        if (Falta("fecha_nacimiento") && lec.Nacimiento != null) Pon("fecha_nacimiento", lec.Nacimiento, Banda.FechaEn(banda, lec.Nacimiento, false) != null, Impreso);
        if (Falta("sexo") && lec.Sexo != null) Pon("sexo", lec.Sexo, Banda.SexoEn(banda, lec) == lec.Sexo, Impreso);
        if (Falta("nacionalidad") && lec.Nacionalidad != null) Pon("nacionalidad", lec.Nacionalidad, Banda.PaisEn(banda, lec) == lec.Nacionalidad, Impreso);
        // La banda y el rótulo son dos textos distintos del mismo pasaporte: si dicen el mismo país, la letra reparada queda comprobada.
        else if (Mejoras.L78_NacionalidadImpresa && dudosos.Contains("nacionalidad")
                 && lec.Nacionalidad != null && lec.Nacionalidad == datos.GetValueOrDefault("nacionalidad")
                 && mrz is { EsTd3: true } && pag.Cajas.Any(x => Es(x, K.Nacionalidad)))
        {
            dudosos.RemoveAll(d => d == "nacionalidad");
            origen("nacionalidad", pag, "banda MRZ del pasaporte; lo impreso dice lo mismo");
        }
        if (esLaIdentidad)
        {
            if (Falta("validez_documento") && lec.Vencimiento != null) Pon("validez_documento", lec.Vencimiento, Banda.FechaEn(banda, lec.Vencimiento, true) != null, Impreso);
            if (Falta("numero_soporte") && lec.Numero != null) Pon("numero_soporte", lec.Numero, Banda.NumeroEn(banda, lec.Numero), Impreso);
        }
        PonNombres(lec, banda, datos, dudosos, Pon);

        if (puestos.Count == 0) return;
        origenesIdentidad.Add(pag.Origen ?? "");
        notas.Add($"Pasaporte leído por sus rótulos ({string.Join(", ", puestos)}): lo que la banda MRZ no confirma está a revisar.");
    }

    static int Cuenta(Lectura l) => new[] { l.Apellidos, l.Nombres, l.Nacimiento, l.Sexo, l.Nacionalidad, l.Vencimiento, l.Numero }.Count(x => x != null);

    // ---------------------------------------------------------------- nombre y apellidos
    /// <summary>Apellidos impresos en una sola línea: «unico» si es un solo apellido (una palabra, o una partícula con la palabra de después: «EL MODELO», «DE LA CRUZ»).</summary>
    internal static (string primero, string? segundo, bool unico) Reparte(string apellidos)
    {
        var p = apellidos.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (p.Length <= 1) return (apellidos, null, true);
        // sin partícula, dos apellidos en una línea: el corte lo pone la app, no el documento
        var (primero, segundo) = MrzTd3.CortaApellidos(p, conParticulas: true);
        return (primero, segundo, segundo == null);
    }

    static void PonNombres(Lectura lec, List<string> banda, Dictionary<string, string> datos, List<string> dudosos,
        Action<string, string, bool, string> pon)
    {
        string Letras(string k) => Texto.Plano(datos.GetValueOrDefault(k));
        bool EsAmbar(string k) => dudosos.Contains(k);
        var linea1 = Mejoras.L74b_PasaporteConfirmadoPorBanda ? MrzTd3.Nombres(banda) : null;   // lo que dice la banda: otra lectura, independiente, de las mismas letras
        const string Impreso = "pasaporte, leído por su rótulo";

        if (lec.Apellidos is { } ap)
        {
            string lp = Texto.Plano(ap), antes = Letras("primer_apellido") + Letras("segundo_apellido");
            var (primero, segundo, unico) = Reparte(ap);
            bool igual = lp == antes, parecido = !igual && antes.Length > 0 && Difflib.Ratio(lp, antes) >= ParecidoNombres;
            bool verde = unico && linea1 is { } l1 && Texto.Plano(l1.primer + l1.segundo) == lp;
            if (antes.Length == 0 || parecido && EsAmbar("primer_apellido") || igual && verde && EsAmbar("primer_apellido"))
            {
                pon("primer_apellido", primero, verde, Impreso);
                if (segundo != null) pon("segundo_apellido", segundo, false, Impreso);
                else if (datos.Remove("segundo_apellido")) dudosos.RemoveAll(d => d == "segundo_apellido");
            }
        }
        if (lec.Nombres is { } no)
        {
            string ln = Texto.Plano(no), antes = Letras("nombre");
            bool igual = ln == antes, parecido = !igual && antes.Length > 0 && Difflib.Ratio(ln, antes) >= ParecidoNombres;
            bool verde = linea1 is { } l1 && Texto.Plano(l1.nombre) == ln;
            if (antes.Length == 0 || parecido && EsAmbar("nombre") || igual && verde && EsAmbar("nombre")) pon("nombre", no, verde, Impreso);
        }
    }

    const double ParecidoNombres = 0.8;

    // ---------------------------------------------------------------- otra persona
    /// <summary>
    /// El pasaporte no es de la persona que ya se ha leído: otra fecha de nacimiento, u otros apellidos o nombre. Pesa más lo seguro que lo que ya iba a revisar:
    /// un desacuerdo con un dato en verde basta; con datos a revisar hacen falta dos (un apellido mal leído no descarta un pasaporte bueno).
    /// </summary>
    static bool DeOtraPersona(Lectura lec, Dictionary<string, string> datos, List<string> dudosos)
    {
        int seguros = 0, aRevisar = 0;
        void Difiere(string campo, bool difiere) { if (difiere) { if (dudosos.Contains(campo)) aRevisar++; else seguros++; } }
        if (lec.Nacimiento != null && datos.TryGetValue("fecha_nacimiento", out var nac) && nac.Length > 0) Difiere("fecha_nacimiento", nac != lec.Nacimiento);
        if (lec.Apellidos != null)
        {
            var ya = Palabras(datos.GetValueOrDefault("primer_apellido") + " " + datos.GetValueOrDefault("segundo_apellido"));
            if (ya.Count > 0) Difiere("primer_apellido", !ComparteAlguna(ya, Palabras(lec.Apellidos)));
        }
        if (lec.Nombres != null)
        {
            var ya = Palabras(datos.GetValueOrDefault("nombre"));
            if (ya.Count > 0) Difiere("nombre", !ComparteAlguna(ya, Palabras(lec.Nombres)));
        }
        return seguros > 0 || aRevisar >= 2;
    }

    // ---------------------------------------------------------------- L77a: ¿la banda del pasaporte es de quien trae el anverso del DNI/TIE?
    /// <summary>Lo que dice el anverso del DNI/TIE del mismo expediente sobre el pasaporte cuya banda va a dar la identidad.</summary>
    internal enum ConElAnverso { Sin, Igual, Dudoso, OtraPersona }

    /// <summary>
    /// Con el anverso de un DNI/TIE en el expediente, la banda de un pasaporte solo es de la misma persona si su nacimiento no contradice el impreso
    /// en el anverso. Si difiere Y los apellidos tampoco se parecen, son dos personas (el pasaporte de un familiar): no se toma. Si difiere y no hay con qué
    /// comparar los apellidos, no se sabe: se toma, a revisar. Un apellido común con otro nacimiento es una fecha mal leída en el anverso: no se toca nada.
    /// Sin esto, el sexo, el nacimiento, la nacionalidad y la validez del familiar salían en verde junto al DNI del trabajador.
    /// </summary>
    internal static ConElAnverso ComparaConElAnverso(MrzResult td3, List<Pagina> paginas)
    {
        if (!Mejoras.L77a_PasaporteDeOtraPersona || td3.FechaNacimiento == null) return ConElAnverso.Sin;
        var apellidosBanda = Palabras(td3.PrimerApellido + " " + td3.SegundoApellido);
        var veredictos = new List<ConElAnverso>();
        foreach (var anverso in paginas.Where(p => p.Tipo == Clasificador.DniAnverso))
        {
            var nacimiento = DatosDelAnverso.NacimientoImpreso(anverso);
            if (nacimiento == null) continue;   // este anverso no dice nada
            var impreso = Fusion.LeeAnverso(anverso.Lineas);
            var apellidosAnverso = Palabras(impreso.GetValueOrDefault("primer_apellido") + " " + impreso.GetValueOrDefault("segundo_apellido"));
            bool comparables = apellidosBanda.Count > 0 && apellidosAnverso.Count > 0;
            if (nacimiento == td3.FechaNacimiento || comparables && ComparteAlguna(apellidosBanda, apellidosAnverso)) veredictos.Add(ConElAnverso.Igual);
            else veredictos.Add(comparables ? ConElAnverso.OtraPersona : ConElAnverso.Dudoso);
        }
        if (veredictos.Count == 0) return ConElAnverso.Sin;
        return veredictos.Contains(ConElAnverso.Igual) ? ConElAnverso.Igual : veredictos.Max();   // un anverso que sí coincide: es el del pasaporte
    }

    static bool MismaPersona(Lectura a, Lectura b) =>
        (a.Nacimiento == null || b.Nacimiento == null || a.Nacimiento == b.Nacimiento)
        && (a.Apellidos == null || b.Apellidos == null || ComparteAlguna(Palabras(a.Apellidos), Palabras(b.Apellidos)));

    static List<string> Palabras(string? s) =>
        Regex.Split(Texto.Mayus(Texto.SinAcentos(s ?? "")), "[^A-Z]+").Where(w => w.Length >= 3).ToList();

    static bool ComparteAlguna(List<string> a, List<string> b) => a.Any(x => b.Any(y => x == y || Math.Min(x.Length, y.Length) >= 5 && Difflib.Ratio(x, y) >= 0.85));

    // ---------------------------------------------------------------- lo que dice la banda
    static List<string> LineasDeLaBanda(Pagina pag) =>
        pag.Lineas.Concat(pag.Alternativa().Lineas).Where(Mrz.ParecidaAMrz).Select(MrzTd3.Limpia).Distinct().ToList();

    /// <summary>Trozos de la línea 2 de la banda del pasaporte (TD3) que, por su dígito de control, se pueden dar por bien leídos aunque el resto de la línea no.</summary>
    static class Banda
    {
        const int PuestoNacimiento = 13, PuestoValidez = 21, Margen = 2;   // dónde empiezan en la línea 2: tras número (9), control (1), país (3) y tras el sexo

        static string ACifras(string l) => new(l.Select(c => MrzTd3.ADigito.GetValueOrDefault(c, c)).ToArray());

        /// <summary>Dónde aparece «AAMMDD» seguido de su dígito de control, cerca de su sitio; (línea, posición) o null.</summary>
        public static (string linea, int pos)? FechaEn(List<string> banda, string fecha, bool validez)
        {
            var aammdd = fecha[8..10] + fecha[3..5] + fecha[..2];
            if (Mrz.AAMMDDaFecha(aammdd, validez) != fecha) return null;   // el siglo que toca
            var buscada = aammdd + Mrz.DigitoControl(aammdd);
            int centro = validez ? PuestoValidez : PuestoNacimiento;
            foreach (var linea in banda.Where(l => !l.StartsWith("P<")))
            {
                var cifras = ACifras(linea);
                for (int i = cifras.IndexOf(buscada, StringComparison.Ordinal); i >= 0; i = cifras.IndexOf(buscada, i + 1, StringComparison.Ordinal))
                    if (Math.Abs(i - centro) <= Margen) return (linea, i);
            }
            return null;
        }

        /// <summary>El sexo de la banda: la letra entre los dos controles, si las dos fechas están verificadas en la misma línea y pegadas.</summary>
        public static string? SexoEn(List<string> banda, Lectura lec)
        {
            if (lec.Nacimiento == null || lec.Vencimiento == null) return null;
            if (FechaEn(banda, lec.Nacimiento, false) is not { } n || FechaEn(banda, lec.Vencimiento, true) is not { } v || n.linea != v.linea || v.pos != n.pos + 8) return null;
            var sexo = n.linea[n.pos + 7];
            return sexo is 'M' or 'F' ? sexo.ToString() : null;
        }

        /// <summary>La nacionalidad de la banda: las tres letras justo antes del nacimiento verificado.</summary>
        public static string? PaisEn(List<string> banda, Lectura lec)
        {
            if (lec.Nacimiento == null || FechaEn(banda, lec.Nacimiento, false) is not { } n || n.pos < 3) return null;
            var pais = n.linea.Substring(n.pos - 3, 3);
            return Regex.IsMatch(pais, "^[A-Z]{3}$") ? pais : null;
        }

        /// <summary>El número de pasaporte: los nueve primeros caracteres de la línea 2 y su dígito de control.</summary>
        public static bool NumeroEn(List<string> banda, string numero)
        {
            var relleno = numero.PadRight(9, '<');
            if (relleno.Length != 9) return false;
            var cd = Mrz.DigitoControl(relleno).ToString();
            foreach (var linea in banda.Where(l => !l.StartsWith("P<")))
                for (int i = linea.IndexOf(relleno, StringComparison.Ordinal); i >= 0; i = linea.IndexOf(relleno, i + 1, StringComparison.Ordinal))
                    if (i <= Margen && i + 9 < linea.Length && linea.Substring(i + 9, 1) == cd) return true;
            return false;
        }
    }
}
