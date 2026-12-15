namespace Lector.Core;

// L50 · clasificador por puntos, EN SOMBRA. Parte 1 de 3: tipos, orquestacion, vetos y confianza.
// Las senales estan en ClasificadorPuntos.Senales.cs y el texto/contexto en ClasificadorPuntos.Texto.cs.
//
// Que problema resuelve: la cascada de «if» de Clasificador.Clasifica devuelve un nombre, sin confianza, y el primero que
// acierta gana. Un pasaporte sale como «reverso del DNI» y un papel inutil como «desconocido», que es justo la clase que
// AUTORIZA sacar IBAN, numero de la Seguridad Social y DNI: el dato sale sin saber que se esta mirando.
// Aqui cada pagina suma puntos por evidencias pesadas y se sabe cuanta confianza hay en el veredicto.
//
// Esto NO decide nada: nadie escribe en Pagina.Tipo ni cambia un solo campo de la salida. Solo lee la pagina y devuelve un resultado.

public enum NivelConfianza { Alta, Media, Baja }

/// <summary>Una evidencia que ha sumado. Nunca lleva texto del documento: solo identificador, tipo y peso (se puede volcar a un diario).</summary>
public sealed record Evidencia(string Id, string Tipo, double Peso, bool Dura, bool EnCabecera = false);

public sealed record Veredicto(string Tipo, double Puntos);

public sealed record ResultadoPuntos(
    string Tipo,                          // el veredicto: el mejor, o «desconocido» si la confianza es Baja
    string Mejor, double Puntos,          // el tipo mas puntuado (antes de aplicar el suelo) y sus puntos
    string? Segundo, double PuntosSegundo,   // el segundo de la clasificacion, sea del tipo que sea
    string? Rival, double PuntosRival,    // el mejor NO compatible con el primero: contra el que se mide la confianza
    double Confianza, NivelConfianza Nivel,
    string? Motivo,                       // por que no es Alta, o aviso («pagina doble», «empate A/B»)
    bool PaginaDoble,                     // anverso Y reverso del DNI en la misma pagina
    bool GeometriaUsada,                  // false si Ancho/Alto valian 0 (o no cuadraban con las cajas): nada se puntuo por geometria
    IReadOnlyList<Veredicto> Clasificacion, IReadOnlyList<Evidencia> Evidencias, IReadOnlyList<string> Vetos);

public static partial class ClasificadorPuntos
{
    // Clases nuevas. Las existentes son las de Clasificador.
    public const string Pasaporte = "pasaporte", Visado = "visado", Descartable = "descartable";

    /// <summary>Tipos que se puntuan (Desconocido no puntua: es lo que queda cuando nadie convence). El orden resuelve los empates de forma estable.</summary>
    static readonly string[] Tipos =
    {
        Clasificador.DniReverso, Clasificador.DniAnverso, Pasaporte, Visado, Clasificador.PermisoConduccion, Clasificador.ResolucionExtranjeria,
        Clasificador.CertificadoBancario, Clasificador.SeguridadSocial, Clasificador.Nomina, Clasificador.Empadronamiento, Descartable,
    };

    // Confianza = min(1, P1/10) · min(1, (P1-P2)/4). Una evidencia dura sola (P1 >= 5) siempre pasa del suelo; un monton de palabras sueltas, nunca.
    const double PuntosParaFiarse = 10, VentajaParaFiarse = 4, UmbralAlta = 0.60, UmbralMedia = 0.30;
    const double MinimoPorLado = 4, MargenAnversoReverso = 2;

    /// <summary>Entrada principal. Lee la pagina y devuelve la puntuacion; no modifica nada. Lanza ArgumentNullException si p es null.</summary>
    public static ResultadoPuntos Puntua(Pagina p)
    {
        ArgumentNullException.ThrowIfNull(p);
        var c = new ContextoPagina(p);
        var a = new Acumulador();
        SenalesMrz(c, a);
        SenalesDni(c, a);
        SenalesPermiso(c, a);
        SenalesBanco(c, a);
        SenalesSeguridadSocial(c, a);
        SenalesNomina(c, a);
        SenalesOtros(c, a);
        var vetos = AplicaVetos(a);
        SumaAspectoDeTarjeta(c, a);
        return Decide(c, a, vetos);
    }

