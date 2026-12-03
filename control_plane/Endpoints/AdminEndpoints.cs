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

            return ToResult(admin.CreateUser(caller, body.Email, body.Password, body.Name, body.Role, body.Plan, GetClientIp(ctx)));
        });

        app.MapPatch("/api/admin/users/{id}", async (string id, HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<PatchUserRequest>();
            if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

            return ToResult(admin.PatchUser(caller, id, body.ActiveAccount, body.Role, body.Plan, body.Name, body.Email, body.Password, GetClientIp(ctx)));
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
                body?.CustomQuotaLimit,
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

        app.MapPut("/api/admin/models/policy", async (HttpContext ctx, AuthService auth, AdminService admin) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<ModelsPolicy>();
            return ToResult(admin.UpdatePolicy(caller, body, GetClientIp(ctx)));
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

            var validPlans = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "none", "pro", "enterprise" };
            var normalizedPlans = (body.AllowedPlans ?? new List<string>())
                .Select(p => p.Trim().ToLowerInvariant())
                .Where(p => validPlans.Contains(p))
                .Distinct()
                .ToList();
            var normalizedHosts = (body.AllowedRemoteHosts ?? new List<string>())
                .Select(h => h.Trim().ToLowerInvariant())
                .Where(h => h.Length > 0)
                .Distinct()
                .ToList();

            var saved = new CloudPolicy(normalizedPlans, body.AllowDockerCompose, normalizedHosts);
            cloudPolicies.Save(saved);
            audit.Append(new AuditEntry
            {
                Id = $"aud_{Guid.NewGuid():N}"[..16],
                Timestamp = DateTimeOffset.UtcNow,
                Action = "admin.cloud_policy.update",
                ActorId = caller.Id,
                IpAddress = GetClientIp(ctx),
                Success = true,
                Detail = $"plans={string.Join(",", saved.AllowedPlans)}, dockerCompose={saved.AllowDockerCompose}, hosts={saved.AllowedRemoteHosts.Count}"
            });
            return Results.Ok(saved);
        });

        app.MapGet("/api/admin/hf/search", async (HttpContext ctx, AuthService auth, IHttpClientFactory httpFactory) =>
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
                return Results.Json(new { error = "HuggingFace search failed.", detail = ex.Message }, statusCode: 502);
            }
        });
    }
}
