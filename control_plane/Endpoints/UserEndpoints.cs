using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using Npgsql;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public sealed record QuotaSettleRequest(string? ReferenceId, long ActualTokens);

public static class UserEndpoints
{
    public static void MapUserEndpoints(this WebApplication app, string internalSecret = "")
    {
        app.MapGet("/api/models/available", (HttpContext ctx, AuthService auth, ModelsService models) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(models.GetAvailable(caller));
        });

        app.MapGet("/api/models/published", (HttpContext ctx, AuthService auth, IModelPolicyRepository policies) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var policy = policies.Get();
            return Results.Ok(new { enabledModels = policy.EnabledModels ?? new List<string>() });
        });

        app.MapGet("/api/user/analytics/me", (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(analytics.GetUserAnalyticsMe(caller));
        });

        app.MapGet("/api/user/config", (HttpContext ctx, AuthService auth, IUserConfigRepository configs) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var cfg = configs.GetByUserId(caller.Id) ?? new UserConfig
            {
                UserId = caller.Id,
                EnableRelicAgent = true,
                SystemPrompt = string.Empty,
                MaxTokens = 1024
            };
            return Results.Ok(ToUserConfigResponse(cfg, caller.Id));
        });

        // Internal fast preflight for gateway chat: config + effective models + quota decision in one RTT.
        // Protected by X-Internal-Secret + user bearer token. Optionally reserves quota atomically when reserve=true.
        app.MapGet("/api/internal/chat-preflight", async (
            HttpContext ctx,
            AuthService auth,
            IUserConfigRepository configs,
            IModelPolicyRepository policies,
            QuotaService quota) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();

            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!caller.ActiveAccount && !AdminService.IsAdmin(caller))
                return Results.Json(new { error = "Account is inactive." }, statusCode: 403);

            var maxTokensRaw = ctx.Request.Query["maxTokens"].FirstOrDefault();
            var requestedMaxTokens = int.TryParse(maxTokensRaw, out var parsedMaxTokens) ? Math.Max(1, parsedMaxTokens) : 512;
            var reserveParam = ctx.Request.Query["reserve"].FirstOrDefault();
            var shouldReserve = string.Equals(reserveParam, "true", StringComparison.OrdinalIgnoreCase)
                || string.Equals(reserveParam, "1", StringComparison.Ordinal);
            var referenceId = ctx.Request.Query["referenceId"].FirstOrDefault();

            var cfg = await configs.GetByUserIdAsync(caller.Id, ctx.RequestAborted) ?? new UserConfig
            {
                UserId = caller.Id,
                EnableRelicAgent = true,
                SystemPrompt = string.Empty,
                MaxTokens = 1024
            };

            var policy = await policies.GetAsync(ctx.RequestAborted);
            var enabledModels = policy.EnabledModels ?? new List<string>();
            object models;
            if (AdminService.IsAdmin(caller))
            {
                models = new
                {
                    enabledModels,
                    globalRecommended = policy.GlobalRecommended,
                    recommendedByUser = policy.RecommendedByUser
                };
            }
            else
            {
                var userRecs = policy.RecommendedByUser.TryGetValue(caller.Id, out var list)
                    ? list
                    : new List<string>();
                var recommended = policy.GlobalRecommended
                    .Concat(userRecs)
                    .Where(m => enabledModels.Contains(m))
                    .Distinct()
                    .ToList();
                models = new { enabledModels, recommended };
            }

            var quotaResult = shouldReserve
                ? await quota.ReserveTokensAtomicAsync(caller, requestedMaxTokens, referenceId, capToRemaining: true, ctx.RequestAborted)
                : await quota.CheckAndCapQuotaAsync(caller, requestedMaxTokens, ctx.RequestAborted);

            return Results.Ok(new
            {
                ok = quotaResult.StatusCode == 200,
                user = new
                {
                    id = caller.Id,
                    role = caller.Role,
                    cloudAccess = caller.CloudAccess,
                    tokenLimit = caller.TokenLimit,
                    activeAccount = caller.ActiveAccount
                },
                config = ToUserConfigResponse(cfg, caller.Id),
                models,
                quota = quotaResult.Body,
                quotaStatusCode = quotaResult.StatusCode
            });
        });

        app.MapPost("/api/internal/quota/settle", async (HttpContext ctx, AuthService auth, QuotaService quota) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();

            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            QuotaSettleRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<QuotaSettleRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            return ToResult(quota.SettleReservationAtomic(caller, body.ReferenceId, body.ActualTokens));
        });

        app.MapPut("/api/user/config", async (HttpContext ctx, AuthService auth, IUserConfigRepository configs) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            UpdateUserConfigRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<UpdateUserConfigRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            var current = configs.GetByUserId(caller.Id) ?? new UserConfig { UserId = caller.Id };
            var clampedMaxTokens = Math.Clamp(body.MaxTokens ?? current.MaxTokens, 64, 32768);
            var allowedPaths = body.AllowedPaths is not null
                ? SanitizeAllowedPaths(body.AllowedPaths, caller)
                : (current.AllowedPaths ?? new List<string>());

            var updated = new UserConfig
            {
                UserId = caller.Id,
                EnableRelicAgent = body.EnableRelicAgent ?? current.EnableRelicAgent,
                SystemPrompt = body.SystemPrompt ?? current.SystemPrompt,
                MaxTokens = clampedMaxTokens,
                AllowedPaths = allowedPaths,
                UpdatedAt = DateTimeOffset.UtcNow
            };

            configs.Upsert(updated);
            return Results.Ok(ToUserConfigResponse(updated, caller.Id));
        });

        app.MapGet("/api/user/subscription/me", (HttpContext ctx, AuthService auth, QuotaService quota) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(quota.GetSubscriptionMe(caller));
        });

        app.MapPost("/api/user/quota/check", async (HttpContext ctx, AuthService auth, QuotaService quota) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var body = await ctx.Request.ReadFromJsonAsync<QuotaCheckRequest>();
            return ToResult(quota.CheckAndCapQuota(caller, body?.MaxTokens ?? 512));
        });

        app.MapPost("/api/user/quota/consume", async (HttpContext ctx, AuthService auth, QuotaService quota) =>
        {
            if (!IsInternalAuthorized(ctx, internalSecret)) return Results.Unauthorized();

            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            QuotaConsumeRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<QuotaConsumeRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            return ToResult(quota.ConsumeTokensAtomic(caller, body.TotalTokens));
        });

        app.MapGet("/api/users/me", (HttpContext ctx, AuthService auth, QuotaService quota) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return Results.Ok(new
            {
                user = AuthService.PublicUser(caller),
                subscription = quota.GetSubscriptionMe(caller).Body
            });
        });

        app.MapPut("/api/users/me", async (HttpContext ctx, AuthService auth, UserProfileService profiles) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            UpdateProfileRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<UpdateProfileRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            return ToResult(await profiles.UpdateProfileAsync(caller, body.Name, body.Language, body.AvatarUrl, GetClientIp(ctx)));
        });

        app.MapGet("/api/users/me/export", async (
            HttpContext ctx,
            AuthService auth,
            UserProfileService profiles,
            NpgsqlDataSource pg,
            QuotaService quota,
            IUserConfigRepository configs) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(await profiles.ExportMyDataAsync(caller, pg, quota, configs));
        });

        app.MapDelete("/api/users/me", async (
            HttpContext ctx,
            AuthService auth,
            UserProfileService profiles,
            NpgsqlDataSource pg,
            RedisCacheService redis) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            DeleteAccountRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<DeleteAccountRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Password is required." });
            }
            if (body is null) return Results.BadRequest(new { error = "Password is required." });

            return ToResult(await profiles.DeleteMyAccountAsync(caller, body.Password, pg, redis, GetClientIp(ctx)));
        });
    }

    private static object ToUserConfigResponse(UserConfig cfg, string userId) => new
    {
        userId = cfg.UserId,
        enableRelicAgent = cfg.EnableRelicAgent,
        systemPrompt = cfg.SystemPrompt,
        maxTokens = cfg.MaxTokens,
        allowedPaths = cfg.AllowedPaths ?? new List<string>(),
        sandboxRoot = $"/app/workspaces/{userId}",
        updatedAt = cfg.UpdatedAt
    };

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

    private static List<string> SanitizeAllowedPaths(IEnumerable<string> rawPaths, User caller)
    {
        var sandboxRoot = $"/app/workspaces/{caller.Id}";
        var isAdmin = string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase);

        return rawPaths
            .Where(p => !string.IsNullOrWhiteSpace(p))
            .Select(p => p.Trim())
            .Where(p => !p.Contains("..", StringComparison.Ordinal))
            .Where(p => isAdmin || p == sandboxRoot || p.StartsWith(sandboxRoot + "/", StringComparison.Ordinal))
            .Distinct(StringComparer.Ordinal)
            .Take(20)
            .ToList();
    }
}
