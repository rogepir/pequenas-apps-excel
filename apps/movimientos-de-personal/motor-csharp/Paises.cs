namespace Lector.Core;

/// <summary>
/// L10: códigos de país de 3 letras (ISO 3166-1 alfa-3 y los especiales de la MRZ). El código de nacionalidad de la MRZ no lleva dígito de control,
/// así que un carácter mal leído («C0L», «SP», «R0U») pasaba sin avisar. Aquí se repara si hay una única solución razonable y siempre se marca para revisar.
/// </summary>
public static class Paises
{
    static readonly HashSet<string> Codigos = (
        "AFG ALB DZA ASM AND AGO AIA ATA ATG ARG ARM ABW AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BMU BTN BOL BIH BWA BVT BRA IOT BRN BGR BFA BDI KHM CMR CAN CPV CYM CAF TCD CHL CHN CXR CCK COL COM COG COD COK CRI CIV HRV CUB CYP CZE DNK DJI DMA DOM " +
        "ECU EGY SLV GNQ ERI EST ETH FLK FRO FJI FIN FRA GUF PYF ATF GAB GMB GEO DEU GHA GIB GRC GRL GRD GLP GUM GTM GGY GIN GNB GUY HTI HMD VAT HND HKG HUN ISL IND IDN IRN IRQ IRL IMN ISR ITA JAM JPN JEY JOR KAZ KEN KIR PRK KOR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX " +
        "MAC MKD MDG MWI MYS MDV MLI MLT MHL MTQ MRT MUS MYT MEX FSM MDA MCO MNG MNE MSR MAR MOZ MMR NAM NRU NPL NLD ANT NCL NZL NIC NER NGA NIU NFK MNP NOR OMN PAK PLW PSE PAN PNG PRY PER PHL PCN POL PRT PRI QAT REU ROU RUS RWA SHN KNA LCA SPM VCT WSM SMR STP SAU SEN SRB SYC SLE SGP " +
        "SVK SVN SLB SOM ZAF SGS SSD ESP LKA SDN SUR SJM SWZ SWE CHE SYR TWN TJK TZA THA TLS TGO TKL TON TTO TUN TUR TKM TCA TUV UGA UKR ARE GBR USA UMI URY UZB VUT VEN VNM VGB VIR WLF ESH YEM ZMB ZWE XKX XXA XXB XXX UNO UNA UNK GBD GBN GBO GBP GBS EUE D")
        .Split(' ', StringSplitOptions.RemoveEmptyEntries).ToHashSet();

    static readonly Dictionary<char, char> ALetra = new() { ['0'] = 'O', ['1'] = 'I', ['5'] = 'S', ['8'] = 'B', ['2'] = 'Z', ['6'] = 'G', ['4'] = 'A' };

    static int Distancia(string a, string b)
    {
        var d = new int[a.Length + 1, b.Length + 1];
        for (int i = 0; i <= a.Length; i++) d[i, 0] = i;
        for (int j = 0; j <= b.Length; j++) d[0, j] = j;
        for (int i = 1; i <= a.Length; i++)
            for (int j = 1; j <= b.Length; j++)
                d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
        return d[a.Length, b.Length];
    }

    /// <summary>Devuelve el código corregido y si hubo que tocarlo; si no hay una única solución razonable, devuelve lo leído y reparado=false con conocido=false.</summary>
    public static (string codigo, bool reparado, bool conocido) Repara(string leido)
    {
        var s = new string((leido ?? "").ToUpperInvariant().Where(c => char.IsLetterOrDigit(c)).ToArray());
        if (Codigos.Contains(s)) return (s, false, true);
        var t = new string(s.Select(c => ALetra.TryGetValue(c, out var l) ? l : c).ToArray());
        if (Codigos.Contains(t)) return (t, true, true);
        var cand = Codigos.Where(c => c.Length == 3 && (t.Length == 2 ? Distancia(t, c) == 1 && EsSubsecuencia(t, c) : t.Length == 3 && Distancia(t, c) == 1)).ToList();
        if (cand.Count == 1) return (cand[0], true, true);
        return (s, false, false);
    }

    static bool EsSubsecuencia(string corta, string larga)
    {
        int i = 0; foreach (var c in larga) if (i < corta.Length && corta[i] == c) i++;
        return i == corta.Length;
    }
}
