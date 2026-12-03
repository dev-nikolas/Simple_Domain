using ControlPlane.Application;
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

        app.MapPost("/api/auth/login", async (HttpContext ctx, AuthService auth) =>
        {
            var body = await ctx.Request.ReadFromJsonAsync<LoginRequest>();
            return ToResult(auth.Login(body?.Email, body?.Password, GetClientIp(ctx)));
        });

        app.MapGet("/api/auth/me", (HttpContext ctx, AuthService auth) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(auth.GetMe(caller));
        });
    }
}
