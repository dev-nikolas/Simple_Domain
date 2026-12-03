using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using StackExchange.Redis;

namespace ControlPlane.Infrastructure.Redis;

public sealed partial class RedisCacheService : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly IConnectionMultiplexer? _mux;
    private readonly ConcurrentDictionary<string, (string Value, DateTimeOffset? ExpiresAt)> _memoryStore =
        new(StringComparer.Ordinal);

    public RedisCacheService(string? redisUrl)
    {
        if (string.IsNullOrWhiteSpace(redisUrl)) return;

        try
        {
            var options = RedisOptionsParser.Parse(redisUrl.Trim());
            options.AbortOnConnectFail = false;
            options.ConnectTimeout = 3000;
            options.SyncTimeout = 3000;
            _mux = ConnectionMultiplexer.Connect(options);
        }
        catch
        {
            _mux = null;
        }
    }

    public bool IsConfigured => _mux is not null;
    public bool IsConnected => _mux is { IsConnected: true };

    private IDatabase? Db => _mux is { IsConnected: true } ? _mux.GetDatabase() : null;

    public async Task<T?> GetJsonAsync<T>(string key)
    {
        var db = Db;
        if (db is null) return default;
        try
        {
            var val = await db.StringGetAsync(key);
            if (!val.HasValue) return default;
            return JsonSerializer.Deserialize<T>(val.ToString(), JsonOptions);
        }
        catch
        {
            return default;
        }
    }

    public async Task SetJsonAsync<T>(string key, T value, TimeSpan? ttl = null)
    {
        var db = Db;
        if (db is null) return;
        try
        {
            var json = JsonSerializer.Serialize(value, JsonOptions);
            await db.StringSetAsync(key, json, ttl);
        }
        catch
        {
            // Graceful no-op when Redis is unavailable
        }
    }

    public async Task DeleteAsync(string key)
    {
        var db = Db;
        if (db is null) return;
        try
        {
            await db.KeyDeleteAsync(key);
        }
        catch
        {
        }
    }

    public Task ClearKeyAsync(string key) => DeleteAsync(key);

    public async Task<long?> GetLongAsync(string key)
    {
        var db = Db;
        if (db is null) return null;
        try
        {
            var val = await db.StringGetAsync(key);
            if (!val.HasValue) return null;
            return long.TryParse(val.ToString(), out var parsed) ? parsed : null;
        }
        catch
        {
            return null;
        }
    }

    public async Task HashSetAsync(string key, string field, string value, TimeSpan? ttl = null)
    {
        var db = Db;
        if (db is null) return;
        try
        {
            await db.HashSetAsync(key, field, value);
            if (ttl.HasValue) await db.KeyExpireAsync(key, ttl.Value);
        }
        catch
        {
        }
    }

    public async Task<Dictionary<string, string>> GetAllHashAsync(string key)
    {
        var db = Db;
        if (db is null) return new Dictionary<string, string>();
        try
        {
            var entries = await db.HashGetAllAsync(key);
            var map = new Dictionary<string, string>(entries.Length, StringComparer.Ordinal);
            foreach (var entry in entries)
            {
                map[entry.Name.ToString()] = entry.Value.ToString();
            }
            return map;
        }
        catch
        {
            return new Dictionary<string, string>();
        }
    }

    public async Task<long?> IncrementWithExpiryAsync(string key, TimeSpan ttl)
    {
        var db = Db;
        if (db is null) return null;
        try
        {
            var count = await db.StringIncrementAsync(key);
            if (count == 1)
            {
                await db.KeyExpireAsync(key, ttl);
            }
            return count;
        }
        catch
        {
            return null;
        }
    }

    public async Task<double?> PingLatencyMsAsync()
    {
        var db = Db;
        if (db is null) return null;
        try
        {
            var sw = Stopwatch.StartNew();
            await db.PingAsync();
            sw.Stop();
            return Math.Round(sw.Elapsed.TotalMilliseconds, 2);
        }
        catch
        {
            return null;
        }
    }

    public async Task SetStringAsync(string key, string value, TimeSpan? ttl = null)
    {
        var db = Db;
        if (db is not null)
        {
            try
            {
                await db.StringSetAsync(key, value, ttl);
                return;
            }
            catch
            {
                // Fall back to in-memory store when Redis write fails
            }
        }

        PruneExpiredMemoryEntries();
        DateTimeOffset? expiresAt = ttl.HasValue ? DateTimeOffset.UtcNow.Add(ttl.Value) : null;
        _memoryStore[key] = (value, expiresAt);
    }

    public async Task<T?> ConsumeOnceAsync<T>(string key)
    {
        string? raw = null;
        var db = Db;
        if (db is not null)
        {
            try
            {
                var val = await db.StringGetDeleteAsync(key);
                if (val.HasValue) raw = val.ToString();
            }
            catch
            {
                raw = null;
            }
        }

        if (raw is null && _memoryStore.TryRemove(key, out var entry))
        {
            if (entry.ExpiresAt is null || entry.ExpiresAt > DateTimeOffset.UtcNow)
            {
                raw = entry.Value;
            }
        }

        if (raw is null) return default;
        if (typeof(T) == typeof(string)) return (T)(object)raw;

        try
        {
            return JsonSerializer.Deserialize<T>(raw, JsonOptions);
        }
        catch
        {
            return default;
        }
    }

    public Task<T?> ConsumeTicketAsync<T>(string key) => ConsumeOnceAsync<T>(key);

    public Task<string?> ConsumeTicketAsync(string key) => ConsumeOnceAsync<string>(key);

    private void PruneExpiredMemoryEntries()
    {
        if (_memoryStore.Count < 256) return;
        var now = DateTimeOffset.UtcNow;
        foreach (var kvp in _memoryStore)
        {
            if (kvp.Value.ExpiresAt is { } exp && exp <= now)
            {
                _memoryStore.TryRemove(kvp.Key, out _);
            }
        }
    }

    public void Dispose()
    {
        _mux?.Dispose();
    }
}
