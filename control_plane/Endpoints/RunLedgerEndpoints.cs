using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public sealed record RejectRunLedgerRequest(string? Reason);

public static class RunLedgerEndpoints
{
    public static void MapRunLedgerEndpoints(this WebApplication app, string internalSecret)
    {
        app.MapGet("/api/run-ledger", (HttpContext ctx, AuthService auth, RunLedgerService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return Results.Ok(svc.ListForCaller(caller));
        });

        app.MapPost("/api/run-ledger/{id}/approve", (HttpContext ctx, string id, AuthService auth, RunLedgerService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(svc.Approve(caller, id, GetClientIp(ctx)));
        });

        app.MapPost("/api/run-ledger/{id}/reject", async (HttpContext ctx, string id, AuthService auth, RunLedgerService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            RejectRunLedgerRequest? body = null;
            if (ctx.Request.HasJsonContentType())
            {
                try { body = await ctx.Request.ReadFromJsonAsync<RejectRunLedgerRequest>(); }
                catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            }
            return ToResult(svc.Reject(caller, id, body?.Reason, GetClientIp(ctx)));
        });

        app.MapPost("/api/run-ledger/{id}/rollback", (HttpContext ctx, string id, AuthService auth, RunLedgerService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(svc.Rollback(caller, id, GetClientIp(ctx)));
        });

        app.MapGet("/api/admin/workspace-policies", (HttpContext ctx, AuthService auth, RunLedgerService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return Results.Ok(svc.GetWorkspacePolicy());
        });

        app.MapPut("/api/admin/workspace-policies", async (HttpContext ctx, AuthService auth, RunLedgerService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            UpdateWorkspacePolicyRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<UpdateWorkspacePolicyRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });
            return Results.Ok(svc.UpdateWorkspacePolicy(caller, body, GetClientIp(ctx)));
        });

        app.MapPost("/api/internal/run-ledger/record", async (HttpContext ctx, RunLedgerService svc) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();
            RecordRunLedgerRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<RecordRunLedgerRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });
            return ToResult(svc.RecordInternal(body));
        });

        app.MapGet("/api/internal/run-ledger/{id}", (HttpContext ctx, string id, RunLedgerService svc) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();
            var entry = svc.GetInternal(id);
            return entry is null ? Results.NotFound(new { error = "Not found." }) : Results.Ok(entry);
        });
    }

    private static bool IsInternalAuthorized(HttpContext ctx, string expectedSecret)
    {
        var provided = ctx.Request.Headers["X-Internal-Secret"].FirstOrDefault() ?? string.Empty;
        if (string.IsNullOrEmpty(provided) || string.IsNullOrEmpty(expectedSecret))
            return false;
        var a = Encoding.UTF8.GetBytes(expectedSecret);
        var b = Encoding.UTF8.GetBytes(provided);
        return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
    }
}
