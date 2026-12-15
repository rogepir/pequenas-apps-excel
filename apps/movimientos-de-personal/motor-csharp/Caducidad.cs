using System.Globalization;

namespace Lector.Core;

public sealed record EstadoCaducidad(string Estado, DateTime? Validez = null, int? Dias = null, string Mensaje = "")
{
    public bool EsProblema => Estado is Caducidad.Caducado or Caducidad.CaducaPronto or Caducidad.Revisar;
}

/// <summary>¿El documento de identidad está en vigor? (port de caducidad.py).</summary>
public static class Caducidad
{
    public const int DiasAviso = 30;
    public const string Caducado = "caducado", CaducaPronto = "caduca_pronto", Vigente = "vigente", Revisar = "revisar", Desconocido = "desconocido";
    static readonly DateTime PrimeraValidezReal = new(2006, 1, 1);
    static readonly string[] Formatos = { "dd/MM/yyyy", "dd-MM-yyyy", "dd.MM.yyyy", "dd MM yyyy", "yyyy-MM-dd" };

    static DateTime? Fecha(string? t)
    {
        if (string.IsNullOrEmpty(t)) return null;
        foreach (var f in Formatos)
            if (DateTime.TryParseExact(t.Trim(), f, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)) return d.Date;
        return null;
    }

    static string Plural(int n, string s, string p) => $"{n} {(n == 1 ? s : p)}";

    public static EstadoCaducidad Evalua(string? validez, DateTime? hoy = null, string documento = "El documento de identidad")
    {
        var h = (hoy ?? Reloj.Hoy).Date;
        var fecha = Fecha(validez);
        if (fecha == null) return new EstadoCaducidad(Desconocido);
        var f = fecha.Value;
        if (f.Year >= 9000 || (f.Month == 12 && f.Day == 31 && f.Year == 1999))
            return new EstadoCaducidad(Revisar, f, null, $"{documento} no trae una fecha de caducidad normal (¿DNI permanente?). Compruébalo en el documento.");
        if (f < PrimeraValidezReal)
            return new EstadoCaducidad(Revisar, f, null, $"La fecha de validez leída ({f:dd/MM/yyyy}) no es posible. Compruébala en el documento.");
        int dias = (int)(f - h).TotalDays;
        if (dias < 0)
            return new EstadoCaducidad(Caducado, f, dias, $"{documento} está CADUCADO desde el {f:dd/MM/yyyy} (hace {Plural(-dias, "día", "días")}). Pide al trabajador el documento renovado antes de dar el alta.");
        if (dias <= DiasAviso)
        {
            var cuando = dias == 0 ? "hoy" : $"en {Plural(dias, "día", "días")}";
            return new EstadoCaducidad(CaducaPronto, f, dias, $"{documento} caduca {cuando} ({f:dd/MM/yyyy}). Avisa al trabajador de que tiene que renovarlo.");
        }
        return new EstadoCaducidad(Vigente, f, dias, $"{documento} en vigor hasta el {f:dd/MM/yyyy}.");
    }
}