    /// <summary>
    /// La llamada del lector: solo puntua con el interruptor L50 encendido (si no, null) y NUNCA lanza ni cambia nada.
    /// Si algo falla devuelve un resultado vacio con el nombre de la excepcion como motivo (jamas texto del documento).
    /// </summary>
    public static ResultadoPuntos? PuntuaEnSombra(Pagina p)
    {
        if (!Mejoras.L50_ClasificadorSombra) return null;
        try { return Puntua(p); }
        catch (Exception ex) { return Vacio("error de puntuacion: " + ex.GetType().Name); }
    }

    static ResultadoPuntos Vacio(string motivo) => new(Clasificador.Desconocido, Clasificador.Desconocido, 0, null, 0, null, 0, 0,
        NivelConfianza.Baja, motivo, false, false, Array.Empty<Veredicto>(), Array.Empty<Evidencia>(), Array.Empty<string>());

    // ------------------------------------------------------------------ vetos
    // Los que la cascada hacia por el ORDEN de los «if», escritos a la vista. Cada uno devuelve su identificador.
    static List<string> AplicaVetos(Acumulador a)
    {
        var vetos = new List<string>();
        void Veto(string id, bool aplica, Func<bool> quita) { if (aplica && quita()) vetos.Add(id); }   // solo consta si quito algo
        var banco = Clasificador.CertificadoBancario;
        // V1: el IBAN de una nomina no hace un certificado (la cascada probaba la nomina antes que el banco).
        Veto("V1", a.Hay("E50", min: 5), () => a.Quita(banco, "E30", "E31", "E34"));
        // V2: un volante de empadronamiento con un IBAN suelto no es un certificado bancario.
        Veto("V2", a.Hay("E60"), () => a.Quita(banco, "E30", "E31"));
        // V3: un certificado que menciona «solvencia» en el cuerpo sigue siendo certificado; un SMS con IBAN tampoco es un SMS.
        Veto("V3", a.Hay("E30"), () => a.Quita(Descartable, e => e.Id != "E80" || !e.EnCabecera));
        // V5: un visado tambien pasa por la 2.ª linea de un pasaporte (mismas posiciones de fechas): si es visado, no es pasaporte.
        Veto("V5", a.Hay("E03"), () => a.QuitaTipo(Pasaporte));
        // V6: un SMS de la Seguridad Social (E81) no es un documento de la Seguridad Social: la cascada probaba el SMS antes.
        Veto("V6", a.Hay("E81"), () => a.Quita(Clasificador.SeguridadSocial, "E40"));
        // V4: con una MRZ validada de identidad no se descarta nada.
        Veto("V4", a.Hay("E01") || a.Hay("E02") || a.Hay("E03"), () => a.QuitaTipo(Descartable));
        return vetos;
    }

    // ------------------------------------------------------- decision y confianza
    static bool Compatibles(string x, string y) =>
        (x == Clasificador.DniAnverso && y == Clasificador.DniReverso) || (x == Clasificador.DniReverso && y == Clasificador.DniAnverso);

    internal static double ConfianzaDe(double p1, double p2) =>
        Math.Min(1, p1 / PuntosParaFiarse) * Math.Min(1, Math.Max(0, p1 - p2) / VentajaParaFiarse);

