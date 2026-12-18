namespace Lector.Core;

// ---------------------------------------------------------------- L101 / L108: la fecha de nacimiento del anverso
public static partial class DatosDelAnverso
{
    const string CampoNacimiento = "fecha_nacimiento";
    /// <summary>Edad mínima para tener un documento de trabajo: una fecha de nacimiento más reciente no es creíble.</summary>
    const int EdadMinimaDeTrabajo = 16;

    /// <summary>
    /// Fusion lee el anverso «en orden de líneas»: tras «SEXO» toma la primera línea que es solo una fecha. En un anverso donde «NACIMIENTO» va en
    /// la columna de la derecha y la fecha de nacimiento comparte línea con el sexo y la nacionalidad, esa primera fecha era la de EMISIÓN.
    /// Aquí se toma la que hay justo debajo de su rótulo, en su columna (las dos lecturas del OCR tienen que decir lo mismo). Solo sustituye lo que
    /// leyó Fusion o lo que no es creíble; una fecha con dígito de control correcto (verde) no se toca. Siempre a revisar: el anverso no lleva dígito de control.
    /// </summary>
    public static void NacimientoBajoSuRotulo(List<Pagina> paginas, Dictionary<string, string> datos, List<string> dudosos, HashSet<string> deFusion,
        List<string> notas, Action<string, Pagina?, string> origen)
    {
        datos.TryGetValue(CampoNacimiento, out var actual);
        bool habia = !string.IsNullOrEmpty(actual);
        bool leidaEnOrden = habia && deFusion.Contains(CampoNacimiento);
        bool increible = Mejoras.L108_NacimientoCreible && habia && dudosos.Contains(CampoNacimiento) && NoEsCreible(actual!);
        if (!leidaEnOrden && !increible) return;

        foreach (var pag in AnversosDeEstaPersona(paginas, datos, Mejoras.L63b_AnversoEstricto))
        {
            var impresa = NacimientoImpreso(pag);
            if (impresa == null || impresa == actual) continue;
            if (Mejoras.L108_NacimientoCreible && NoEsCreible(impresa)) continue;
            datos[CampoNacimiento] = impresa;
            if (!dudosos.Contains(CampoNacimiento)) dudosos.Add(CampoNacimiento);
            deFusion.Remove(CampoNacimiento);
            origen(CampoNacimiento, pag, "texto del anverso, bajo su rótulo «NACIMIENTO», sin dígito de control: revisar");
            notas.Add("Fecha de nacimiento tomada de debajo de su rótulo en el anverso (la lectura por orden de líneas daba otra fecha): compruébala.");
            return;
        }
        if (!increible) return;
        datos.Remove(CampoNacimiento);
        dudosos.RemoveAll(d => d == CampoNacimiento);
        deFusion.Remove(CampoNacimiento);
        notas.Add($"La fecha de nacimiento leída ({actual}) es de hace menos de {EdadMinimaDeTrabajo} años: no es creíble y se ha descartado. Rellénala a mano.");
    }

    /// <summary>Nacimiento de hace menos de 16 años (según <see cref="Reloj"/>). Lo que no es una fecha dd/mm/aaaa no se juzga.</summary>
    public static bool NoEsCreible(string fecha) =>
        DateTime.TryParseExact(fecha, "dd/MM/yyyy", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var nacida)
        && nacida > Reloj.Hoy.AddYears(-EdadMinimaDeTrabajo);
}
