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
}
