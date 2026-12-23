using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace ControlPlane.Infrastructure.Redis;

public sealed class RedisRateLimiterMiddleware
{
    private readonly record struct CounterEntry(int Count, long WindowMinute, long LastSeenTicks);

    private readonly RequestDelegate _next;
    private readonly RedisCacheService _redis;
    private readonly byte[] _internalSecretBytes;
    private readonly HashSet<IPAddress> _knownProxies;
    private readonly object _memoryLock = new();
    private readonly Dictionary<string, CounterEntry> _memoryCounters = new(StringComparer.Ordinal);
    private long _lastCleanupMinute = long.MinValue;

    private const int AuthLimitPerMinute = 15;
    private const int ApiLimitPerMinute = 120;
    private const int MaxMemoryEntries = 10_000;

    public RedisRateLimiterMiddleware(RequestDelegate next, RedisCacheService redis, string internalSecret = "")
    {
        _next = next;
        _redis = redis;
        _internalSecretBytes = string.IsNullOrEmpty(internalSecret)
            ? Array.Empty<byte>()
            : Encoding.UTF8.GetBytes(internalSecret);
        _knownProxies = ParseKnownProxies(Environment.GetEnvironmentVariable("KNOWN_PROXIES"));
    }

    public async Task InvokeAsync(HttpContext ctx)
    {
        if (HttpMethods.IsOptions(ctx.Request.Method))
        {
            await _next(ctx);
            return;
        }

        var path = ctx.Request.Path.Value ?? string.Empty;
        if (!path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
        {
            await _next(ctx);
            return;
        }

        if (path.StartsWith("/api/internal/", StringComparison.OrdinalIgnoreCase) &&
            IsInternalAuthorized(ctx))
        {
            await _next(ctx);
            return;
        }

        var isAuthEndpoint =
            path.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/auth/register", StringComparison.OrdinalIgnoreCase);

        var limit = isAuthEndpoint ? AuthLimitPerMinute : ApiLimitPerMinute;
        var bucket = isAuthEndpoint ? "auth" : "api";
        var ip = ResolveClientIp(ctx);

        var now = DateTimeOffset.UtcNow;
        var windowMinute = now.ToUnixTimeSeconds() / 60;
        var retryAfterSeconds = Math.Max(1, 60 - (int)(now.ToUnixTimeSeconds() % 60));
        var redisKey = $"rl:{bucket}:{ip}:{windowMinute}";

        long currentCount;
        var redisCount = await _redis.IncrementWithExpiryAsync(redisKey, TimeSpan.FromSeconds(65));
        if (redisCount.HasValue)
        {
            currentCount = redisCount.Value;
        }
        else
        {
            var memKey = $"{bucket}:{ip}";
            currentCount = IncrementMemoryCounter(memKey, windowMinute, now.UtcTicks);
        }

        if (currentCount > limit)
        {
            ctx.Response.StatusCode = StatusCodes.Status429TooManyRequests;
            ctx.Response.Headers["Retry-After"] = retryAfterSeconds.ToString();
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = "Rate limit exceeded. Please try again later.",
                retryAfterSeconds
            });
            return;
        }

        await _next(ctx);
    }

    private int IncrementMemoryCounter(string key, long windowMinute, long nowTicks)
    {
        lock (_memoryLock)
        {
            if (windowMinute != _lastCleanupMinute || _memoryCounters.Count >= MaxMemoryEntries)
            {
                PruneExpiredLocked(windowMinute);
                _lastCleanupMinute = windowMinute;
            }

            if (_memoryCounters.TryGetValue(key, out var prev))
            {
                var next = prev.WindowMinute == windowMinute
                    ? new CounterEntry(prev.Count + 1, windowMinute, nowTicks)
                    : new CounterEntry(1, windowMinute, nowTicks);
                _memoryCounters[key] = next;
                return next.Count;
            }

            if (_memoryCounters.Count >= MaxMemoryEntries)
            {
                EvictOldestLocked(Math.Max(1, MaxMemoryEntries / 10));
            }

            _memoryCounters[key] = new CounterEntry(1, windowMinute, nowTicks);
            return 1;
        }
    }

    private void PruneExpiredLocked(long currentWindowMinute)
    {
        List<string>? expiredKeys = null;
        foreach (var kvp in _memoryCounters)
        {
            if (kvp.Value.WindowMinute < currentWindowMinute)
            {
                expiredKeys ??= new List<string>();
                expiredKeys.Add(kvp.Key);
            }
        }

        if (expiredKeys is null) return;
        foreach (var key in expiredKeys)
        {
            _memoryCounters.Remove(key);
        }
    }

    private void EvictOldestLocked(int countToRemove)
    {
        var victims = _memoryCounters
            .OrderBy(kvp => kvp.Value.LastSeenTicks)
            .Take(countToRemove)
            .Select(kvp => kvp.Key)
            .ToList();

        foreach (var key in victims)
        {
            _memoryCounters.Remove(key);
        }
    }

    private bool IsInternalAuthorized(HttpContext ctx)
    {
        if (_internalSecretBytes.Length == 0)
            return false;

        var provided = ctx.Request.Headers["X-Internal-Secret"].FirstOrDefault();
        if (string.IsNullOrEmpty(provided))
            return false;

        var providedBytes = Encoding.UTF8.GetBytes(provided);
        return providedBytes.Length == _internalSecretBytes.Length &&
               CryptographicOperations.FixedTimeEquals(providedBytes, _internalSecretBytes);
    }

    private string ResolveClientIp(HttpContext ctx)
    {
        var remoteIp = NormalizeIp(ctx.Connection.RemoteIpAddress);
        if (remoteIp is null)
            return "unknown";

        if (_knownProxies.Contains(remoteIp))
        {
            var forwardedRaw = ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(forwardedRaw))
            {
                var hops = forwardedRaw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
                IPAddress? leftmostValid = null;
                for (var i = hops.Length - 1; i >= 0; i--)
                {
                    if (!IPAddress.TryParse(hops[i], out var parsed)) continue;
                    var normalized = NormalizeIp(parsed)!;
                    leftmostValid = normalized;
                    if (!_knownProxies.Contains(normalized))
                        return normalized.ToString();
                }

                if (leftmostValid is not null)
                    return leftmostValid.ToString();
            }
        }

        return remoteIp.ToString();
    }

    private static HashSet<IPAddress> ParseKnownProxies(string? raw)
    {
        var set = new HashSet<IPAddress>();
        if (string.IsNullOrWhiteSpace(raw))
            return set;

        foreach (var item in raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (IPAddress.TryParse(item, out var ip))
            {
                set.Add(NormalizeIp(ip)!);
            }
        }
        return set;
    }

    private static IPAddress? NormalizeIp(IPAddress? ip) =>
        ip is { IsIPv4MappedToIPv6: true } ? ip.MapToIPv4() : ip;
}
