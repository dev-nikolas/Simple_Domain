using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Endpoints;
using ControlPlane.Infrastructure;
using ControlPlane.Infrastructure.Docker;
using ControlPlane.Infrastructure.Postgres;
using ControlPlane.Infrastructure.Redis;
using ControlPlane.Infrastructure.Security;
using Npgsql;
using StackExchange.Redis;

var builder = WebApplication.CreateBuilder(args);

var isDevelopment = builder.Environment.IsDevelopment();
if (!isDevelopment)
{
    builder.Logging.ClearProviders();
    builder.Logging.AddJsonConsole(options =>
    {
        options.IncludeScopes = true;
        options.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ";
        options.UseUtcTimestamp = true;
    });
}

static int ReadPositiveIntEnv(string name, int fallback)
{
    var raw = Environment.GetEnvironmentVariable(name);
    return int.TryParse(raw, out var parsed) && parsed > 0 ? parsed : fallback;
}

var maxConcurrentConnections = ReadPositiveIntEnv("CONTROL_PLANE_MAX_CONCURRENT_CONNECTIONS", 2048);
var maxConcurrentUpgradedConnections = ReadPositiveIntEnv("CONTROL_PLANE_MAX_CONCURRENT_UPGRADED_CONNECTIONS", 1024);
var maxConcurrentRequests = ReadPositiveIntEnv("CONTROL_PLANE_MAX_CONCURRENT_REQUESTS", 64);
var concurrencyQueueLimit = ReadPositiveIntEnv("CONTROL_PLANE_QUEUE_LIMIT", 64);
var internalMaxConcurrentRequests = ReadPositiveIntEnv("CONTROL_PLANE_INTERNAL_MAX_CONCURRENT_REQUESTS", 64);
var internalQueueLimit = ReadPositiveIntEnv("CONTROL_PLANE_INTERNAL_QUEUE_LIMIT", 64);

var port = Environment.GetEnvironmentVariable("PORT") ?? "4100";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 2 * 1024 * 1024;
    options.Limits.KeepAliveTimeout = TimeSpan.FromSeconds(30);
    options.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(15);
    options.Limits.MaxConcurrentConnections = maxConcurrentConnections;
    options.Limits.MaxConcurrentUpgradedConnections = maxConcurrentUpgradedConnections;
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
        else if (isDevelopment)
            policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader();
    });
});

builder.Services.AddHttpClient();

var startupSecretWarnings = new List<string>();

static string ResolveRequiredSecret(string envName, bool isDev, List<string> warnings)
{
    var raw = Environment.GetEnvironmentVariable(envName);
    if (!string.IsNullOrWhiteSpace(raw) && raw.Length >= 32)
        return raw;

    if (!isDev)
    {
        throw new InvalidOperationException(
            $"{envName} is required and must be at least 32 characters long in non-Development environments.");
    }

    warnings.Add(
        $"{envName} is missing or shorter than 32 characters; generated an ephemeral random Development secret.");
    return AesGcmEncryptionService.GenerateRandomSecretBase64Url(32);
}

var hmacSecret = ResolveRequiredSecret("CONTROL_PLANE_SECRET", isDevelopment, startupSecretWarnings);
var masterKey = ResolveRequiredSecret("CONTROL_PLANE_MASTER_KEY", isDevelopment, startupSecretWarnings);
var internalSecret = ResolveRequiredSecret("CONTROL_PLANE_INTERNAL_SECRET", isDevelopment, startupSecretWarnings);
var postgresConn = builder.Configuration.GetConnectionString("Postgres")
    ?? Environment.GetEnvironmentVariable("ConnectionStrings__Postgres");

if (string.IsNullOrWhiteSpace(postgresConn))
{
    throw new InvalidOperationException(
        "ConnectionStrings__Postgres is required. JSON storage fallback has been removed.");
}

