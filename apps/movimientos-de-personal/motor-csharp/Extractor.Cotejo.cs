namespace Lector.Core;

public static partial class Extractor
{
    /// <summary>El domicilio del DNI contra el de los demás papeles del expediente: por código postal y población (L32) y entero, calle y piso incluidos (L40).</summary>
    static void CotejaConOtrosDocumentos(Contexto c, EstadoDomicilio dm)
    {
        if (Mejoras.L32_DomicilioOtrosDocs) CotejaElCpYLaPoblacion(c);
        CotejaElPadronConElDni(c);
        if (Mejoras.L40_DomicilioCotejado) CotejaElDomicilioEntero(c, dm);
    }

    /// <summary>
    /// L32 (5C): domicilio de otros documentos (empadronamiento, resolución, certificado...) cotejado con el del DNI.
    /// Coincide (código postal o población validados) → se anota la confirmación; difiere → domicilio y CP a revisar. Nunca rellena ni cambia el dato.
    /// </summary>
    static void CotejaElCpYLaPoblacion(Contexto c)
    {
        if (!c.Datos.ContainsKey("codigo_postal") || (c.Dudosos.Contains("codigo_postal") && !Mejoras.L126_PadronContraElDni)) return;
        bool confirma = false, difiere = false;
        foreach (var pag in c.Paginas)
        {
            if (pag.Tipo is Clasificador.DniReverso or Clasificador.DniAnverso or Clasificador.PermisoConduccion) continue;
            if (DatosDelPasaporte.EsPasaporteLeido(pag) || !HablaDeDomicilio(pag)) continue;
            var otra = Domicilio.Extrae(pag, EsProvincia);
            QuitaBasura(otra);
            string? cpOtro = otra.TryGetValue("codigo_postal", out var cp) && Geo.PorCp(cp).Count > 0 ? cp : null;
            string? pobOtra = otra.TryGetValue("poblacion", out var pob) && Geo.NormalizaPoblacion(pob).validada ? Geo.NormalizaPoblacion(pob).nombre : null;
            if (cpOtro != null) { if (cpOtro == c.Datos["codigo_postal"]) confirma = true; else difiere = true; }
            else if (pobOtra != null && c.Datos.TryGetValue("poblacion", out var pobDni) && !c.Dudosos.Contains("poblacion"))
            { if (string.Equals(pobOtra, pobDni, StringComparison.OrdinalIgnoreCase)) confirma = true; else difiere = true; }
        }
        if (difiere)
        {
            if (c.Datos.ContainsKey("domicilio")) c.ARevisar("domicilio");
            c.Dudosos.Add("codigo_postal");
            if (Mejoras.L126_PadronContraElDni) foreach (var campo in new[] { "poblacion", "provincia" }) if (c.Datos.ContainsKey(campo)) c.ARevisar(campo);
            c.Notas.Add("El domicilio de otro documento del expediente no coincide con el del DNI: revisar cuál es el vigente.");
        }
        else if (confirma) c.Notas.Add("Domicilio confirmado con otro documento del expediente.");
    }

