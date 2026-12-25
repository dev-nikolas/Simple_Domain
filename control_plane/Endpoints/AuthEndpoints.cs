using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Infrastructure.Redis;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this WebApplication app)
    {
        app.MapPost("/api/auth/register", async (HttpContext ctx, AuthService auth) =>
        {
            var body = await ctx.Request.ReadFromJsonAsync<RegisterRequest>();
            var res = auth.Register(body?.Email, body?.Password, body?.Name, GetClientIp(ctx));
            return res.StatusCode == 201
                ? Results.Created("/api/admin/users", res.Body)
                : ToResult(res);
        });

        app.MapPost("/api/auth/verify-email", async (HttpContext ctx, AuthService auth) =>
        {
            string? token = null;
            if (ctx.Request.HasJsonContentType())
            {
                try
                {
                    var body = await ctx.Request.ReadFromJsonAsync<VerifyEmailRequest>();
                    token = body?.Token ?? body?.VerificationToken;
                }
                catch (JsonException)
                {
                    return Results.BadRequest(new { error = "Invalid payload." });
                }
            }
            token ??= ctx.Request.Query["token"].FirstOrDefault();
            return ToResult(auth.VerifyEmail(token, GetClientIp(ctx)));
        });

        app.MapPost("/api/auth/login", async (HttpContext ctx, AuthService auth) =>
        {
            var body = await ctx.Request.ReadFromJsonAsync<LoginRequest>();
            return ToResult(await auth.LoginAsync(body?.Email, body?.Password, GetClientIp(ctx)));
        });

        app.MapGet("/api/auth/me", async (HttpContext ctx, AuthService auth) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(await auth.GetMeAsync(caller, ctx.RequestAborted));
        });

        app.MapPost("/api/auth/change-password", async (HttpContext ctx, AuthService auth) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var body = await ctx.Request.ReadFromJsonAsync<ChangePasswordRequest>();
            return ToResult(await auth.ChangePasswordAsync(caller, body?.CurrentPassword, body?.NewPassword, GetClientIp(ctx), ctx.RequestAborted));
        });

        app.MapPost("/api/auth/logout-all", async (HttpContext ctx, AuthService auth) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(await auth.LogoutAllDevicesAsync(caller, GetClientIp(ctx)));
        });

        app.MapPost("/api/auth/ws-ticket", async (HttpContext ctx, AuthService auth, RedisCacheService redis) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var ticket = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
            var payloadJson = JsonSerializer.Serialize(
                new WsTicketPayload(caller.Id, caller.Role),
                new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase });
            await redis.SetStringAsync($"ws:ticket:{ticket}", payloadJson, TimeSpan.FromSeconds(30));

            return Results.Ok(new { ticket, expiresInSec = 30 });
        });
    }
}
