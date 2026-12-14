using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public sealed record CreateGatewayKeyRequest(string? Name, string? Scope);
public sealed record VerifyGatewayKeyRequest(string? Key);

public static class GatewayKeyEndpoints
{
    public static void MapGatewayKeyEndpoints(this WebApplication app, string internalSecret)
    {
        app.MapGet("/api/user/gateway-keys", (HttpContext ctx, AuthService auth, GatewayKeyService keys) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return Results.Ok(keys.ListForUser(caller.Id));
        });

        app.MapPost("/api/user/gateway-keys", async (HttpContext ctx, AuthService auth, GatewayKeyService keys) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            CreateGatewayKeyRequest? body = null;
            if (ctx.Request.HasJsonContentType())
            {
                try { body = await ctx.Request.ReadFromJsonAsync<CreateGatewayKeyRequest>(); }
                catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            }

            var res = keys.CreateForUser(caller, body?.Name, body?.Scope, GetClientIp(ctx));
            return ToResult(res);
        });

        app.MapDelete("/api/user/gateway-keys/{id:guid}", async (HttpContext ctx, Guid id, AuthService auth, GatewayKeyService keys) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var res = await keys.RevokeAsync(caller, id, GetClientIp(ctx));
            return ToResult(res);
        });

        app.MapPost("/api/internal/gateway-keys/verify", async (HttpContext ctx, GatewayKeyService keys) =>
        {
            if (!IsInternalCallerAuthorized(ctx, internalSecret))
                return Results.Unauthorized();

            VerifyGatewayKeyRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<VerifyGatewayKeyRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }

            var result = await keys.VerifyAsync(body?.Key);
            return Results.Ok(result);
        });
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
