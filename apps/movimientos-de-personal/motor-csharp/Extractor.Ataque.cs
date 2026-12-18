using System.Globalization;
using System.Text.RegularExpressions;

namespace Lector.Core;

/// <summary>Ataque del 17/12/2026 (L121-L125): papeles de otra persona, cuentas de quien cobra, DNI renovado. Cada regla lleva su interruptor en Mejoras.Ataque.cs.</summary>
public static partial class Extractor
{
    static readonly string[] CamposDeDomicilio = { "domicilio", "poblacion", "provincia", "codigo_postal" };

    /// <summary>L121: la página trae algún DNI/NIE válido y ninguno es el del candidato (si su número está dudoso no se compara: no hay con qué).</summary>
    static bool PapelDeOtraPersona(Contexto c, Pagina pag)
    {
        if (!Mejoras.L121_PapelDeOtraPersona) return false;
        if (!c.Datos.TryGetValue("dni_nie", out var mio) || c.Dudosos.Contains("dni_nie")) return false;
        var vistos = EncuentraDniNie(pag.Lineas);
        return vistos.Count > 0 && !vistos.Any(v => MismoNumero(v, mio));
    }

    /// <summary>La letra de control no distingue X/0, Y/1, Z/2 (L80, L96): el mismo número escrito con una inicial u otra es el mismo.</summary>
    static bool MismoNumero(string a, string b) => a.Length == b.Length && a.Length > 1 && a[1..] == b[1..] && InicialNie(a[0]) == InicialNie(b[0]);

    static char InicialNie(char c) => c switch { 'X' => '0', 'Y' => '1', 'Z' => '2', _ => c };

    /// <summary>Los papeles que no son de otra persona, primero (el orden dentro de cada grupo no cambia).</summary>
    static List<Pagina> LosPropiosPrimero(Contexto c, List<Pagina> paginas) => Mejoras.L121_PapelDeOtraPersona ? paginas.OrderBy(p => PapelDeOtraPersona(c, p) ? 1 : 0).ToList() : paginas;

    static void AvisaSiEsDeOtraPersona(Contexto c, Pagina pag, string campo)
    {
        if (!PapelDeOtraPersona(c, pag)) return;
        c.ARevisar(campo);
        c.Notas.Add($"El papel {Path.GetFileName(pag.Origen ?? "")} lleva el DNI/NIE de otra persona: comprueba que {campo.Replace('_', ' ')} es del candidato.");
    }

    static readonly Regex ReQuienCobra = new(@"transferencia|\babon(ar|ara|aran|a|e|en|o)\b|ingres[ao]|\bpagar\b|a favor de|beneficiari|comercializadora|arrendador|casero|propietari", I);

    /// <summary>L122: en las tres líneas de alrededor del IBAN se dice a quién se paga.</summary>
    static void AvisaSiEsLaCuentaDeQuienCobra(Contexto c, Pagina pag, string iban)
    {
        if (!Mejoras.L122_IbanDeQuienCobra) return;
        for (int i = 0; i < pag.Lineas.Count; i++)
        {
            if (!Regex.Replace(Texto.Mayus(pag.Lineas[i]), @"[\s\-]", "").Contains(iban)) continue;
            var cerca = string.Join(" ", pag.Lineas.Skip(Math.Max(0, i - 2)).Take(4));
            if (!ReQuienCobra.IsMatch(Texto.SinAcentos(cerca))) return;
            c.ARevisar("iban");
            c.Notas.Add("El IBAN está escrito donde se dice a quién se paga (transferencia, renta, arrendador, comercializadora): puede ser la cuenta de otro, no la del trabajador.");
            return;
        }
    }

