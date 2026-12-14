using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Endpoints;
using ControlPlane.Infrastructure;
using ControlPlane.Infrastructure.Docker;
using ControlPlane.Infrastructure.Postgres;
using ControlPlane.Infrastructure.Redis;
using ControlPlane.Infrastructure.Security;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

var port = Environment.GetEnvironmentVariable("PORT") ?? "4100";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 2 * 1024 * 1024;
    options.Limits.KeepAliveTimeout = TimeSpan.FromSeconds(30);
    options.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(15);
});

var allowedOriginsRaw = Environment.GetEnvironmentVariable("ALLOWED_ORIGINS");
var allowedOrigins = string.IsNullOrWhiteSpace(allowedOriginsRaw)
    ? Array.Empty<string>()
    : allowedOriginsRaw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        if (allowedOrigins.Length > 0)
            policy.WithOrigins(allowedOrigins).AllowAnyMethod().AllowAnyHeader();
        else
            policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader();
    });
});

builder.Services.AddHttpClient();

var hmacSecret = Environment.GetEnvironmentVariable("CONTROL_PLANE_SECRET")
    ?? "relic-control-plane-dev-secret-key-change-me";
var masterKey = Environment.GetEnvironmentVariable("CONTROL_PLANE_MASTER_KEY")
    ?? $"{hmacSecret}::master-v2";
var internalSecret = Environment.GetEnvironmentVariable("CONTROL_PLANE_INTERNAL_SECRET")
    ?? hmacSecret;
var postgresConn = builder.Configuration.GetConnectionString("Postgres")
    ?? Environment.GetEnvironmentVariable("ConnectionStrings__Postgres");

if (string.IsNullOrWhiteSpace(postgresConn))
{
    throw new InvalidOperationException(
        "ConnectionStrings__Postgres is required. JSON storage fallback has been removed.");
}

var redisUrl = Environment.GetEnvironmentVariable("REDIS_URL");
var pgDataSource = NpgsqlDataSource.Create(postgresConn);

builder.Services.AddSingleton(pgDataSource);
builder.Services.AddSingleton<IPasswordHasher, BcryptPasswordHasher>();
builder.Services.AddSingleton(_ => new AesGcmEncryptionService(hmacSecret, masterKey));
builder.Services.AddSingleton<HmacTokenService>(_ => new HmacTokenService(hmacSecret));
builder.Services.AddSingleton<ITokenService>(sp => sp.GetRequiredService<HmacTokenService>());
builder.Services.AddSingleton(_ => new RedisCacheService(redisUrl));

