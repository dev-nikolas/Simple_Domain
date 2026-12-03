using System.Text.Json;

namespace ControlPlane.Infrastructure.Redis;

public sealed partial class RedisCacheService
{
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

    public async Task<(string? UsedMemoryHuman, long? DbSize)> GetMemoryAndDbSizeAsync()
    {
        var info = await GetTelemetryInfoAsync();
        return (info.UsedMemoryHuman, info.KeysCount);
    }

    public async Task<RedisTelemetryInfo> GetTelemetryInfoAsync()
    {
        if (_mux is not { IsConnected: true })
            return new RedisTelemetryInfo(null, 0, 0, 0);

        try
        {
            foreach (var endpoint in _mux.GetEndPoints())
            {
                var server = _mux.GetServer(endpoint);
                if (!server.IsConnected) continue;

                string? usedMemoryHuman = null;
                long usedMemoryBytes = 0;
                var memInfo = await server.InfoAsync("memory");
                foreach (var group in memInfo)
                {
                    foreach (var pair in group)
                    {
                        if (string.Equals(pair.Key, "used_memory", StringComparison.OrdinalIgnoreCase))
                            long.TryParse(pair.Value, out usedMemoryBytes);
                        else if (string.Equals(pair.Key, "used_memory_human", StringComparison.OrdinalIgnoreCase))
                            usedMemoryHuman = pair.Value;
                    }
                }

                long hits = 0;
                long misses = 0;
                var statsInfo = await server.InfoAsync("stats");
                foreach (var group in statsInfo)
                {
                    foreach (var pair in group)
                    {
                        if (string.Equals(pair.Key, "keyspace_hits", StringComparison.OrdinalIgnoreCase))
                            long.TryParse(pair.Value, out hits);
                        else if (string.Equals(pair.Key, "keyspace_misses", StringComparison.OrdinalIgnoreCase))
                            long.TryParse(pair.Value, out misses);
                    }
                }

                var usedMemoryMb = usedMemoryBytes > 0
                    ? Math.Round(usedMemoryBytes / (1024.0 * 1024.0), 2)
                    : 0;
                var hitRate = hits + misses > 0
                    ? Math.Round(hits * 100.0 / (hits + misses), 1)
                    : 0;
                var dbSize = await server.DatabaseSizeAsync();

                return new RedisTelemetryInfo(usedMemoryHuman, usedMemoryMb, dbSize, hitRate);
            }
        }
        catch
        {
            // Graceful fallback when INFO/DBSIZE is unavailable
        }
        return new RedisTelemetryInfo(null, 0, 0, 0);
    }
}

public sealed record RedisTelemetryInfo(
    string? UsedMemoryHuman,
    double UsedMemoryMb,
    long KeysCount,
    double HitRatePercent);
