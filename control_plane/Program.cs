using System.Collections.Concurrent;
using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

var port = Environment.GetEnvironmentVariable("PORT") ?? "4100";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader());
});

builder.Services.AddHttpClient();

var dataDir = Path.Combine(builder.Environment.ContentRootPath, "data");
var hmacSecret = Environment.GetEnvironmentVariable("CONTROL_PLANE_SECRET")
    ?? "relic-control-plane-dev-secret-key-change-me";

builder.Services.AddSingleton<JsonStorage>();
builder.Services.AddSingleton<IPasswordHasher, Pbkdf2PasswordHasher>();
builder.Services.AddSingleton<ITokenService>(_ => new HmacTokenService(hmacSecret));
builder.Services.AddSingleton<IUserRepository>(sp =>
    new JsonUserRepository(dataDir, sp.GetRequiredService<JsonStorage>(), sp.GetRequiredService<IPasswordHasher>()));
builder.Services.AddSingleton<IModelPolicyRepository>(sp =>
    new JsonModelPolicyRepository(dataDir, sp.GetRequiredService<JsonStorage>()));
builder.Services.AddSingleton<IUsageRepository>(sp =>
    new JsonUsageRepository(dataDir, sp.GetRequiredService<JsonStorage>()));
builder.Services.AddSingleton<IAuditRepository>(sp =>
    new JsonAuditRepository(dataDir, sp.GetRequiredService<JsonStorage>()));

builder.Services.AddSingleton<AuthService>();
builder.Services.AddSingleton<AdminService>();
builder.Services.AddSingleton<ModelsService>();
builder.Services.AddSingleton<AnalyticsService>();
builder.Services.AddSingleton(sp => new QuotaService(dataDir, sp.GetRequiredService<JsonStorage>()));

var app = builder.Build();
app.UseCors();

// ISO/OWASP security headers + OPTIONS preflight
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["X-Frame-Options"] = "DENY";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    if (ctx.Request.Path.StartsWithSegments("/api/auth"))
    {
        ctx.Response.Headers["Cache-Control"] = "no-store";
    }

    if (HttpMethods.IsOptions(ctx.Request.Method))
    {
        ctx.Response.StatusCode = StatusCodes.Status204NoContent;
        return;
    }

    await next();
});

var loginRateLimits = new ConcurrentDictionary<string, (int Count, DateTimeOffset WindowStart)>();
const int maxLoginAttemptsPerMinute = 20;

static string GetClientIp(HttpContext ctx) =>
    ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

static IResult ToResult(ServiceResult res) =>
    Results.Json(res.Body, statusCode: res.StatusCode);

User? Authenticate(HttpContext ctx, AuthService auth) =>
    auth.AuthenticateToken(ctx.Request.Headers.Authorization.FirstOrDefault());

// POST /api/auth/register
app.MapPost("/api/auth/register", async (HttpContext ctx, AuthService auth) =>
{
    var body = await ctx.Request.ReadFromJsonAsync<RegisterRequest>();
    var res = auth.Register(body?.Email, body?.Password, body?.Name, GetClientIp(ctx));
    return res.StatusCode == 201
        ? Results.Created("/api/admin/users", res.Body)
        : ToResult(res);
});

// POST /api/auth/login
app.MapPost("/api/auth/login", async (HttpContext ctx, AuthService auth) =>
{
    var ip = GetClientIp(ctx);
    var now = DateTimeOffset.UtcNow;
    var entry = loginRateLimits.AddOrUpdate(
        ip,
        _ => (1, now),
        (_, prev) => (now - prev.WindowStart).TotalMinutes >= 1 ? (1, now) : (prev.Count + 1, prev.WindowStart));

    if (entry.Count > maxLoginAttemptsPerMinute)
        return Results.Json(new { error = "Too many login attempts. Please try again later." }, statusCode: 429);

    var body = await ctx.Request.ReadFromJsonAsync<LoginRequest>();
    return ToResult(auth.Login(body?.Email, body?.Password, ip));
});