var redisUrl = Environment.GetEnvironmentVariable("REDIS_URL");
var pgConnBuilder = new NpgsqlConnectionStringBuilder(postgresConn)
{
    MinPoolSize = 5,
    MaxPoolSize = 25,
    ConnectionIdleLifetime = 60,
    Timeout = 5,
    CommandTimeout = 10,
    KeepAlive = 30
};
var pgDataSource = NpgsqlDataSource.Create(pgConnBuilder.ConnectionString);

IConnectionMultiplexer? redisPubMux = null;
if (!string.IsNullOrWhiteSpace(redisUrl))
{
    try
    {
        var pubOpts = RedisOptionsParser.Parse(redisUrl.Trim());
        pubOpts.AbortOnConnectFail = false;
        pubOpts.ConnectTimeout = 3000;
        pubOpts.SyncTimeout = 3000;
        redisPubMux = ConnectionMultiplexer.Connect(pubOpts);
    }
    catch
    {
        redisPubMux = null;
    }
}

Func<string, Task>? publishRevocation = redisPubMux is null
    ? null
    : async userId =>
    {
        if (redisPubMux.IsConnected)
        {
            await redisPubMux.GetSubscriber().PublishAsync(RedisChannel.Literal("auth:revoked"), userId);
        }
    };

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

builder.Services.AddSingleton(sp => new AuthService(
    sp.GetRequiredService<IUserRepository>(),
    sp.GetRequiredService<IPasswordHasher>(),
    sp.GetRequiredService<ITokenService>(),
    sp.GetRequiredService<IAuditRepository>(),
    sp.GetRequiredService<RedisCacheService>(),
    sp.GetRequiredService<IInstanceSettingsRepository>(),
    publishRevocation));
builder.Services.AddSingleton<SetupService>();
builder.Services.AddSingleton<GatewayKeyService>();
builder.Services.AddSingleton<ExternalCredentialService>();
builder.Services.AddSingleton<RbacService>();
builder.Services.AddSingleton<InvitationService>();
builder.Services.AddSingleton<AuditService>();
builder.Services.AddSingleton<RunLedgerService>();
builder.Services.AddSingleton(sp => new BackupService(
    sp.GetRequiredService<IModelPolicyRepository>(),
    sp.GetRequiredService<ICloudPolicyRepository>(),
    sp.GetRequiredService<IWorkspacePolicyRepository>(),
    sp.GetRequiredService<IAuditRepository>(),
    sp.GetRequiredService<AesGcmEncryptionService>(),
    pgDataSource,
    sp.GetRequiredService<RedisCacheService>()));
builder.Services.AddSingleton<UserProfileService>();
builder.Services.AddSingleton(sp => new AdminService(
    sp.GetRequiredService<IUserRepository>(),
    sp.GetRequiredService<IModelPolicyRepository>(),
    sp.GetRequiredService<IAuditRepository>(),
    sp.GetRequiredService<IPasswordHasher>(),
    sp.GetRequiredService<RedisCacheService>(),
    publishRevocation));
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

if (redisPubMux is not null)
{
    app.Lifetime.ApplicationStopping.Register(() => redisPubMux.Dispose());
}

foreach (var warning in startupSecretWarnings)
{
    app.Logger.LogWarning("{Warning}", warning);
}

PostgresSchemaInitializer.Initialize(
    pgDataSource,
    app.Services.GetRequiredService<IPasswordHasher>());

var storedSettings = app.Services.GetRequiredService<IInstanceSettingsRepository>().Get();
if (storedSettings.Initialized && !string.IsNullOrWhiteSpace(storedSettings.JwtSecretEnc))
{
    var decryptedJwt = app.Services.GetRequiredService<AesGcmEncryptionService>().Decrypt(storedSettings.JwtSecretEnc);
    app.Services.GetRequiredService<HmacTokenService>().UpdateSecret(decryptedJwt);
}

