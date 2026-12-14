using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public sealed record EvaluateRbacRequest(string? UserId, string? ModelId, string? ToolName, string? ToolCategory);

public static class RbacEndpoints
{
    public static void MapRbacEndpoints(this WebApplication app, string internalSecret)
    {
        app.MapGet("/api/admin/users/{id}/permissions", (HttpContext ctx, string id, AuthService auth, RbacService rbac) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return ToResult(rbac.GetUserPermissions(id));
        });

        app.MapPut("/api/admin/users/{id}/permissions", async (HttpContext ctx, string id, AuthService auth, RbacService rbac) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            UpdateRbacPermissionsRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<UpdateRbacPermissionsRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

            return ToResult(await rbac.UpdateUserPermissionsAsync(caller, id, body, GetClientIp(ctx)));
        });

        app.MapPost("/api/internal/rbac/evaluate", async (HttpContext ctx, RbacService rbac) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret))
                return Results.Unauthorized();

            EvaluateRbacRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<EvaluateRbacRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

            var result = rbac.EvaluateForGateway(body.UserId, body.ModelId, body.ToolName, body.ToolCategory);
            return Results.Ok(result);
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
