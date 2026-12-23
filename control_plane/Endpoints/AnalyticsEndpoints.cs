using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class AnalyticsEndpoints
{
    public static void MapAnalyticsEndpoints(this WebApplication app, string internalSecret = "")
    {
        app.MapPost("/api/usage/record", async (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();

            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            RecordUsageRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<RecordUsageRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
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
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();

            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            RecordUsageRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<RecordUsageRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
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

    private static bool IsInternalAuthorized(HttpContext ctx, string expectedSecret)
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
