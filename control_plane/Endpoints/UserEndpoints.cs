using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using Npgsql;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class UserEndpoints
{
    public static void MapUserEndpoints(this WebApplication app, string billingWebhookSecret)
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
        // Read-only (no SaveAll, no token/usage writes beyond quota period ensure which is authoritative).
        app.MapGet("/api/internal/chat-preflight", (
            HttpContext ctx,
            AuthService auth,
            IUserConfigRepository configs,
            IModelPolicyRepository policies,
            QuotaService quota) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!caller.ActiveAccount && !AdminService.IsAdmin(caller))
                return Results.Json(new { error = "Account is inactive." }, statusCode: 403);

            var maxTokensRaw = ctx.Request.Query["maxTokens"].FirstOrDefault();
            var requestedMaxTokens = int.TryParse(maxTokensRaw, out var parsedMaxTokens) ? parsedMaxTokens : 512;

            var cfg = configs.GetByUserId(caller.Id) ?? new UserConfig
            {
                UserId = caller.Id,
                EnableRelicAgent = true,
                SystemPrompt = string.Empty,
                MaxTokens = 1024
            };

            var policy = policies.Get();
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

            var quotaResult = quota.CheckAndCapQuota(caller, requestedMaxTokens);

            return Results.Ok(new
            {
                ok = quotaResult.StatusCode == 200,
                user = new
                {
                    id = caller.Id,
                    role = caller.Role,
                    plan = caller.Plan,
                    activeAccount = caller.ActiveAccount
                },
                config = ToUserConfigResponse(cfg, caller.Id),
                models,
                quota = quotaResult.Body,
                quotaStatusCode = quotaResult.StatusCode
            });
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
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            var body = await ctx.Request.ReadFromJsonAsync<QuotaConsumeRequest>();
            return ToResult(quota.ConsumeTokensAtomic(caller, body?.TotalTokens ?? 0));
        });

        app.MapPost("/api/webhooks/billing", async (HttpContext ctx, QuotaService quota) =>
        {
            using var reader = new StreamReader(ctx.Request.Body);
            var rawBody = await reader.ReadToEndAsync();
            var sig = ctx.Request.Headers["X-Webhook-Signature"].FirstOrDefault();
            return ToResult(quota.ProcessBillingWebhook(rawBody, sig, billingWebhookSecret));
        });

        app.MapGet("/api/plans", () => Results.Ok(new
        {
            cloudBillingEnabled = Environment.GetEnvironmentVariable("ENABLE_CLOUD_BILLING") == "true",
            plans = new object[]
            {
                new { id = "pro", name = "Pro", priceMonthly = 19, tokenLimit = 500_000, features = new[] { "500k tokens", "Priority models" } },
                new { id = "enterprise", name = "Enterprise", priceMonthly = 79, tokenLimit = 5_000_000, features = new[] { "5M tokens", "RBAC", "MCP" } }
            }
        }));

        app.MapGet("/api/releases/latest", () => Results.Ok(new
        {
            tag = "v1.0.0-desktop",
            windowsUrl = "/downloads/RELIC-Desktop-v1.0.0-win64.exe",
            linuxUrl = "/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage"
        }));

        app.MapPost("/api/billing/upgrade", async (HttpContext ctx, AuthService auth) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<UpgradePlanRequest>();
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            return ToResult(auth.UpgradePlan(caller, body.Plan ?? body.PlanId, GetClientIp(ctx)));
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