builder.Services.AddSingleton<IUserRepository>(sp =>
    new PostgresUserRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IModelPolicyRepository>(sp =>
    new PostgresModelPolicyRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<ICloudPolicyRepository>(sp =>
    new PostgresCloudPolicyRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IUsageRepository>(sp =>
    new PostgresUsageRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IAuditRepository>(sp =>
    new PostgresAuditRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IUserConfigRepository>(sp =>
    new PostgresUserConfigRepository(
        sp.GetRequiredService<NpgsqlDataSource>(),
        sp.GetRequiredService<AesGcmEncryptionService>()));
builder.Services.AddSingleton<IServerNodeRepository>(sp =>
    new PostgresServerNodeRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IQuotaStore>(sp =>
    new PostgresQuotaStore(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton(sp =>
    new PostgresSkillRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IInstanceSettingsRepository>(sp =>
    new PostgresInstanceSettingsRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IGatewayKeyRepository>(sp =>
    new PostgresGatewayKeyRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IExternalCredentialRepository>(sp =>
    new PostgresExternalCredentialRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<ICloudProviderRepository>(sp =>
    new PostgresCloudProviderRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IRbacPolicyRepository>(sp =>
    new PostgresRbacPolicyRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IInvitationRepository>(sp =>
    new PostgresInvitationRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IRunLedgerRepository>(sp =>
    new PostgresRunLedgerRepository(sp.GetRequiredService<NpgsqlDataSource>()));
builder.Services.AddSingleton<IWorkspacePolicyRepository>(sp =>
    new PostgresWorkspacePolicyRepository(sp.GetRequiredService<NpgsqlDataSource>()));

builder.Services.AddSingleton<AuthService>();
builder.Services.AddSingleton<SetupService>();
builder.Services.AddSingleton<GatewayKeyService>();
builder.Services.AddSingleton<ExternalCredentialService>();
builder.Services.AddSingleton<RbacService>();
builder.Services.AddSingleton<InvitationService>();
builder.Services.AddSingleton<AuditService>();
builder.Services.AddSingleton<RunLedgerService>();
builder.Services.AddSingleton<BackupService>();
builder.Services.AddSingleton<UserProfileService>();
builder.Services.AddSingleton<AdminService>();
builder.Services.AddSingleton<ModelsService>();
builder.Services.AddSingleton<AnalyticsService>();
builder.Services.AddSingleton<QuotaService>();
builder.Services.AddSingleton<DockerStatsService>();
builder.Services.AddHostedService(sp => new ServerMetricsCollector(
    sp.GetRequiredService<RedisCacheService>(),
    sp.GetRequiredService<IServerNodeRepository>(),
    sp.GetRequiredService<DockerStatsService>(),
    sp.GetRequiredService<ILogger<ServerMetricsCollector>>(),
    pgDataSource));

var app = builder.Build();

PostgresSchemaInitializer.Initialize(
    pgDataSource,
    app.Services.GetRequiredService<IPasswordHasher>());

var storedSettings = app.Services.GetRequiredService<IInstanceSettingsRepository>().Get();
if (storedSettings.Initialized && !string.IsNullOrWhiteSpace(storedSettings.JwtSecretEnc))
{
    var decryptedJwt = app.Services.GetRequiredService<AesGcmEncryptionService>().Decrypt(storedSettings.JwtSecretEnc);
    app.Services.GetRequiredService<HmacTokenService>().UpdateSecret(decryptedJwt);
}

app.UseCors();
app.UseWebSockets();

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

    ServerMetricsCollector.TrackRequestStart();
    try
    {
        await next();
    }
    finally
    {
        ServerMetricsCollector.TrackRequestEnd();
    }
});

// Resolve bearer auth once per request and gate flagged accounts that must change password.
// Endpoints read the cached user via EndpointHelpers.Authenticate(...) to avoid double HMAC/DB auth.
app.Use(async (ctx, next) =>
{
    var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault();
    if (!string.IsNullOrWhiteSpace(authHeader))
    {
        var auth = ctx.RequestServices.GetRequiredService<AuthService>();
        var user = auth.AuthenticateToken(authHeader);
        EndpointHelpers.SetAuthenticatedUser(ctx, user);

        var path = ctx.Request.Path.Value ?? string.Empty;
        var isExempt =
            path.Equals("/api/auth/change-password", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/auth/me", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/health", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/ready", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/servers/heartbeat", StringComparison.OrdinalIgnoreCase);

        if (!isExempt && user is { MustChangePassword: true })
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = "Password change required.",
                code = "PASSWORD_CHANGE_REQUIRED"
            });
            return;
        }
    }

    await next();
});

app.UseMiddleware<RedisRateLimiterMiddleware>();

app.MapAuthEndpoints();
app.MapSetupEndpoints();
app.MapGatewayKeyEndpoints(internalSecret);
app.MapExternalCredentialEndpoints(internalSecret);
app.MapCloudProviderEndpoints();
app.MapRbacEndpoints(internalSecret);
app.MapInvitationEndpoints();
app.MapAuditEndpoints();
app.MapRunLedgerEndpoints(internalSecret);
app.MapBackupEndpoints();
app.MapAdminEndpoints();
app.MapUserEndpoints();
app.MapAnalyticsEndpoints();
app.MapServersEndpoints(pgDataSource, hmacSecret);
app.MapSkillsEndpoints(hmacSecret);

app.Run();
