using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public sealed record ResolveExternalCredentialRequest(string? UserId, string? Provider, Guid? CredentialId);

public static class ExternalCredentialEndpoints
{
    public static void MapExternalCredentialEndpoints(this WebApplication app, string internalSecret)
    {
        app.MapGet("/api/user/external-credentials", (HttpContext ctx, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return Results.Ok(svc.ListForUser(caller.Id));
        });

        app.MapPost("/api/user/external-credentials", async (HttpContext ctx, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var body = await ReadJsonOrNull<UpsertExternalCredentialRequest>(ctx);
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });
            return ToResult(svc.CreateForUser(caller, body, GetClientIp(ctx)));
        });

        app.MapPut("/api/user/external-credentials/{id:guid}", async (HttpContext ctx, Guid id, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var body = await ReadJsonOrNull<UpsertExternalCredentialRequest>(ctx);
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });
            return ToResult(svc.UpdateForUser(caller, id, body, GetClientIp(ctx)));
        });

        app.MapDelete("/api/user/external-credentials/{id:guid}", (HttpContext ctx, Guid id, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(svc.DeleteForUser(caller, id, GetClientIp(ctx)));
        });

        app.MapPost("/api/internal/external-credentials/resolve", async (HttpContext ctx, ExternalCredentialService svc) =>
        {
            if (!IsInternalCallerAuthorized(ctx, internalSecret))
                return Results.Unauthorized();
            var body = await ReadJsonOrNull<ResolveExternalCredentialRequest>(ctx);
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });
            return Results.Ok(svc.ResolveForGateway(body.UserId, body.Provider, body.CredentialId));
        });
    }

    private static async Task<T?> ReadJsonOrNull<T>(HttpContext ctx) where T : class
    {
        try { return await ctx.Request.ReadFromJsonAsync<T>(); }
        catch (JsonException) { return null; }
    }

    private static bool IsInternalCallerAuthorized(HttpContext ctx, string expectedSecret)
    {
        var provided = ctx.Request.Headers["X-Internal-Secret"].FirstOrDefault() ?? string.Empty;
        if (string.IsNullOrEmpty(provided) || string.IsNullOrEmpty(expectedSecret))
            return false;
        var expectedBytes = Encoding.UTF8.GetBytes(expectedSecret);
        var actualBytes = Encoding.UTF8.GetBytes(provided);
        return expectedBytes.Length == actualBytes.Length &&
               CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
    }
}