    /// <summary>L123: una tarjeta sanitaria sin palabra de afiliación no da el número de la Seguridad Social.</summary>
    static void AvisaSiEsDeUnaTarjetaSanitaria(Contexto c, Pagina pag)
    {
        if (!Mejoras.L123_NussDeLaTarjetaSanitaria) return;
        var t = Texto.Mayus(Texto.SinAcentos(string.Join(" ", pag.Lineas)));
        bool sanitaria = Regex.IsMatch(t, @"SANITARI|\bSALUT\b|\bSALUD\b|\bCIP\b|CATSALUT");
        bool afiliacion = Regex.IsMatch(t, @"AFILIACI|SEGURIDAD SOCIAL|SEGURETAT SOCIAL|\bN\.?A\.?S\.?S\b|\bN\.?U\.?S\.?S\b|\bNAF\b");
        if (!sanitaria || afiliacion) return;
        c.ARevisar("numero_ss");
        c.Notas.Add("El número sale de una tarjeta sanitaria que no habla de afiliación: puede no ser el de la Seguridad Social.");
    }

    static (Pagina pag, MrzResult mrz, DateTime validez)? ReversoConValidez(Pagina p)
    {
        if (p.Tipo != Clasificador.DniReverso || Mrz.ParseaDesdeTexto(p.Lineas) is not { } m || m.DniNie == null) return null;
        return DateTime.TryParseExact(m.ValidezDocumento, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? (p, m, d) : null;
    }

    /// <summary>Los reversos con banda y validez legibles, si son de un mismo DNI/NIE y no todos tienen la misma validez; si no, null.</summary>
    static List<(Pagina pag, MrzResult mrz, DateTime validez)>? ReversosRenovados(List<Pagina> paginas)
    {
        var l = paginas.Select(ReversoConValidez).Where(x => x != null).Select(x => x!.Value).ToList();
        return l.Count >= 2 && l.Select(x => x.mrz.DniNie).Distinct().Count() == 1 && l.Select(x => x.validez).Distinct().Count() > 1 ? l : null;
    }

    /// <summary>L124: de los reversos del mismo DNI/NIE el más nuevo va el primero (BuscaLaBanda y el domicilio toman el primero que sirve).</summary>
    static List<Pagina> ConElReversoMasNuevoPrimero(List<Pagina> paginas)
    {
        if (!Mejoras.L124_DocumentoRenovado || ReversosRenovados(paginas) is not { } reversos) return paginas;
        var lugares = reversos.Select(r => paginas.IndexOf(r.pag)).OrderBy(i => i).ToList();
        var ordenados = reversos.OrderByDescending(r => r.validez).Select(r => r.pag).ToList();
        var res = paginas.ToList();
        for (int k = 0; k < lugares.Count; k++) res[lugares[k]] = ordenados[k];
        return res;
    }

    /// <summary>L124: con dos documentos del mismo DNI/NIE el domicilio puede ser el del viejo: va a revisar.</summary>
    static void AvisaDeLosDocumentosRenovados(Contexto c)
    {
        if (!Mejoras.L124_DocumentoRenovado || ReversosRenovados(c.Paginas) == null) return;
        foreach (var campo in CamposDeDomicilio) if (c.Datos.ContainsKey(campo)) c.ARevisar(campo);
        c.Notas.Add("El expediente trae dos documentos del mismo DNI/NIE con distinta validez (el caducado y el renovado): se toma el más nuevo, comprueba el domicilio.");
    }

    /// <summary>L125: ningún anverso lleva el DNI/NIE de la banda y alguno lleva otro: son de personas distintas.</summary>
    static void AvisaSiElAnversoEsDeOtro(Contexto c)
    {
        if (!Mejoras.L125_AnversoDeOtro || !c.Datos.TryGetValue("dni_nie", out var banda)) return;
        var anversos = c.Paginas.Where(p => p.Tipo == Clasificador.DniAnverso).Select(p => EncuentraDniNie(p.Lineas)).Where(v => v.Count > 0).ToList();
        if (anversos.Count == 0 || anversos.Any(v => v.Any(n => MismoNumero(n, banda)))) return;
        foreach (var campo in c.Datos.Keys.ToList()) c.ARevisar(campo);
        c.Notas.Add("El anverso y la banda del reverso llevan números de documento distintos: parecen de personas diferentes. Nada de esto es fiable.");
    }

    static readonly HashSet<string> PalabrasDeVia = new() { "C", "CL", "CALLE", "CARRER", "AV", "AVDA", "AVENIDA", "AVINGUDA", "PZ", "PL", "PLAZA", "PLACA", "PASEO", "PASSEIG", "PG", "CAMINO", "CAMI", "CTRA", "CARRETERA", "RONDA", "TRAVESSERA", "DE", "DEL", "LA", "LAS", "LOS", "LES", "EL", "ELS", "SN" };

    static HashSet<string> NombreDeLaCalle(string domicilio) =>
        Regex.Matches(Texto.Mayus(Texto.SinAcentos(domicilio)), "[A-Z]{3,}").Select(m => m.Value).Where(w => !PalabrasDeVia.Contains(w)).ToHashSet();

    /// <summary>L127: el volante de empadronamiento contra el domicilio del DNI. Solo avisa: no cambia nada. Si el domicilio ya iba a revisar no hace falta.</summary>
    static void CotejaElPadronConElDni(Contexto c)
    {
        if (!Mejoras.L127_PadronOtraCalle || !c.Datos.TryGetValue("domicilio", out var domicilioDni) || c.Dudosos.Contains("domicilio")) return;
        foreach (var pag in c.Paginas)
        {
            if (pag.Tipo != Clasificador.Empadronamiento || DatosDelPasaporte.EsPasaporteLeido(pag)) continue;
            var volante = Domicilio.ExtraeEmpadronamiento(pag, EsProvincia);
            bool otraPoblacion = volante.TryGetValue("poblacion", out var pv) && Geo.NormalizaPoblacion(pv) is { validada: true } np
                && c.Datos.TryGetValue("poblacion", out var pd) && !string.Equals(np.nombre, Geo.NormalizaPoblacion(pd).nombre, StringComparison.OrdinalIgnoreCase);
            var (suya, otra) = (NombreDeLaCalle(domicilioDni), volante.TryGetValue("domicilio", out var dv) ? NombreDeLaCalle(dv) : new HashSet<string>());
            bool otraCalle = suya.Count > 0 && otra.Count > 0 && !suya.Overlaps(otra);
            if (!otraPoblacion && !otraCalle) continue;
            foreach (var campo in new[] { "domicilio", "poblacion", "provincia" }) if (c.Datos.ContainsKey(campo)) c.ARevisar(campo);
            c.Dudosos.Add("codigo_postal");
            c.Notas.Add("El volante de empadronamiento trae otro domicilio (otra población u otra calle) que el DNI: revisa cuál es el vigente.");
            return;
        }
    }

    /// <summary>L128: las bandas de los reversos traen más de un DNI/NIE distinto: la identidad elegida es la del primero y puede ser la del familiar.</summary>
    static void AvisaSiHayDosPersonasEnLasBandas(Contexto c)
    {
        if (!Mejoras.L128_DosPersonasEnLasBandas) return;
        var numeros = c.Paginas.Where(p => p.Tipo == Clasificador.DniReverso).Select(p => Mrz.ParseaDesdeTexto(p.Lineas)?.DniNie).Where(n => !string.IsNullOrEmpty(n)).Select(n => n!).ToList();
        if (!numeros.Any(a => numeros.Any(b => !MismoNumero(a, b)))) return;
        foreach (var campo in c.Datos.Keys.Where(k => k is not ("iban" or "swift_bic" or "numero_ss")).ToList()) c.ARevisar(campo);
        c.Notas.Add("Hay dos reversos con el DNI/NIE de personas distintas: no se sabe cuál es el del candidato. Revisa la identidad y el domicilio.");
    }
}
