using System.Diagnostics;
using System.Text.Json;
using StackExchange.Redis;

namespace ControlPlane.Infrastructure.Redis;

public sealed class RedisCacheService : IDisposable
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly IConnectionMultiplexer? _mux;

    public RedisCacheService(string? redisUrl)
    {
        if (string.IsNullOrWhiteSpace(redisUrl)) return;

        try
        {
            var options = ParseOptions(redisUrl.Trim());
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

    private static ConfigurationOptions ParseOptions(string redisUrl)
    {
        if (redisUrl.StartsWith("redis://", StringComparison.OrdinalIgnoreCase) ||
            redisUrl.StartsWith("rediss://", StringComparison.OrdinalIgnoreCase))
        {
            var uri = new Uri(redisUrl);
            var options = new ConfigurationOptions
            {
                Ssl = uri.Scheme.Equals("rediss", StringComparison.OrdinalIgnoreCase)
            };
            var host = string.IsNullOrWhiteSpace(uri.Host) ? "localhost" : uri.Host;
            var port = uri.Port > 0 ? uri.Port : 6379;
            options.EndPoints.Add(host, port);

            if (!string.IsNullOrEmpty(uri.UserInfo))
            {
                var parts = uri.UserInfo.Split(':', 2);
                if (parts.Length == 2)
                {
                    if (!string.IsNullOrEmpty(parts[0])) options.User = Uri.UnescapeDataString(parts[0]);
                    options.Password = Uri.UnescapeDataString(parts[1]);
                }
                else
                {
                    options.Password = Uri.UnescapeDataString(parts[0]);
                }
            }

            if (uri.AbsolutePath.Length > 1 && int.TryParse(uri.AbsolutePath.Trim('/'), out var dbIdx))
            {
                options.DefaultDatabase = dbIdx;
            }
            return options;
        }

        return ConfigurationOptions.Parse(redisUrl);
    }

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

    public async Task<Dictionary<string, JsonElement>> GetAllMetricsByPrefixAsync(string prefix = "node:metrics:")
    {
        var result = new Dictionary<string, JsonElement>(StringComparer.Ordinal);
        if (_mux is not { IsConnected: true }) return result;

        try
        {
            var db = _mux.GetDatabase();
            foreach (var endpoint in _mux.GetEndPoints())
            {
                var server = _mux.GetServer(endpoint);
                if (!server.IsConnected) continue;
                await foreach (var key in server.KeysAsync(pattern: $"{prefix}*"))
                {
                    var keyStr = key.ToString();
                    var val = await db.StringGetAsync(key);
                    if (!val.HasValue) continue;
                    try
                    {
                        using var doc = JsonDocument.Parse(val.ToString());
                        var nodeId = keyStr.StartsWith(prefix, StringComparison.Ordinal)
                            ? keyStr[prefix.Length..]
                            : keyStr;
                        result[nodeId] = doc.RootElement.Clone();
                    }
                    catch
                    {
                    }
                }
            }
        }
        catch
        {
        }

        return result;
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

    public async Task<(string? UsedMemoryHuman, long? DbSize)> GetMemoryAndDbSizeAsync()
    {
        if (_mux is not { IsConnected: true }) return (null, null);
        try
        {
            foreach (var endpoint in _mux.GetEndPoints())
            {
                var server = _mux.GetServer(endpoint);
                if (!server.IsConnected) continue;

                string? usedMemoryHuman = null;
                var info = await server.InfoAsync("memory");
                foreach (var group in info)
                {
                    foreach (var pair in group)
                    {
                        if (string.Equals(pair.Key, "used_memory_human", StringComparison.OrdinalIgnoreCase))
                        {
                            usedMemoryHuman = pair.Value;
                            break;
                        }
                    }
                    if (usedMemoryHuman is not null) break;
                }

                var dbSize = await server.DatabaseSizeAsync();
                return (usedMemoryHuman, dbSize);
            }
        }
        catch
        {
            // Graceful fallback when INFO/DBSIZE is unavailable
        }
        return (null, null);
    }

    public void Dispose()
    {
        _mux?.Dispose();
    }
}
