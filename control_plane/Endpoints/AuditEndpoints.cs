using System.Text;
using ControlPlane.Application;
using ControlPlane.Domain;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class AuditEndpoints
{
    public static void MapAuditEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/audit-logs", (HttpContext ctx, AuthService auth, AuditService audit) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var filter = ParseFilter(ctx.Request.Query);
            return Results.Ok(audit.Query(filter));
        });

        app.MapGet("/api/admin/audit-logs/export", (HttpContext ctx, AuthService auth, AuditService audit) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var filter = ParseFilter(ctx.Request.Query);
            var format = (ctx.Request.Query["format"].FirstOrDefault() ?? "json").Trim().ToLowerInvariant();
            if (format == "csv")
            {
                var csv = audit.ExportCsv(filter);
                ctx.Response.Headers["Content-Disposition"] = "attachment; filename=\"audit-logs.csv\"";
                return Results.Text(csv, "text/csv; charset=utf-8");
            }

            ctx.Response.Headers["Content-Disposition"] = "attachment; filename=\"audit-logs.json\"";
            return Results.Ok(audit.Query(filter with { Page = 1, PageSize = 500 }));
        });
    }

    private static AuditQueryFilter ParseFilter(IQueryCollection q)
    {
        var userId = q["userId"].FirstOrDefault();
        var action = q["action"].FirstOrDefault();
        DateTimeOffset? from = DateTimeOffset.TryParse(q["from"].FirstOrDefault(), out var f) ? f : null;
        DateTimeOffset? to = DateTimeOffset.TryParse(q["to"].FirstOrDefault(), out var t) ? t : null;
        int page = int.TryParse(q["page"].FirstOrDefault(), out var p) ? Math.Max(1, p) : 1;
        int pageSize = int.TryParse(q["pageSize"].FirstOrDefault(), out var ps) ? Math.Clamp(ps, 1, 200) : 50;
        return new AuditQueryFilter(userId, action, from, to, page, pageSize);
    }
}
