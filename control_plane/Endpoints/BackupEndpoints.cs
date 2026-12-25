using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class BackupEndpoints
{
    public static void MapBackupEndpoints(this WebApplication app)
    {
        app.MapPost("/api/admin/backup/export", (HttpContext ctx, AuthService auth, BackupService backup) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return Results.Ok(backup.Export(caller, GetClientIp(ctx)));
        });

        app.MapPost("/api/admin/backup/restore", async (HttpContext ctx, AuthService auth, BackupService backup) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            BackupRestoreRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<BackupRestoreRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

            return ToResult(await backup.RestoreAsync(caller, body, GetClientIp(ctx), ctx.RequestAborted));
        });
    }
}