    static ResultadoPuntos Decide(ContextoPagina c, Acumulador a, List<string> vetos)
    {
        var rank = Tipos.Select((t, i) => (Tipo: t, Orden: i, Puntos: a.Total(t))).Where(x => x.Puntos > 0)
            .OrderByDescending(x => x.Puntos).ThenBy(x => x.Orden).Select(x => new Veredicto(x.Tipo, x.Puntos)).ToList();
        var evidencias = a.Lista();
        if (rank.Count == 0) return Vacio("sin evidencias") with { GeometriaUsada = c.GeometriaUsada, Vetos = vetos };

        var primero = rank[0];
        var segundo = rank.Count > 1 ? rank[1] : null;
        var rival = rank.Skip(1).FirstOrDefault(v => !Compatibles(primero.Tipo, v.Tipo));   // anverso y reverso no se estorban: pueden ir juntos
        double conf = ConfianzaDe(primero.Puntos, rival?.Puntos ?? 0);
        var nivel = conf >= UmbralAlta ? NivelConfianza.Alta : conf >= UmbralMedia ? NivelConfianza.Media : NivelConfianza.Baja;
        bool doble = EsPaginaDoble(a);
        string? motivo = MotivoDe(primero, segundo, rival, nivel, doble, ref nivel);
        string tipo = nivel == NivelConfianza.Baja ? Clasificador.Desconocido : primero.Tipo;   // nunca se descarta por empate: va a «desconocido»
        return new ResultadoPuntos(tipo, primero.Tipo, primero.Puntos, segundo?.Tipo, segundo?.Puntos ?? 0, rival?.Tipo, rival?.Puntos ?? 0,
            Math.Round(conf, 4), nivel, motivo, doble, c.GeometriaUsada, rank, evidencias, vetos);
    }

    /// <summary>Anverso y reverso a la vez: cada lado con sus propias pruebas (el titulo «DNI» y el aspecto de tarjeta son de los dos y no cuentan).</summary>
    static bool EsPaginaDoble(Acumulador a) =>
        a.Total(Clasificador.DniAnverso, "E07", "E09") >= MinimoPorLado && a.Total(Clasificador.DniReverso, "E07", "E09") >= MinimoPorLado;

    static string? MotivoDe(Veredicto primero, Veredicto? segundo, Veredicto? rival, NivelConfianza nivel, bool doble, ref NivelConfianza nuevo)
    {
        nuevo = nivel;
        if (doble) return "pagina doble: anverso y reverso";
        if (nivel == NivelConfianza.Baja)
            return rival != null && primero.Puntos - rival.Puntos < 1 ? $"empate {primero.Tipo}/{rival.Tipo}" : "puntos insuficientes";
        // Anverso y reverso de un mismo DNI casi empatados: el tipo no es seguro aunque nadie mas compita. Se rebaja a Media para que se revise.
        if (segundo != null && Compatibles(primero.Tipo, segundo.Tipo) && primero.Puntos - segundo.Puntos < MargenAnversoReverso && nivel == NivelConfianza.Alta)
        {
            nuevo = NivelConfianza.Media;
            return "anverso y reverso sin distinguir";
        }
        return rival != null && nivel == NivelConfianza.Media ? $"cerca de {rival.Tipo}" : null;
    }

    // ------------------------------------------------------------ acumulador
    /// <summary>Evidencias de una pagina. Mutable y privado a cada llamada de Puntua: nada se comparte entre paginas.</summary>
    sealed class Acumulador
    {
        readonly List<Evidencia> _e = new();

        public void Suma(string id, string tipo, double peso, bool dura = false, bool cab = false)
        {
            if (peso > 0) _e.Add(new Evidencia(id, tipo, Math.Round(peso, 3), dura, cab));
        }

        /// <summary>Evidencia de peso 0: no suma, solo deja constancia (E51).</summary>
        public void Marca(string id, string tipo) => _e.Add(new Evidencia(id, tipo, 0, false));

        public double Total(string tipo) => _e.Where(e => e.Tipo == tipo).Sum(e => e.Peso);
        public double Total(string tipo, params string[] salvo) => _e.Where(e => e.Tipo == tipo && !salvo.Contains(e.Id)).Sum(e => e.Peso);
        public bool Hay(string id, double min = 0) => _e.Any(e => e.Id == id && e.Peso >= min);
        public bool Quita(string tipo, params string[] ids) => _e.RemoveAll(e => e.Tipo == tipo && ids.Contains(e.Id)) > 0;
        public bool Quita(string tipo, Func<Evidencia, bool> cuando) => _e.RemoveAll(e => e.Tipo == tipo && cuando(e)) > 0;
        public bool QuitaTipo(string tipo) => _e.RemoveAll(e => e.Tipo == tipo) > 0;
        public IReadOnlyList<Evidencia> Lista() => _e.ToList();
    }
}