var correlationIdRegex = new Regex("^[a-zA-Z0-9._-]{1,64}$", RegexOptions.Compiled);
app.Use(async (ctx, next) =>
{
    var incoming = ctx.Request.Headers["X-Correlation-Id"].FirstOrDefault()?.Trim();
    var correlationId = !string.IsNullOrEmpty(incoming) && correlationIdRegex.IsMatch(incoming)
        ? incoming
        : Guid.NewGuid().ToString("N");

    ctx.TraceIdentifier = correlationId;
    ctx.Response.Headers["X-Correlation-Id"] = correlationId;

    var logger = ctx.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("RequestPipeline");
    using (logger.BeginScope(new Dictionary<string, object> { ["correlationId"] = correlationId }))
    {
        await next();
    }
});

app.UseCors();
app.UseWebSockets();

// Security headers + OPTIONS preflight
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["X-Frame-Options"] = "DENY";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    ctx.Response.Headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    ctx.Response.Headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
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

var publicConcurrencyLimiter = new ConcurrencyLimiter(new ConcurrencyLimiterOptions
{
    PermitLimit = maxConcurrentRequests,
    QueueLimit = concurrencyQueueLimit,
    QueueProcessingOrder = QueueProcessingOrder.OldestFirst
});
var internalConcurrencyLimiter = new ConcurrencyLimiter(new ConcurrencyLimiterOptions
{
    PermitLimit = internalMaxConcurrentRequests,
    QueueLimit = internalQueueLimit,
    QueueProcessingOrder = QueueProcessingOrder.OldestFirst
});
var internalSecretBytes = Encoding.UTF8.GetBytes(internalSecret);

app.Lifetime.ApplicationStopping.Register(() =>
{
    publicConcurrencyLimiter.Dispose();
    internalConcurrencyLimiter.Dispose();
});

// Bounded admission control before auth/DB work to prevent memory/thread spikes under bursts.
// Health probes and long-lived WebSocket upgrades are exempt; valid X-Internal-Secret traffic uses a dedicated bucket.
app.Use(async (ctx, next) =>
{
    var path = ctx.Request.Path.Value ?? string.Empty;
    if (path.Equals("/health", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/health/live", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/ready", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/health/ready", StringComparison.OrdinalIgnoreCase) ||
        path.Equals("/ws/servers", StringComparison.OrdinalIgnoreCase))
    {
        await next();
        return;
    }

    var isInternal = false;
    if (internalSecretBytes.Length > 0 && ctx.Request.Headers.TryGetValue("X-Internal-Secret", out var providedSecret))
    {
        var providedBytes = Encoding.UTF8.GetBytes(providedSecret.ToString().Trim());
        isInternal = providedBytes.Length == internalSecretBytes.Length
            && CryptographicOperations.FixedTimeEquals(providedBytes, internalSecretBytes);
    }

    var limiter = isInternal ? internalConcurrencyLimiter : publicConcurrencyLimiter;
    RateLimitLease? lease = null;
    try
    {
        lease = await limiter.AcquireAsync(1, ctx.RequestAborted);
        if (!lease.IsAcquired)
        {
            ctx.Response.StatusCode = StatusCodes.Status429TooManyRequests;
            ctx.Response.Headers["Retry-After"] = "1";
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = "Too many concurrent requests. Please retry shortly.",
                code = "CONCURRENCY_LIMIT_EXCEEDED"
            });
            return;
        }

        await next();
    }
    catch (OperationCanceledException) when (ctx.RequestAborted.IsCancellationRequested)
    {
        // Client disconnected while waiting for a concurrency permit.
    }
    finally
    {
        lease?.Dispose();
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
        var user = await auth.AuthenticateTokenAsync(authHeader, ctx.RequestAborted);
        EndpointHelpers.SetAuthenticatedUser(ctx, user);

        var path = ctx.Request.Path.Value ?? string.Empty;
        var isExempt =
            path.Equals("/api/auth/change-password", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/auth/me", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/health", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/health/live", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/ready", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/health/ready", StringComparison.OrdinalIgnoreCase) ||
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

app.UseMiddleware<RedisRateLimiterMiddleware>(internalSecret);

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
app.MapUserEndpoints(internalSecret);
app.MapAnalyticsEndpoints(internalSecret);
app.MapServersEndpoints(pgDataSource, internalSecret);
app.MapSkillsEndpoints(internalSecret);

app.Run();
