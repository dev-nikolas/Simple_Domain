using System.Text.Json;

namespace ControlPlane.Infrastructure.Docker;

public sealed record DockerContainerStat(
    string Id,
    string Name,
    string Status,
    double CpuPercent,
    double MemoryUsedMb,
    double MemoryLimitMb,
    double NetRxMb,
    double NetTxMb,
    double BlockReadMb,
    double BlockWriteMb,
    long Pids);

public sealed class DockerStatsService
{
    private const double BytesPerMb = 1024.0 * 1024.0;
    private static readonly TimeSpan RequestTimeout = TimeSpan.FromSeconds(4);

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<DockerStatsService> _logger;
    private readonly string? _proxyUrl;

    public DockerStatsService(
        IHttpClientFactory httpClientFactory,
        ILogger<DockerStatsService> logger)
    {
        _httpClientFactory = httpClientFactory;
        _logger = logger;
        var raw = Environment.GetEnvironmentVariable("DOCKER_PROXY_URL")?.Trim();
        _proxyUrl = string.IsNullOrWhiteSpace(raw) ? null : raw.TrimEnd('/');
    }

    public async Task<IReadOnlyList<DockerContainerStat>> CollectAsync(CancellationToken ct = default)
    {
        if (_proxyUrl is null)
            return Array.Empty<DockerContainerStat>();

        try
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = RequestTimeout;

            using var listResp = await client.GetAsync($"{_proxyUrl}/containers/json?all=0", ct);
            if (!listResp.IsSuccessStatusCode)
                return Array.Empty<DockerContainerStat>();

            await using var listStream = await listResp.Content.ReadAsStreamAsync(ct);
            using var listDoc = await JsonDocument.ParseAsync(listStream, cancellationToken: ct);
            if (listDoc.RootElement.ValueKind != JsonValueKind.Array)
                return Array.Empty<DockerContainerStat>();

            var containers = new List<(string Id, string Name, string Status)>();
            foreach (var item in listDoc.RootElement.EnumerateArray())
            {
                var id = item.TryGetProperty("Id", out var idEl) && idEl.ValueKind == JsonValueKind.String
                    ? idEl.GetString()
                    : null;
                if (string.IsNullOrWhiteSpace(id)) continue;

                var name = ExtractContainerName(item, id);
                var status = item.TryGetProperty("State", out var stEl) && stEl.ValueKind == JsonValueKind.String
                    ? (stEl.GetString() ?? "running")
                    : "running";

                containers.Add((id, name, status));
            }

            if (containers.Count == 0)
                return Array.Empty<DockerContainerStat>();

            using var gate = new SemaphoreSlim(8);
            var tasks = containers.Select(async c =>
            {
                await gate.WaitAsync(ct);
                try
                {
                    return await FetchContainerStatsAsync(client, c.Id, c.Name, c.Status, ct);
                }
                finally
                {
                    gate.Release();
                }
            });
            var results = await Task.WhenAll(tasks);

            return results.Where(r => r is not null).Select(r => r!).ToList();
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "DockerStatsService collection failed");
            return Array.Empty<DockerContainerStat>();
        }
    }

    private async Task<DockerContainerStat?> FetchContainerStatsAsync(
        HttpClient client,
        string id,
        string name,
        string status,
        CancellationToken ct)
    {
        try
        {
            using var resp = await client.GetAsync($"{_proxyUrl}/containers/{id}/stats?stream=false", ct);
            if (!resp.IsSuccessStatusCode) return null;

            await using var stream = await resp.Content.ReadAsStreamAsync(ct);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;

            var (memUsedMb, memLimitMb) = ComputeMemoryMb(root);
            var (netRxMb, netTxMb) = ComputeNetworkMb(root);
            var (blockReadMb, blockWriteMb) = ComputeBlockIoMb(root);
            var shortId = id.Length > 12 ? id[..12] : id;
            return new DockerContainerStat(
                shortId, name, status, ComputeCpuPercent(root),
                memUsedMb, memLimitMb, netRxMb, netTxMb,
                blockReadMb, blockWriteMb, ExtractLong(root, "pids_stats", "current"));
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
        catch { return null; }
    }

    private static string ExtractContainerName(JsonElement item, string fallbackId)
    {
        if (item.TryGetProperty("Names", out var namesEl) && namesEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var n in namesEl.EnumerateArray())
            {
                if (n.ValueKind == JsonValueKind.String)
                {
                    var trimmed = n.GetString()?.Trim().TrimStart('/');
                    if (!string.IsNullOrWhiteSpace(trimmed)) return trimmed;
                }
            }
        }
        return fallbackId.Length > 12 ? fallbackId[..12] : fallbackId;
    }

    private static double ComputeCpuPercent(JsonElement root)
    {
        if (!root.TryGetProperty("cpu_stats", out var cpuStats) ||
            !root.TryGetProperty("precpu_stats", out var preCpuStats))
            return 0;

        var cpuDelta = ExtractLong(cpuStats, "cpu_usage", "total_usage") - ExtractLong(preCpuStats, "cpu_usage", "total_usage");
        var sysDelta = ExtractLong(cpuStats, "system_cpu_usage") - ExtractLong(preCpuStats, "system_cpu_usage");
        if (cpuDelta <= 0 || sysDelta <= 0) return 0;

        var onlineCpus = ExtractLong(cpuStats, "online_cpus");
        if (onlineCpus <= 0 &&
            cpuStats.TryGetProperty("cpu_usage", out var cpuUsage) &&
            cpuUsage.TryGetProperty("percpu_usage", out var perCpu) &&
            perCpu.ValueKind == JsonValueKind.Array)
            onlineCpus = perCpu.GetArrayLength();
        if (onlineCpus <= 0) onlineCpus = 1;

        var pct = ((double)cpuDelta / sysDelta) * onlineCpus * 100.0;
        return Math.Round(Math.Clamp(pct, 0, 100.0 * onlineCpus), 2);
    }

    private static (double UsedMb, double LimitMb) ComputeMemoryMb(JsonElement root)
    {
        if (!root.TryGetProperty("memory_stats", out var mem) || mem.ValueKind != JsonValueKind.Object)
            return (0, 0);

        var usage = ExtractLong(mem, "usage");
        var limit = ExtractLong(mem, "limit");
        var cache = ExtractLong(mem, "stats", "inactive_file");
        if (cache == 0) cache = ExtractLong(mem, "stats", "cache");

        return (Math.Round(Math.Max(0, usage - cache) / BytesPerMb, 2), Math.Round(limit / BytesPerMb, 2));
    }

    private static (double RxMb, double TxMb) ComputeNetworkMb(JsonElement root)
    {
        if (!root.TryGetProperty("networks", out var nets) || nets.ValueKind != JsonValueKind.Object)
            return (0, 0);

        long rx = 0;
        long tx = 0;
        foreach (var iface in nets.EnumerateObject())
        {
            if (iface.Value.ValueKind != JsonValueKind.Object) continue;
            rx += ExtractLong(iface.Value, "rx_bytes");
            tx += ExtractLong(iface.Value, "tx_bytes");
        }
        return (Math.Round(rx / BytesPerMb, 2), Math.Round(tx / BytesPerMb, 2));
    }

    private static (double ReadMb, double WriteMb) ComputeBlockIoMb(JsonElement root)
    {
        if (!root.TryGetProperty("blkio_stats", out var blkio) ||
            !blkio.TryGetProperty("io_service_bytes_recursive", out var entries) ||
            entries.ValueKind != JsonValueKind.Array)
            return (0, 0);

        long read = 0;
        long write = 0;
        foreach (var entry in entries.EnumerateArray())
        {
            if (entry.ValueKind != JsonValueKind.Object) continue;
            var op = entry.TryGetProperty("op", out var opEl) && opEl.ValueKind == JsonValueKind.String
                ? opEl.GetString()
                : null;
            var val = ExtractLong(entry, "value");
            if (string.Equals(op, "read", StringComparison.OrdinalIgnoreCase)) read += val;
            else if (string.Equals(op, "write", StringComparison.OrdinalIgnoreCase)) write += val;
        }
        return (Math.Round(read / BytesPerMb, 2), Math.Round(write / BytesPerMb, 2));
    }

    private static long ExtractLong(JsonElement obj, string prop) =>
        obj.ValueKind == JsonValueKind.Object && obj.TryGetProperty(prop, out var el) &&
        el.ValueKind == JsonValueKind.Number && el.TryGetInt64(out var val) ? val : 0;

    private static long ExtractLong(JsonElement root, string nestedObj, string prop) =>
        root.ValueKind == JsonValueKind.Object && root.TryGetProperty(nestedObj, out var obj)
            ? ExtractLong(obj, prop) : 0;
}