// GET /api/auth/me
app.MapGet("/api/auth/me", (HttpContext ctx, AuthService auth) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(auth.GetMe(caller));
});

// GET /api/admin/users
app.MapGet("/api/admin/users", (HttpContext ctx, AuthService auth, AdminService admin) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(admin.GetUsers(caller));
});

// POST /api/admin/users
app.MapPost("/api/admin/users", async (HttpContext ctx, AuthService auth, AdminService admin) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();

    var body = await ctx.Request.ReadFromJsonAsync<CreateUserRequest>();
    if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

    return ToResult(admin.CreateUser(caller, body.Email, body.Password, body.Name, body.Role, body.Plan, GetClientIp(ctx)));
});

// PATCH /api/admin/users/{id}
app.MapPatch("/api/admin/users/{id}", async (string id, HttpContext ctx, AuthService auth, AdminService admin) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();

    var body = await ctx.Request.ReadFromJsonAsync<PatchUserRequest>();
    if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

    return ToResult(admin.PatchUser(caller, id, body.ActiveAccount, body.Role, body.Plan, body.Name, body.Email, body.Password, GetClientIp(ctx)));
});

// DELETE /api/admin/users/{id}
app.MapDelete("/api/admin/users/{id}", (string id, HttpContext ctx, AuthService auth, AdminService admin) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(admin.DeleteUser(caller, id, GetClientIp(ctx)));
});

// GET /api/admin/models/policy
app.MapGet("/api/admin/models/policy", (HttpContext ctx, AuthService auth, AdminService admin) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(admin.GetPolicy(caller));
});

// PUT /api/admin/models/policy
app.MapPut("/api/admin/models/policy", async (HttpContext ctx, AuthService auth, AdminService admin) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();

    var body = await ctx.Request.ReadFromJsonAsync<ModelsPolicy>();
    return ToResult(admin.UpdatePolicy(caller, body, GetClientIp(ctx)));
});

var cloudPolicyPath = Path.Combine(dataDir, "cloud_policy.json");
static CloudPolicy DefaultCloudPolicy() => new(
    new List<string> { "pro", "enterprise" },
    true,
    new List<string>());

// GET /api/admin/cloud/policy
app.MapGet("/api/admin/cloud/policy", (HttpContext ctx, AuthService auth, JsonStorage storage) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();

    var policy = storage.ReadOrDefault(cloudPolicyPath, DefaultCloudPolicy);
    return Results.Ok(policy);
});

// PUT /api/admin/cloud/policy
app.MapPut("/api/admin/cloud/policy", async (HttpContext ctx, AuthService auth, JsonStorage storage, IAuditRepository audit) =>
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
    storage.WriteAtomic(cloudPolicyPath, saved);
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

// GET /api/admin/hf/search?q=...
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

// GET /api/models/available
app.MapGet("/api/models/available", (HttpContext ctx, AuthService auth, ModelsService models) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(models.GetAvailable(caller));
});

// POST /api/usage/record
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
        body.TokPerSec);

    return res.StatusCode == 201
        ? Results.Created("/api/usage", res.Body)
        : ToResult(res);
});

// GET /api/analytics/summary
app.MapGet("/api/analytics/summary", (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(analytics.GetSummary(caller));
});

// GET /api/user/analytics/me (acotado estrictamente al token del usuario)
app.MapGet("/api/user/analytics/me", (HttpContext ctx, AuthService auth, AnalyticsService analytics) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(analytics.GetUserAnalyticsMe(caller));
});

// GET /api/models/published (modelos publicados explícitamente por el admin)
app.MapGet("/api/models/published", (HttpContext ctx, AuthService auth, IModelPolicyRepository policies) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    var policy = policies.Get();
    return Results.Ok(new { enabledModels = policy.EnabledModels ?? new List<string>() });
});

// GET /api/user/subscription/me
app.MapGet("/api/user/subscription/me", (HttpContext ctx, AuthService auth, QuotaService quota) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    return ToResult(quota.GetSubscriptionMe(caller));
});

