using System.Collections.Concurrent;

namespace ControlPlane.Infrastructure.Redis;

public sealed class RedisRateLimiterMiddleware
{
    private readonly RequestDelegate _next;
    private readonly RedisCacheService _redis;
    private readonly ConcurrentDictionary<string, (int Count, long WindowMinute)> _memoryCounters = new();

    private const int AuthLimitPerMinute = 15;
    private const int ApiLimitPerMinute = 120;

    public RedisRateLimiterMiddleware(RequestDelegate next, RedisCacheService redis)
    {
        _next = next;
        _redis = redis;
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

        var isAuthEndpoint =
            path.Equals("/api/auth/login", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/api/auth/register", StringComparison.OrdinalIgnoreCase);

        var limit = isAuthEndpoint ? AuthLimitPerMinute : ApiLimitPerMinute;
        var bucket = isAuthEndpoint ? "auth" : "api";
        var ip = ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',')[0].Trim();
        if (string.IsNullOrWhiteSpace(ip))
        {
            ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        }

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
            var entry = _memoryCounters.AddOrUpdate(
                memKey,
                _ => (1, windowMinute),
                (_, prev) => prev.WindowMinute == windowMinute ? (prev.Count + 1, windowMinute) : (1, windowMinute));
            currentCount = entry.Count;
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
}
