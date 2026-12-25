using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class AdminEndpoints
{
    public static void MapAdminEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/users", (HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(admin.GetUsers(caller));
        });

        app.MapPost("/api/admin/users", async (HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<CreateUserRequest>();
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            return ToResult(admin.CreateUser(caller, body.Email, body.Password, body.Name, body.Role, body.CloudAccess, body.TokenLimit, GetClientIp(ctx)));
        });

        app.MapPatch("/api/admin/users/{id}", async (string id, HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            JsonElement body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<JsonElement>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            if (body.ValueKind != JsonValueKind.Object)
                return Results.BadRequest(new { error = "Invalid payload." });

            bool? activeAccount = body.TryGetProperty("activeAccount", out var aaEl) && aaEl.ValueKind is JsonValueKind.True or JsonValueKind.False
                ? aaEl.GetBoolean()
                : null;
            string? role = body.TryGetProperty("role", out var roleEl) && roleEl.ValueKind == JsonValueKind.String
                ? roleEl.GetString()
                : null;
            bool? cloudAccess = body.TryGetProperty("cloudAccess", out var caEl) && caEl.ValueKind is JsonValueKind.True or JsonValueKind.False
                ? caEl.GetBoolean()
                : null;

            long? tokenLimit = null;
            var clearTokenLimit = body.TryGetProperty("clearTokenLimit", out var ctlEl) && ctlEl.ValueKind == JsonValueKind.True;
            if (body.TryGetProperty("tokenLimit", out var tlEl))
            {
                if (tlEl.ValueKind == JsonValueKind.Null)
                {
                    clearTokenLimit = true;
                }
                else if (tlEl.ValueKind == JsonValueKind.Number && tlEl.TryGetInt64(out var parsedLimit))
                {
                    tokenLimit = parsedLimit;
                }
                else if (tlEl.ValueKind != JsonValueKind.Undefined)
                {
                    return Results.BadRequest(new { error = "tokenLimit must be an integer or null." });
                }
            }

            string? name = body.TryGetProperty("name", out var nameEl) && nameEl.ValueKind == JsonValueKind.String
                ? nameEl.GetString()
                : null;
            string? email = body.TryGetProperty("email", out var emailEl) && emailEl.ValueKind == JsonValueKind.String
                ? emailEl.GetString()
                : null;
            string? password = body.TryGetProperty("password", out var pwdEl) && pwdEl.ValueKind == JsonValueKind.String
                ? pwdEl.GetString()
                : null;

            return ToResult(await admin.PatchUserAsync(
                caller, id, activeAccount, role, cloudAccess, tokenLimit, name, email, password, GetClientIp(ctx), clearTokenLimit, ctx.RequestAborted));
        });

        app.MapDelete("/api/admin/users/{id}", (string id, HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(admin.DeleteUser(caller, id, GetClientIp(ctx)));
        });

        app.MapPut("/api/admin/users/{id}/quota", async (string id, HttpContext ctx, AuthService auth, QuotaService quota) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            AdminQuotaRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<AdminQuotaRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            var idempotencyKey = ctx.Request.Headers["Idempotency-Key"].FirstOrDefault();
            var referenceId = !string.IsNullOrWhiteSpace(idempotencyKey)
                ? idempotencyKey.Trim()
                : body?.ReferenceId;
            return ToResult(quota.AdjustUserQuota(
                caller,
                id,
                body?.DeltaTokens,
                body?.TokenLimit,
                body?.ClearTokenLimit ?? false,
                body?.ResetUsed ?? false,
                body?.Reason,
                referenceId,
                GetClientIp(ctx)));
        });

        app.MapGet("/api/admin/models/policy", (HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return ToResult(admin.GetPolicy(caller));
        });

        app.MapPut("/api/admin/models/policy", async (HttpContext ctx, AuthService auth, AdminService admin, RedisCacheService redis) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<ModelsPolicy>();
            var result = admin.UpdatePolicy(caller, body, GetClientIp(ctx));
            if (result.StatusCode == 200)
            {
                await redis.DeleteAsync("models:policy");
            }
            return ToResult(result);
        });

        app.MapPatch("/api/admin/models/policy/toggle", async (
            HttpContext ctx,
            AuthService auth,
            AdminService admin,
            RedisCacheService redis) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            ToggleModelPolicyRequest? body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<ToggleModelPolicyRequest>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid payload." });
            }
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            var result = admin.TogglePolicy(caller, body.ModelId, body.Scope, body.Enabled, body.UserId, GetClientIp(ctx));
            if (result.StatusCode == 200)
            {
                await redis.DeleteAsync("models:policy");
            }
            return ToResult(result);
        });

        app.MapGet("/api/admin/cloud/policy", (HttpContext ctx, AuthService auth, ICloudPolicyRepository cloudPolicies) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            return Results.Ok(cloudPolicies.Get());
        });

        app.MapPut("/api/admin/cloud/policy", async (
            HttpContext ctx,
            AuthService auth,
            ICloudPolicyRepository cloudPolicies,
            IAuditRepository audit) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var body = await ctx.Request.ReadFromJsonAsync<CloudPolicy>();
            if (body is null) return Results.BadRequest(new { error = "Invalid cloud policy payload." });

            var normalizedHosts = (body.AllowedRemoteHosts ?? new List<string>())
                .Select(h => h.Trim().ToLowerInvariant())
                .Where(h => h.Length > 0)
                .Distinct()
                .ToList();

            var saved = new CloudPolicy(body.AllowDockerCompose, normalizedHosts);
            cloudPolicies.Save(saved);
            audit.Append(new AuditEntry
            {
                Id = $"aud_{Guid.NewGuid():N}"[..16],
                Timestamp = DateTimeOffset.UtcNow,
                Action = "admin.cloud_policy.update",
                ActorId = caller.Id,
                IpAddress = GetClientIp(ctx),
                Success = true,
                Detail = $"dockerCompose={saved.AllowDockerCompose}, hosts={saved.AllowedRemoteHosts.Count}"
            });
            return Results.Ok(saved);
        });

        app.MapGet("/api/admin/hf/search", async (HttpContext ctx, AuthService auth, IHttpClientFactory httpFactory, ILoggerFactory loggerFactory) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Forbid();

            var q = ctx.Request.Query["q"].FirstOrDefault()?.Trim() ?? "";
            if (string.IsNullOrWhiteSpace(q))
                return Results.BadRequest(new { error = "Query parameter 'q' is required." });

            try
            {
                var client = httpFactory.CreateClient();
                client.Timeout = TimeSpan.FromSeconds(10);
                var url = $"https://huggingface.co/api/models?search={Uri.EscapeDataString(q)}&limit=10";
                using var resp = await client.GetAsync(url);
                resp.EnsureSuccessStatusCode();
                var json = await resp.Content.ReadAsStringAsync();
                using var doc = JsonDocument.Parse(json);

                var results = new List<object>();
                foreach (var item in doc.RootElement.EnumerateArray())
                {
                    var id = item.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? "" : "";
                    var downloads = item.TryGetProperty("downloads", out var dlEl) ? dlEl.GetInt64() : 0;
                    var likes = item.TryGetProperty("likes", out var lkEl) ? lkEl.GetInt64() : 0;
                    var tags = item.TryGetProperty("tags", out var tgEl) && tgEl.ValueKind == JsonValueKind.Array
                        ? tgEl.EnumerateArray().Select(t => t.GetString() ?? "").Where(s => s.Length > 0).Take(8).ToList()
                        : new List<string>();

                    results.Add(new
                    {
                        id,
                        downloads,
                        likes,
                        tags,
                        recommendedQuantizations = new[] { "Q4_K_M", "Q5_K_M", "Q8_0" }
                    });
                }

                return Results.Ok(new { query = q, results });
            }
            catch (Exception ex)
            {
                loggerFactory.CreateLogger("AdminEndpoints").LogWarning(ex, "HuggingFace search failed for query {Query}", q);
                return Results.Json(new { error = "HuggingFace search failed." }, statusCode: 502);
            }
        });
    }
}