// POST /api/user/quota/check
app.MapPost("/api/user/quota/check", async (HttpContext ctx, AuthService auth, QuotaService quota) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    var body = await ctx.Request.ReadFromJsonAsync<QuotaCheckRequest>();
    return ToResult(quota.CheckAndCapQuota(caller, body?.MaxTokens ?? 512));
});

// POST /api/user/quota/consume
app.MapPost("/api/user/quota/consume", async (HttpContext ctx, AuthService auth, QuotaService quota) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    var body = await ctx.Request.ReadFromJsonAsync<QuotaConsumeRequest>();
    return ToResult(quota.ConsumeTokensAtomic(caller, body?.TotalTokens ?? 0));
});

// PUT /api/admin/users/{id}/quota
app.MapPut("/api/admin/users/{id}/quota", async (string id, HttpContext ctx, AuthService auth, QuotaService quota) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();
    var body = await ctx.Request.ReadFromJsonAsync<AdminQuotaRequest>();
    return ToResult(quota.AdjustUserQuota(caller, id, body?.CustomQuotaLimit, body?.ResetUsed ?? false));
});

// POST /api/webhooks/billing (firma HMAC verificada + idempotente, sin datos de tarjeta)
var billingWebhookSecret = Environment.GetEnvironmentVariable("BILLING_WEBHOOK_SECRET") ?? hmacSecret;
app.MapPost("/api/webhooks/billing", async (HttpContext ctx, QuotaService quota) =>
{
    using var reader = new StreamReader(ctx.Request.Body);
    var rawBody = await reader.ReadToEndAsync();
    var sig = ctx.Request.Headers["X-Webhook-Signature"].FirstOrDefault();
    return ToResult(quota.ProcessBillingWebhook(rawBody, sig, billingWebhookSecret));
});

// GET /api/plans
app.MapGet("/api/plans", () => Results.Ok(new
{
    plans = new object[]
    {
        new { id = "pro", name = "Pro", priceMonthly = 19, tokenLimit = 500_000, features = new[] { "500k tokens", "Priority models" } },
        new { id = "enterprise", name = "Enterprise", priceMonthly = 79, tokenLimit = -1, features = new[] { "Unlimited tokens", "RBAC", "MCP" } }
    }
}));

// GET /api/releases/latest
app.MapGet("/api/releases/latest", () => Results.Ok(new
{
    tag = "v1.0.0-desktop",
    windowsUrl = "/downloads/RELIC-Desktop-v1.0.0-win64.exe",
    linuxUrl = "/downloads/RELIC-Desktop-v1.0.0-x86_64.AppImage"
}));

// POST /api/billing/upgrade
app.MapPost("/api/billing/upgrade", async (HttpContext ctx, AuthService auth) =>
{
    var caller = Authenticate(ctx, auth);
    if (caller is null) return Results.Unauthorized();

    var body = await ctx.Request.ReadFromJsonAsync<UpgradePlanRequest>();
    if (body is null) return Results.BadRequest(new { error = "Invalid payload." });

    return ToResult(auth.UpgradePlan(caller, body.Plan ?? body.PlanId, GetClientIp(ctx)));
});

app.Run();

record RegisterRequest(string Email, string Password, string? Name);
record LoginRequest(string Email, string Password);
record CreateUserRequest(string Email, string Password, string? Name, string? Role, string? Plan);
record PatchUserRequest(bool? ActiveAccount, string? Role, string? Plan, string? Name, string? Email, string? Password);
record UpgradePlanRequest(string? Plan, string? PlanId);
record RecordUsageRequest(string? UserId, string ModelId, long PromptTokens, long CompletionTokens, double LatencyMs, double TokPerSec);
record CloudPolicy(List<string> AllowedPlans, bool AllowDockerCompose, List<string> AllowedRemoteHosts);
record QuotaCheckRequest(int MaxTokens);
record QuotaConsumeRequest(long TotalTokens);
record AdminQuotaRequest(long? CustomQuotaLimit, bool? ResetUsed);
