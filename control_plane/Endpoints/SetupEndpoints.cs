using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class SetupEndpoints
{
    public static void MapSetupEndpoints(this WebApplication app)
    {
        app.MapGet("/api/setup/status", (HttpContext ctx, SetupService setup) =>
        {
            ctx.Response.Headers["Cache-Control"] = "no-store";
            return Results.Ok(setup.GetStatus());
        });

        app.MapPost("/api/setup/initialize", async (HttpContext ctx, SetupService setup) =>
        {
            ctx.Response.Headers["Cache-Control"] = "no-store";
            SetupInitializeRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<SetupInitializeRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid JSON payload." });
            }

            if (body is null)
                return Results.BadRequest(new { error = "Request body is required." });

            var res = setup.Initialize(body, GetClientIp(ctx));
            return ToResult(res);
        });
    }
}