    /// <summary>
    /// L40: el domicilio cotejado ENTERO entre documentos. L32 compara el código postal y la población, pero
    /// la calle, el número, el piso y la puerta no los compara nadie: el callejero valida la vía y nada más.
    /// Dos papeles independientes que dicen lo mismo son la única prueba dura que existe sobre un número de
    /// portal. Esto no rellena el campo si no había: solo confirma el que hay, o avisa de que no cuadran.
    /// </summary>
    static void CotejaElDomicilioEntero(Contexto c, EstadoDomicilio dm)
    {
        if (dm.CalleDni == null || !c.Datos.ContainsKey("domicilio")) return;
        var lecturas = new List<CotejoDomicilio.Lectura> { new(dm.CalleDni.Texto, dm.Pagina?.Tipo ?? "", dm.CalleDni.Validada) };
        foreach (var pag in c.Paginas)
        {
            if (pag == dm.Pagina) continue;
            if (pag.Tipo is Clasificador.DniAnverso or Clasificador.PermisoConduccion) continue;
            if (DatosDelPasaporte.EsPasaporteLeido(pag)) continue;        // el pasaporte no lleva domicilio
            // Sin esto se cotejaba contra cualquier página: el certificado bancario trae la dirección de la
            // SUCURSAL, que por supuesto no coincide, y marcaba en amarillo domicilios que estaban bien.
            if (!HablaDeDomicilio(pag) || Domicilio.EsDeEmpresa(pag)) continue;
            var otraDir = Domicilio.Extrae(pag, EsProvincia);
            QuitaBasura(otraDir);
            if (!otraDir.TryGetValue("domicilio", out var otroDom) || otroDom.Length == 0) continue;
            var corregida = Callejero.Corregir(otroDom, dm.CpsDom);
            lecturas.Add(new CotejoDomicilio.Lectura(corregida.Texto, pag.Tipo ?? "", corregida.Validada));
        }
        if (lecturas.Count <= 1) return;
        var cot = CotejoDomicilio.Cotejar(lecturas);
        c.Datos["domicilio"] = cot.Texto;
        if (cot.ARevisar) c.ARevisar("domicilio");
        else c.Dudosos = c.Dudosos.Where(x => x != "domicilio").ToList();   // dos documentos coincidiendo es prueba dura
        c.Proc["domicilio"] = (c.Proc.TryGetValue("domicilio", out var antes) ? antes + " · " : "")
            + (cot.ARevisar ? $"cotejado con {cot.Fuentes} lecturas: revisar" : $"confirmado por {cot.Fuentes} lecturas");
        if (cot.Motivo.Length > 0) c.Notas.Add(cot.Motivo);
    }

    /// <summary>
    /// Cotejo final de la identidad: otro papel con el mismo DNI/NIE y el mismo nombre confirma los apellidos y el nombre dudosos
    /// (salvo los que ya salieron de la fusión de lecturas) y, si es el certificado bancario, que la cuenta es del candidato.
    /// </summary>
    static void ConfirmaIdentidadConOtrosDocumentos(Contexto c)
    {
        var identidad = c.Datos.ToDictionary(kv => kv.Key, kv => (string?)kv.Value);
        var confirmaciones = Cotejo.Buscar(identidad, c.Paginas, c.OrigenesIdentidad);
        // Si un papel lo trae entero ya son dos fuentes iguales: una palabra pegada al nombre en otro no las desmiente.
        // L91: otro papel con el mismo DNI/NIE que trae el nombre roto o con un apellido de más es prueba en contra: nada de eso queda en verde.
        var contradicen = Mejoras.L91_NombreSeguido && confirmaciones.Count == 0 ? Cotejo.Contradicen(identidad, c.Paginas, c.OrigenesIdentidad) : new List<Pagina>();
        if (contradicen.Count > 0)
        {
            foreach (var campo in new[] { "primer_apellido", "segundo_apellido", "nombre" }) if (c.Datos.ContainsKey(campo)) c.ARevisar(campo);
            c.Notas.Add($"Otro papel con el mismo DNI/NIE ({string.Join(", ", contradicen.Select(p => Path.GetFileName(p.Origen ?? "")).Distinct().OrderBy(x => x, StringComparer.Ordinal))}) trae el nombre de otra manera: puede faltar un apellido. Revisa nombre y apellidos.");
            confirmaciones = new();
        }
        ProponeElNombreDeOtrosPapeles(c, contradicen);
        if (confirmaciones.Count == 0) return;
        var confirmables = new[] { "primer_apellido", "segundo_apellido", "nombre" }.Where(k => c.Dudosos.Contains(k) && !c.DeFusion.Contains(k)).ToList();
        var quien = string.Join(", ", confirmaciones.Where(x => x.Origen.Length > 0).Select(x => Path.GetFileName(x.Origen)).Distinct().OrderBy(x => x, StringComparer.Ordinal));
        if (confirmables.Count > 0)
        {
            c.Dudosos = c.Dudosos.Where(x => !confirmables.Contains(x)).ToList();
            c.Notas.Add($"Nombre y apellidos confirmados por otro documento con el mismo DNI/NIE ({quien}): ya no hace falta cotejarlos a mano.");
        }
        else c.Notas.Add($"Identidad confirmada también por {quien}.");
        if (confirmaciones.Any(x => x.Tipo == Clasificador.CertificadoBancario) && c.Datos.ContainsKey("iban"))
            c.Notas.Add("La cuenta bancaria está a nombre del candidato (el certificado lleva su mismo DNI/NIE).");
    }
}
