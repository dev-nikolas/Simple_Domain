using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class AnalyticsEndpoints
{
    public static void MapAnalyticsEndpoints(this WebApplication app)
    {
        app.MapPost("/api/usage/record", async (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<RecordUsageRequest>();
            if (body is null) return Results.BadRequest(new { error = "modelId is required." });

            var res = analytics.RecordUsage(
                caller,
                body.UserId,
                body.ModelId,
                body.PromptTokens,
                body.CompletionTokens,
                body.LatencyMs,
                body.TokPerSec,
                body.Origin,
                body.Provider);

            return res.StatusCode == 201
                ? Results.Created("/api/usage", res.Body)
                : ToResult(res);
        });

        app.MapPost("/api/analytics/usage", async (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var body = await ctx.Request.ReadFromJsonAsync<RecordUsageRequest>();
            if (body is null) return Results.BadRequest(new { error = "modelId is required." });
            var res = analytics.RecordUsage(
                caller, body.UserId, body.ModelId, body.PromptTokens, body.CompletionTokens,
                body.LatencyMs, body.TokPerSec, body.Origin, body.Provider);
            return res.StatusCode == 201 ? Results.Created("/api/analytics/usage", res.Body) : ToResult(res);
        });

        app.MapGet("/api/analytics/summary", (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(analytics.GetSummary(caller));
        });
    }
}
