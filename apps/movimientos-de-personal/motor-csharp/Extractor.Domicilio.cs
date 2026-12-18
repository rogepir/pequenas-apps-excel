namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>Lo que se va sabiendo del domicilio mientras se lee: de qué página sale y qué se ha validado con los listados oficiales.</summary>
    sealed class EstadoDomicilio
    {
        public Dictionary<string, string> Direccion { get; set; } = new();
        public Pagina? Pagina { get; set; }
        public bool DeEmpadronamiento { get; set; }
        public string? Provincia { get; set; }
        public bool ProvOk { get; set; }
        public string? Poblacion { get; set; }
        public bool PobOk { get; set; }
        /// <summary>L40: la lectura del DNI, ya corregida con el callejero, para cotejarla después con otros papeles.</summary>
        public Correccion? CalleDni { get; set; }
        public List<string> CpsDom { get; set; } = new();
        /// <summary>L104: la dirección sale del orden de las líneas del reverso, sin el rótulo «DOMICILIO».</summary>
        public bool SinRotulo { get; set; }
    }

    static bool EsProvincia(string texto) => Geo.NormalizaProvincia(texto).validada;

    /// <summary>Cuántos de provincia, población y código postal de una dirección existen en los listados oficiales (0 a 3).</summary>
    static int CuantosValidan(Dictionary<string, string> d) =>
        (d.TryGetValue("provincia", out var provincia) && Geo.NormalizaProvincia(provincia).validada ? 1 : 0)
        + (d.TryGetValue("poblacion", out var poblacion) && Geo.NormalizaPoblacion(poblacion).validada ? 1 : 0)
        + (d.TryGetValue("codigo_postal", out var cp) && Geo.PorCp(cp).Count > 0 ? 1 : 0);

    /// <summary>Un papel «habla de domicilio» si lo dice o si es un volante de empadronamiento. Sin esto se cotejaba contra cualquier página.</summary>
    static bool HablaDeDomicilio(Pagina pag)
    {
        var plano = Texto.Mayus(string.Join(" ", pag.Lineas)).Replace(" ", "");
        return plano.Contains("DOMICILI") || plano.Contains("EMPADRON");
    }

    /// <summary>
    /// Domicilio: dirección del reverso del DNI/NIE (o de un volante), provincia, población y código postal validados con los listados
    /// oficiales, la calle con el callejero, y por último cotejo con los demás papeles del expediente.
    /// </summary>
    static void LeeDomicilio(Contexto c)
    {
        var dm = new EstadoDomicilio();
        BuscaLaDireccion(c, dm);
        RellenaProvinciaPoblacionYCp(c, dm);
        ValidaLaCalle(c, dm);
        DeduceElCpConLaCalle(c, dm);
        MarcaARevisarSiNoEsDelDni(c, dm);
        CotejaConOtrosDocumentos(c, dm);
        if (dm.SinRotulo) MarcaElDomicilioSinRotulo(c);
    }

    /// <summary>Qué página da la dirección: primero los reversos (L77b), si no una segunda pasada por franjas (L31/L4), si no el volante de empadronamiento (L35).</summary>
    static void BuscaLaDireccion(Contexto c, EstadoDomicilio dm)
    {
        // L77b: un papel de la empresa («domicilio social») no da el domicilio de la persona, y un reverso de verdad va antes que cualquier otra página que diga «domicilio».
        var paginasDeDomicilio = c.Para("domicilio");
        if (Mejoras.L77b_DomicilioDeLaPersona) paginasDeDomicilio = paginasDeDomicilio.Where(p => !Domicilio.EsDeEmpresa(p)).OrderByDescending(Domicilio.PareceReversoDeDni).ToList();   // OrderBy es estable
        foreach (var pag in paginasDeDomicilio)
        {
            if (Mejoras.L15_SinBasura && DatosDelPasaporte.EsPasaporteLeido(pag)) continue;   // L15: el pasaporte no lleva domicilio
            dm.Direccion = Domicilio.Extrae(pag, EsProvincia);
            if (Mejoras.L15_SinBasura) QuitaBasura(dm.Direccion);
            if (dm.Direccion.Count > 0) { dm.Pagina = pag; break; }
        }
        if (Mejoras.L104_DomicilioSinRotulo && dm.Direccion.Count == 0) TomaLaDireccionSinRotulo(c, dm, paginasDeDomicilio);
        if (Mejoras.L31_DomicilioFranjas && dm.Direccion.Count == 0 && c.ReleeBandas != null) ReleeLasPaginasDeDomicilio(c, dm, paginasDeDomicilio, c.ReleeBandas);
        if (Mejoras.L4_Franjas && dm.Pagina != null && c.ReleeBandas != null && dm.Pagina.Tipo is Clasificador.DniReverso or Clasificador.DniAnverso) MejoraLaDireccionPorFranjas(c, dm, c.ReleeBandas);
        if (Mejoras.L35_DomicilioEmpadronamiento && dm.Direccion.Count == 0) TomaElVolanteDeEmpadronamiento(c, dm);
    }

    /// <summary>Una página releída por franjas, con las cajas viejas fuera si L69 (las franjas son una lectura nueva, no un añadido).</summary>
    static Pagina ComoPaginaDeFranjas(Pagina pag, List<string> banda) =>
        new() { Origen = pag.Origen, Tipo = pag.Tipo, Cajas = Mejoras.L69_FranjasDeVerdad ? new() : pag.Cajas, Lineas = banda };

    /// <summary>
    /// L31 (5C): ninguna página dio domicilio (etiqueta no leída por foto oscura o pequeña) → releer cada reverso por franjas ampliadas.
    /// Solo se acepta si la lectura valida al menos 2 de provincia / población / código postal con los listados oficiales.
    /// </summary>
    static void ReleeLasPaginasDeDomicilio(Contexto c, EstadoDomicilio dm, List<Pagina> paginas, Func<Pagina, List<string>> releeBandas)
    {
        foreach (var pag in paginas)
        {
            if (pag.Tipo != Clasificador.DniReverso || DatosDelPasaporte.EsPasaporteLeido(pag)) continue;
            var banda = releeBandas(pag);
            if (banda.Count == 0) continue;
            var releida = Domicilio.Extrae(ComoPaginaDeFranjas(pag, banda), EsProvincia);
            if (Mejoras.L15_SinBasura) QuitaBasura(releida);
            if (releida.Count == 0 || CuantosValidan(releida) < 2) continue;
            dm.Direccion = releida; dm.Pagina = pag;
            c.Notas.Add("Domicilio leído en una segunda pasada por franjas ampliadas (la primera no encontró la dirección).");
            break;
        }
    }

    /// <summary>L4: si el domicilio no valida con los listados oficiales, se relee la página por franjas ampliadas y se queda la lectura que valide mejor.</summary>
    static void MejoraLaDireccionPorFranjas(Contexto c, EstadoDomicilio dm, Func<Pagina, List<string>> releeBandas)
    {
        if (CuantosValidan(dm.Direccion) >= 2) return;
        var banda = releeBandas(dm.Pagina!);
        if (banda.Count == 0) return;
        var releida = Domicilio.Extrae(ComoPaginaDeFranjas(dm.Pagina!, banda), EsProvincia);
        if (CuantosValidan(releida) <= CuantosValidan(dm.Direccion)) return;
        dm.Direccion = releida;
        c.Notas.Add("Domicilio releído por franjas ampliadas (la primera lectura no validaba con los listados oficiales).");
    }

    /// <summary>
    /// L35 (5C): el expediente no trae el reverso del documento de identidad, pero sí un volante de empadronamiento
    /// (con domicilio, población, provincia y a veces CP). Si NINGUNA página dio dirección, se lee la del volante.
    /// Nunca pisa un domicilio ya leído. Exige al menos 2 de provincia / población / CP validados con los listados oficiales.
    /// Todo lo que salga de aquí se marca a revisar más adelante (el empadronamiento no es un documento de identidad).
    /// </summary>
    static void TomaElVolanteDeEmpadronamiento(Contexto c, EstadoDomicilio dm)
    {
        foreach (var pag in c.Paginas)
        {
            if (pag.Tipo != Clasificador.Empadronamiento || DatosDelPasaporte.EsPasaporteLeido(pag)) continue;
            // El volante del Padró es una rejilla de etiqueta y valor, no el reverso de un DNI: las etiquetas que
            // busca ExtraeDeLineas no están y el OCR devuelve etiqueta y valor en líneas distintas. ExtraeEmpadronamiento
            // empareja por geometría. Si no reconoce la hoja, se prueba el lector normal.
            var volante = Domicilio.ExtraeEmpadronamiento(pag, EsProvincia);
            if (volante.Count == 0) volante = Domicilio.Extrae(pag, EsProvincia);
            if (Mejoras.L15_SinBasura) QuitaBasura(volante);
            if (volante.Count == 0 || CuantosValidan(volante) < 2) continue;
            dm.Direccion = volante; dm.Pagina = pag; dm.DeEmpadronamiento = true;
            c.Notas.Add("El domicilio sale del volante de empadronamiento porque el expediente no trae el reverso del documento de identidad: compruébalo, puede no estar actualizado.");
            break;
        }
    }

    /// <summary>Provincia, población y código postal: lo leído manda, salvo que el código postal (listado oficial) diga otra cosa; lo no validado va a revisar.</summary>
    static void RellenaProvinciaPoblacionYCp(Contexto c, EstadoDomicilio dm)
    {
        var direccion = dm.Direccion;
        direccion.TryGetValue("codigo_postal", out var cp);
        var geoCp = cp != null ? Geo.PorCp(cp) : new Dictionary<string, string>();

        string? provDni = null; bool provDniOk = false;
        if (direccion.TryGetValue("provincia", out var pv)) (provDni, provDniOk) = Geo.NormalizaProvincia(pv);
        geoCp.TryGetValue("provincia", out var provCp);
        string? provincia; bool provOk;
        if (!string.IsNullOrEmpty(provCp)) { provincia = provCp; provOk = true; } else { provincia = provDni; provOk = provDniOk; }

        bool pobPreviaOk = false;
        if (direccion.TryGetValue("poblacion", out var pb)) pobPreviaOk = Geo.NormalizaPoblacion(pb).validada;
        if (!string.IsNullOrEmpty(provincia) && provOk && !pobPreviaOk && geoCp.Count == 0) provOk = false;
        if (!string.IsNullOrEmpty(provincia))
        {
            c.Datos["provincia"] = provincia; if (!provOk) c.Dudosos.Add("provincia");
            c.Origen("provincia", dm.Pagina, provOk ? (!string.IsNullOrEmpty(provCp) ? "deducida del código postal (listado oficial)" : "casada con las provincias oficiales") : "sin validar con el listado oficial");
        }

        string? poblacion = null; bool pobOk = false;
        if (direccion.TryGetValue("poblacion", out var pb2)) (poblacion, pobOk) = Geo.NormalizaPoblacion(pb2);
        if (!pobOk && geoCp.TryGetValue("poblacion", out var pCp) && pCp.Length > 0) { poblacion = pCp; pobOk = true; }
        if (!string.IsNullOrEmpty(poblacion))
        {
            c.Datos["poblacion"] = poblacion; if (!pobOk) c.Dudosos.Add("poblacion");
            c.Origen("poblacion", dm.Pagina, pobOk ? "validada con el listado oficial de municipios" : "sin validar con el listado oficial");
        }
        dm.Provincia = provincia; dm.ProvOk = provOk; dm.Poblacion = poblacion; dm.PobOk = pobOk;

        if (cp != null && !c.Datos.ContainsKey("codigo_postal"))
        {
            c.Datos["codigo_postal"] = cp; c.Origen("codigo_postal", dm.Pagina, geoCp.Count > 0 ? "existe en el listado oficial" : "no está en el listado oficial");
            if (geoCp.Count == 0) c.Dudosos.Add("codigo_postal");
        }
        CompletaElCpSinLeerlo(c, dm);
    }

    /// <summary>Código postal que el DNI no imprime: primero escrito en otro papel (L65), si no el único del municipio (L34: a revisar).</summary>
    static void CompletaElCpSinLeerlo(Contexto c, EstadoDomicilio dm)
    {
        var poblacion = dm.Poblacion;
        // L65: antes de deducirlo, buscarlo escrito en otro papel del expediente.
        if (Mejoras.L65_CpDeOtroPapel && !c.Datos.ContainsKey("codigo_postal") && dm.PobOk && !string.IsNullOrEmpty(poblacion)
            && CodigoPostalLeido.Busca(c.Paginas, poblacion, dm.Provincia, dm.Direccion.GetValueOrDefault("domicilio")) is { } cpLeido)
        {
            c.Datos["codigo_postal"] = cpLeido.Cp;
            if (!cpLeido.MismaDireccion) c.Dudosos.Add("codigo_postal");
            c.Origen("codigo_postal", cpLeido.Pagina, cpLeido.MismaDireccion ? "leído en otro papel, con la misma calle que el DNI" : "leído en otro papel; es del mismo municipio: revisar");
            c.Notas.Add("Código postal tomado de otro papel del expediente: el DNI no lo imprime.");
        }
        if (!c.Datos.ContainsKey("codigo_postal") && dm.PobOk && !string.IsNullOrEmpty(poblacion))
        {
            var deducido = Geo.CpUnico(poblacion, dm.Provincia);
            // L34: el CP deducido del municipio no se ha leído en ningún documento del expediente → a revisar.
            if (deducido != null)
            {
                c.Datos["codigo_postal"] = deducido; if (Mejoras.L34_CpDeducidoARevisar) c.Dudosos.Add("codigo_postal");
                c.Origen("codigo_postal", null, $"deducido de {poblacion} (único del municipio){(Mejoras.L34_CpDeducidoARevisar ? ": revisar" : "")}");
                c.Notas.Add($"Código postal deducido de {poblacion} (único del municipio).");
            }
        }
        if (!c.Datos.ContainsKey("codigo_postal")) c.Notas.Add("Código postal: rellenar a mano.");
    }

    /// <summary>
    /// La calle, con el callejero oficial. L40: el callejero comprueba la CALLE, nunca el portal, el piso ni la puerta. Decir «validado con el
    /// callejero oficial del INE» a secas sellaba como cierto un número que no ha comprobado nadie, y de ahí
    /// salen los errores silenciosos de domicilio. Con una sola fuente no se marca en amarillo (sería amarillo
    /// en casi todos), pero el origen dice la verdad de qué se ha comprobado.
    /// </summary>
    static void ValidaLaCalle(Contexto c, EstadoDomicilio dm)
    {
        if (!(dm.Direccion.TryGetValue("domicilio", out var dom) && dom.Length > 0)) return;
        var pagina = dm.Pagina;
        List<string> cps = new();
        if (c.Datos.TryGetValue("codigo_postal", out var cpd)) cps.Add(cpd);
        else if (dm.PobOk && !string.IsNullOrEmpty(dm.Poblacion)) cps = Geo.CpsDePoblacion(dm.Poblacion, dm.Provincia);
        bool letrasTocadas = false;
        if (Mejoras.L66_RotuloDeLaTie) (dom, letrasTocadas) = LetrasDeLaCalle.Repara(dom, pagina == null ? null : Domicilio.Extrae(pagina.Alternativa(), EsProvincia).GetValueOrDefault("domicilio"));
        if (letrasTocadas) { c.Dudosos.Add("domicilio"); c.Notas.Add("Domicilio: una letra o una cifra se leyó mal y se ha corregido. Compruébalo."); }
        var calle = Callejero.Corregir(dom, cps);
        dm.CalleDni = calle; dm.CpsDom = cps;
        string origenCalle = calle.Validada
            ? (calle.Cambiada ? "corregido con el callejero oficial del INE" : "validado con el callejero oficial del INE")
              + (calle.RestoSinContrastar ? " (la calle; el número y el piso no los comprueba el callejero)" : "")
            : "texto libre, sin contrastar";
        c.Datos["domicilio"] = calle.Texto; c.Origen("domicilio", pagina, origenCalle);
        if (Mejoras.L62_DomicilioDosLecturas && calle.Validada && pagina != null)
        {
            var contraste = ContrasteDomicilio.Evalua(pagina, calle, cps, EsProvincia);
            c.Datos["domicilio"] = contraste.Texto;
            if (!contraste.Contrastado)
            {
                c.Dudosos.Add("domicilio");
                c.Origen("domicilio", pagina, origenCalle + ": revisar número, piso y puerta");
                c.Notas.Add("Domicilio: la calle existe, pero el número, el piso o la puerta no se leen igual dos veces. Compruébalos.");
            }
        }
        if (calle.Validada)
            c.Notas.Add(calle.Cambiada ? $"Domicilio corregido con el callejero oficial (se leyó «{dom}»)." : "Domicilio validado con el callejero oficial.");
        else
        {
            c.Dudosos.Add("domicilio");
            if (cps.Count == 0) c.Notas.Add("Domicilio (calle): revisar (sin código postal no se puede contrastar con el callejero).");
            else if (!Callejero.Disponible()) c.Notas.Add("Domicilio (calle): revisar (texto libre).");
            else c.Notas.Add("Domicilio (calle): revisar, no se encontró esa vía en el callejero del código postal.");
        }
    }

    /// <summary>
    /// Código postal que sigue sin saberse: L42 lo cruza con población, provincia y calle; L9 mira en qué código postal del municipio existe la calle.
    /// Ambos lo dejan a revisar siempre (un código postal deducido no depende de L34).
    /// </summary>
    static void DeduceElCpConLaCalle(Contexto c, EstadoDomicilio dm)
    {
        if (Environment.GetEnvironmentVariable("LECTOR_DEBUG") == "1")
            Console.Error.WriteLine($"[dom] cp={c.Datos.ContainsKey("codigo_postal")} dom={c.Datos.ContainsKey("domicilio")} pobOk={dm.PobOk} provOk={dm.ProvOk} calleValida={(dm.Direccion.ContainsKey("domicilio") ? "?" : "-")}");
        var poblacion = dm.Poblacion;
        // L42: el cruce de población, provincia y calle. Comprueba además que el callejero cubra ese municipio
        // y que la provincia leída sea la del municipio, cosa que L9 no hace. Dejo fuera la vía «calle-provincia»:
        // sin municipio leído es la más floja y cuesta ~300 ms. Va ANTES y FUERA del «if» de L9, porque L9 está
        // apagada y colgarla de ella la dejaba sin ejecutar nunca (medido: L42 no movía una sola casilla).
        if (Mejoras.L42_CpPorCombinacion && !c.Datos.ContainsKey("codigo_postal")
            && c.Datos.TryGetValue("domicilio", out var domComb) && dm.PobOk && !string.IsNullOrEmpty(poblacion))
        {
            var comb = Geo.CpPorCombinacion(poblacion, dm.Provincia, domComb);
            if (comb != null && comb.Via != "calle-provincia")
            {
                c.Datos["codigo_postal"] = comb.Cp;
                c.Dudosos.Add("codigo_postal");
                c.Origen("codigo_postal", null, comb.Explicacion + ": revisar");
                c.Notas.Remove("Código postal: rellenar a mano.");
                c.Notas.Add($"Código postal {comb.Cp}: {comb.Explicacion}. Compruébalo.");
            }
        }
        if (Mejoras.L9_CpPorCalle && !c.Datos.ContainsKey("codigo_postal") && c.Datos.TryGetValue("domicilio", out var domFinal) && dm.PobOk && !string.IsNullOrEmpty(poblacion))
        {
            var cpVia = Callejero.CpDeVia(domFinal, Geo.CpsDePoblacion(poblacion, dm.Provincia));
            if (cpVia == null) return;
            c.Datos["codigo_postal"] = cpVia; c.Dudosos.Add("codigo_postal"); c.Origen("codigo_postal", null, $"deducido de la calle en el callejero oficial (solo existe en el {cpVia} de {poblacion}): revisar");
            c.Notas.Remove("Código postal: rellenar a mano."); c.Notas.Add($"Código postal {cpVia} deducido de la calle (única en ese código postal del municipio): compruébalo.");
        }
    }

    /// <summary>
    /// L35: todo lo rellenado desde el volante de empadronamiento va a revisar y lo dice en su origen.
    /// L77b: igual si la página no tiene nada de un reverso de DNI/NIE (ni banda ni «lugar de nacimiento»): puede ser cualquier papel que diga «domicilio» o «address».
    /// </summary>
    static void MarcaARevisarSiNoEsDelDni(Contexto c, EstadoDomicilio dm)
    {
        string? motivo = dm.DeEmpadronamiento ? "domicilio del volante de empadronamiento: revisar"
            : Mejoras.L77b_DomicilioDeLaPersona && dm.Pagina != null && !Domicilio.PareceReversoDeDni(dm.Pagina) ? "la página no parece el reverso de un DNI/NIE: revisar" : null;
        if (motivo != null)
            foreach (var campo in new[] { "domicilio", "poblacion", "provincia", "codigo_postal" })
                if (c.Datos.ContainsKey(campo))
                {
                    c.ARevisar(campo);
                    c.Proc[campo] = c.Proc.GetValueOrDefault(campo, "") + " · " + motivo;
                }
        if (dm.PobOk || dm.ProvOk) c.Notas.Add("Población/provincia validadas con el listado oficial.");
        if (!(dm.Direccion.TryGetValue("domicilio", out var calle) && calle.Length > 0) && string.IsNullOrEmpty(dm.Poblacion) && string.IsNullOrEmpty(dm.Provincia))
            c.Notas.Add("Domicilio/población/provincia: rellenar a mano.");
    }
}
