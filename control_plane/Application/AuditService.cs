using System.Text;
using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class AuditService
{
    private readonly IAuditRepository _audit;

    public AuditService(IAuditRepository audit) => _audit = audit;

    public AuditQueryPage Query(AuditQueryFilter filter) => _audit.Query(filter);

    public string ExportCsv(AuditQueryFilter filter)
    {
        var exportFilter = filter with { Page = 1, PageSize = 500 };
        var result = _audit.Query(exportFilter);
        var sb = new StringBuilder();
        sb.AppendLine("id,timestamp,action,actor_id,target_id,ip_address,success,detail");
        foreach (var e in result.Items)
        {
            sb.Append(EscapeCsv(e.Id)).Append(',')
              .Append(EscapeCsv(e.Timestamp.ToString("O"))).Append(',')
              .Append(EscapeCsv(e.Action)).Append(',')
              .Append(EscapeCsv(e.ActorId)).Append(',')
              .Append(EscapeCsv(e.TargetId ?? string.Empty)).Append(',')
              .Append(EscapeCsv(e.IpAddress ?? string.Empty)).Append(',')
              .Append(e.Success ? "true" : "false").Append(',')
              .Append(EscapeCsv(e.Detail ?? string.Empty)).AppendLine();
        }
        return sb.ToString();
    }

    private static string EscapeCsv(string raw)
    {
        var val = raw;
        if (val.Length > 0 && (val[0] == '=' || val[0] == '+' || val[0] == '-' || val[0] == '@' || val[0] == '\t' || val[0] == '\r'))
            val = "'" + val;

        var escaped = val.Replace("\"", "\"\"");
        return $"\"{escaped}\"";
    }
}
