using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Docker;
using ControlPlane.Infrastructure.Redis;
using Npgsql;

namespace ControlPlane.Endpoints;

public static partial class ServersEndpoints
{
    private const string ClusterSnapshotCacheKey = "cluster:snapshot";
    private static readonly TimeSpan ClusterSnapshotCacheTtl = TimeSpan.FromSeconds(3);

    public static async Task<object> GetOrBuildServersSnapshotAsync(
        NpgsqlDataSource pgDataSource,
        IServerNodeRepository nodesRepo,
        RedisCacheService redis,
        CancellationToken ct = default)
    {
        var cached = await redis.GetJsonAsync<JsonElement?>(ClusterSnapshotCacheKey);
        if (cached is { ValueKind: JsonValueKind.Object } cachedObj)
        {
            return cachedObj;
        }

        var snapshot = await BuildServersSnapshotAsync(pgDataSource, nodesRepo, redis, ct);
        await redis.SetJsonAsync(ClusterSnapshotCacheKey, snapshot, ClusterSnapshotCacheTtl);
        return snapshot;
    }

    public static async Task<object> BuildServersSnapshotAsync(
        NpgsqlDataSource pgDataSource,
        IServerNodeRepository nodesRepo,
        RedisCacheService redis,
        CancellationToken ct = default)
    {
        var (pgStatus, pgLatencyMs) = await CheckPostgresAsync(pgDataSource, ct);
        var redisLatencyMs = await redis.PingLatencyMsAsync();
        var redisStatus = !redis.IsConfigured
            ? "degraded"
            : (redisLatencyMs.HasValue ? "ok" : "down");

        var liveMetrics = await redis.GetAllMetricsByPrefixAsync("node:metrics:");
        var breakdown = await redis.GetJsonAsync<JsonElement?>("cluster:breakdown");
        var dockerContainers = await redis.GetJsonAsync<List<DockerContainerStat>>("cluster:docker_stats")
            ?? new List<DockerContainerStat>();
        var now = DateTimeOffset.UtcNow;
        var nowIso = now.UtcDateTime.ToString("O");

        var dbNodes = nodesRepo.GetAll();
        var gatewayNode = dbNodes.FirstOrDefault(n =>
            string.Equals(n.Id, "agentic_gateway", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Role, "gateway", StringComparison.OrdinalIgnoreCase));
        var engineNode = dbNodes.FirstOrDefault(n =>
            string.Equals(n.Id, "relic_engine_local", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Id, "relic_engine", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Role, "engine", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Role, "relic_engine", StringComparison.OrdinalIgnoreCase));

        var gatewayKey = gatewayNode?.Id ?? "agentic_gateway";
        if (!liveMetrics.TryGetValue(gatewayKey, out var gatewayMetric))
            liveMetrics.TryGetValue("agentic_gateway", out gatewayMetric);

        liveMetrics.TryGetValue("relic_engine_local", out var localEngineMetric);
        var hasLocalEngineMetric = localEngineMetric.ValueKind == JsonValueKind.Object;

        var hasGatewayMetric = gatewayMetric.ValueKind == JsonValueKind.Object;
        var isGatewayRecent = gatewayNode?.LastSeenAt is { } gwSeen && (now - gwSeen).TotalSeconds <= 35;

        var gwToCpMs = ExtractLatencyMs(gatewayMetric, "gatewayToControlPlaneMs");
        var gwToEngMs = ExtractLatencyMs(gatewayMetric, "gatewayToEngineMs");
        var gwToRedisMs = ExtractLatencyMs(gatewayMetric, "gatewayToRedisMs");
        var gwToMcpMs = ExtractLatencyMs(gatewayMetric, "gatewayToMcpMs");

        var gwEngineMetrics = ExtractEngineMetrics(gatewayMetric);
        var engineMetrics = hasLocalEngineMetric
            ? MergeEngineMetrics(ExtractEngineMetrics(localEngineMetric), gwEngineMetrics)
            : gwEngineMetrics;
        var gatewayStatus = ResolveGatewayStatus(hasGatewayMetric, isGatewayRecent, gatewayNode, now);
        var relicEngineStatus = ResolveEngineStatus(
            hasGatewayMetric, gatewayMetric, gwToEngMs, gatewayNode, engineNode, liveMetrics, now);

        var nodes = dbNodes.Select(n =>
            BuildNodeItem(n, liveMetrics, engineMetrics, hasGatewayMetric, now)).ToList();

        var serviceBreakdown = BuildServiceBreakdown(
            breakdown, dockerContainers, pgStatus, pgLatencyMs, redis, redisStatus, redisLatencyMs,
            gatewayStatus, gwToCpMs, gatewayMetric, relicEngineStatus, gwToEngMs, engineMetrics, nowIso);

        var engineServiceObj = new
        {
            status = relicEngineStatus,
            latencyMs = gwToEngMs,
            lastCheckedAt = nowIso,
            activeModel = engineMetrics.ActiveModel,
            vramMb = engineMetrics.VramMb,
            queueDepth = engineMetrics.QueueDepth,
            slotsBusy = engineMetrics.SlotsBusy,
            slotsTotal = engineMetrics.SlotsTotal,
            tokPerSec = engineMetrics.TokPerSec
        };

        return new
        {
            timestamp = nowIso,
            services = new
            {
                controlPlane = new
                {
                    status = "ok",
                    lastCheckedAt = nowIso
                },
                postgres = new
                {
                    configured = true,
                    status = pgStatus,
                    latencyMs = pgLatencyMs,
                    lastCheckedAt = nowIso
                },
                redis = new
                {
                    configured = redis.IsConfigured,
                    status = redisStatus,
                    latencyMs = redisLatencyMs,
                    lastCheckedAt = nowIso
                },
                gateway = new
                {
                    status = gatewayStatus,
                    latencyMs = gwToCpMs,
                    lastCheckedAt = nowIso
                },
                engine = engineServiceObj,
                relicEngine = engineServiceObj
            },
            serviceBreakdown,
            interServiceLatencies = new
            {
                controlPlaneToPostgresMs = pgLatencyMs,
                controlPlaneToRedisMs = redisLatencyMs,
                gatewayToControlPlaneMs = gwToCpMs,
                gatewayToEngineMs = gwToEngMs,
                gatewayToRedisMs = gwToRedisMs,
                gatewayToMcpMs = gwToMcpMs
            },
            nodes,
            dockerContainers
        };
    }

    private sealed record EngineHeartbeatMetrics(
        string? ActiveModel,
        double? VramMb,
        int? QueueDepth,
        int? SlotsBusy,
        int? SlotsTotal,
        double? TokPerSec);

    private static EngineHeartbeatMetrics ExtractEngineMetrics(JsonElement root) => new(
        ActiveModel: GetNestedString(root, "activeModel", "engine", "relicEngine")
            ?? GetNestedString(root, "active_model", "engine", "relicEngine"),
        VramMb: ExtractDouble(root, "vramMb", "engine", "relicEngine"),
        QueueDepth: ExtractInt(root, "queueDepth", "engine", "relicEngine"),
        SlotsBusy: ExtractInt(root, "slotsBusy", "engine", "relicEngine"),
        SlotsTotal: ExtractInt(root, "slotsTotal", "engine", "relicEngine"),
        TokPerSec: ExtractDouble(root, "tokPerSec", "engine", "relicEngine")
            ?? ExtractDouble(root, "tokensPerSec", "engine", "relicEngine"));

    private static EngineHeartbeatMetrics MergeEngineMetrics(
        EngineHeartbeatMetrics primary,
        EngineHeartbeatMetrics fallback) => new(
        ActiveModel: primary.ActiveModel ?? fallback.ActiveModel,
        VramMb: primary.VramMb ?? fallback.VramMb,
        QueueDepth: primary.QueueDepth ?? fallback.QueueDepth,
        SlotsBusy: primary.SlotsBusy ?? fallback.SlotsBusy,
        SlotsTotal: primary.SlotsTotal ?? fallback.SlotsTotal,
        TokPerSec: primary.TokPerSec ?? fallback.TokPerSec);

    private static async Task<(string Status, double? LatencyMs)> CheckPostgresAsync(
        NpgsqlDataSource pgDataSource,
        CancellationToken ct)
    {
        try
        {
            var sw = Stopwatch.StartNew();
            await using var conn = await pgDataSource.OpenConnectionAsync(ct);
            await using var cmd = new NpgsqlCommand("SELECT 1", conn);
            await cmd.ExecuteScalarAsync(ct);
            sw.Stop();
            return ("ok", Math.Round(sw.Elapsed.TotalMilliseconds, 2));
        }
        catch
        {
            return ("down", null);
        }
    }

    private static string ResolveGatewayStatus(
        bool hasGatewayMetric,
        bool isGatewayRecent,
        ServerNode? gatewayNode,
        DateTimeOffset now)
    {
        if (hasGatewayMetric || isGatewayRecent)
        {
            return string.Equals(gatewayNode?.Status, "degraded", StringComparison.OrdinalIgnoreCase)
                ? "degraded"
                : "ok";
        }

        if (gatewayNode?.LastSeenAt is { } lastSeen)
        {
            return (now - lastSeen).TotalSeconds <= 180 ? "unresponsive" : "down";
        }

        return "down";
    }

    private static string ResolveEngineStatus(
        bool hasGatewayMetric,
        JsonElement gatewayMetric,
        double? gatewayToEngineMs,
        ServerNode? gatewayNode,
        ServerNode? engineNode,
        Dictionary<string, JsonElement> liveMetrics,
        DateTimeOffset now)
    {
        if (hasGatewayMetric)
        {
            var engineOnline = ExtractBool(gatewayMetric, "engineOnline");
            if (engineOnline == true)
                return gatewayToEngineMs > 3000 ? "degraded" : "ok";
            if (engineOnline == false)
                return "down";
            return gatewayToEngineMs.HasValue ? "ok" : "unresponsive";
        }

        if (engineNode is not null)
        {
            var hasEngineMetric = liveMetrics.TryGetValue(engineNode.Id, out var engEl) &&
                                  engEl.ValueKind == JsonValueKind.Object;
            var isEngineRecent = engineNode.LastSeenAt is { } engSeen && (now - engSeen).TotalSeconds <= 35;
            if (hasEngineMetric || isEngineRecent) return "ok";
            if (engineNode.LastSeenAt.HasValue)
                return (now - engineNode.LastSeenAt.Value).TotalSeconds <= 180 ? "unresponsive" : "down";
        }

        return gatewayNode?.LastSeenAt is not null ? "unresponsive" : "down";
    }

    private static object BuildNodeItem(
        ServerNode n,
        Dictionary<string, JsonElement> liveMetrics,
        EngineHeartbeatMetrics gwEngine,
        bool hasGatewayMetric,
        DateTimeOffset now)
    {
        liveMetrics.TryGetValue(n.Id, out var metricEl);
        var hasMetrics = metricEl.ValueKind == JsonValueKind.Object;
        var isRecent = n.LastSeenAt.HasValue && (now - n.LastSeenAt.Value).TotalSeconds <= 35;
        var isRelicEngineLocal = string.Equals(n.Id, "relic_engine_local", StringComparison.OrdinalIgnoreCase);
        var effectiveStatus = isRelicEngineLocal
            ? (hasMetrics ? "online" : "offline")
            : ((hasMetrics || isRecent) ? "online" : n.Status);
        if (!hasMetrics && !isRecent && effectiveStatus == "online")
            effectiveStatus = "offline";

        object? nodeMetrics = null;
        var isGatewayOrEngine =
            string.Equals(n.Id, "agentic_gateway", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Role, "gateway", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Role, "engine", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(n.Role, "relic_engine", StringComparison.OrdinalIgnoreCase);

        if (hasMetrics && isGatewayOrEngine)
        {
            var obj = JsonNode.Parse(metricEl.GetRawText())?.AsObject() ?? new JsonObject();
            var local = ExtractEngineMetrics(metricEl);
            obj["vramMb"] = ToJsonNum(local.VramMb ?? gwEngine.VramMb);
            obj["queueDepth"] = ToJsonInt(local.QueueDepth ?? gwEngine.QueueDepth);
            obj["slotsBusy"] = ToJsonInt(local.SlotsBusy ?? gwEngine.SlotsBusy);
            obj["slotsTotal"] = ToJsonInt(local.SlotsTotal ?? gwEngine.SlotsTotal);
            obj["tokPerSec"] = ToJsonNum(local.TokPerSec ?? gwEngine.TokPerSec);
            EnsureMetricAliases(obj, metricEl, n.LastSeenAt);
            nodeMetrics = obj;
        }
        else if (hasMetrics)
        {
            var obj = JsonNode.Parse(metricEl.GetRawText())?.AsObject() ?? new JsonObject();
            EnsureMetricAliases(obj, metricEl, n.LastSeenAt);
            nodeMetrics = obj;
        }
        else if (hasGatewayMetric &&
                 (string.Equals(n.Role, "engine", StringComparison.OrdinalIgnoreCase) ||
                  string.Equals(n.Role, "relic_engine", StringComparison.OrdinalIgnoreCase)))
        {
            nodeMetrics = new JsonObject
            {
                ["vramMb"] = ToJsonNum(gwEngine.VramMb),
                ["queueDepth"] = ToJsonInt(gwEngine.QueueDepth),
                ["slotsBusy"] = ToJsonInt(gwEngine.SlotsBusy),
                ["slotsTotal"] = ToJsonInt(gwEngine.SlotsTotal),
                ["tokPerSec"] = ToJsonNum(gwEngine.TokPerSec),
                ["recordedAt"] = n.LastSeenAt?.UtcDateTime.ToString("O")
            };
        }

        double? diskUsedGb = hasMetrics ? ResolveDiskUsedGb(metricEl) : null;
        string? recordedAt = hasMetrics
            ? (GetOptionalString(metricEl, "recordedAt")
               ?? GetOptionalString(metricEl, "collectedAt")
               ?? GetOptionalString(metricEl, "timestamp")
               ?? n.LastSeenAt?.UtcDateTime.ToString("O"))
            : n.LastSeenAt?.UtcDateTime.ToString("O");
        double? latencyMs = hasMetrics ? ResolveNodeLatencyMs(metricEl) : null;

        return new
        {
            id = n.Id,
            name = n.Name,
            role = n.Role,
            baseUrl = n.BaseUrl,
            region = n.Region,
            maxConcurrency = n.MaxConcurrency,
            status = effectiveStatus,
            lastSeenAt = n.LastSeenAt,
            createdAt = n.CreatedAt,
            diskUsedGb,
            recordedAt,
            latencyMs,
            metrics = nodeMetrics
        };
    }

    private static void EnsureMetricAliases(JsonObject obj, JsonElement metricEl, DateTimeOffset? lastSeenAt)
    {
        if (obj["diskUsedGb"] is null)
        {
            var diskUsedGb = ResolveDiskUsedGb(metricEl);
            if (diskUsedGb.HasValue) obj["diskUsedGb"] = JsonValue.Create(diskUsedGb.Value);
        }

        if (obj["recordedAt"] is null)
        {
            var recorded = GetOptionalString(metricEl, "collectedAt")
                ?? GetOptionalString(metricEl, "timestamp")
                ?? lastSeenAt?.UtcDateTime.ToString("O");
            if (recorded is not null) obj["recordedAt"] = JsonValue.Create(recorded);
        }

        if (obj["latencyMs"] is null)
        {
            var latency = ResolveNodeLatencyMs(metricEl);
            if (latency.HasValue) obj["latencyMs"] = JsonValue.Create(latency.Value);
        }
    }

    private static double? ResolveDiskUsedGb(JsonElement metricEl)
    {
        var explicitUsed = ExtractDouble(metricEl, "diskUsedGb");
        if (explicitUsed.HasValue) return explicitUsed.Value;

        var total = ExtractDouble(metricEl, "diskTotalGb");
        var free = ExtractDouble(metricEl, "diskFreeGb");
        if (total.HasValue && free.HasValue)
            return Math.Round(Math.Max(0, total.Value - free.Value), 2);

        return null;
    }

    private static double? ResolveNodeLatencyMs(JsonElement metricEl) =>
        ExtractDouble(metricEl, "latencyMs")
        ?? ExtractLatencyMs(metricEl, "gatewayToControlPlaneMs")
        ?? ExtractDouble(metricEl, "postgresLatencyMs")
        ?? ExtractDouble(metricEl, "redisLatencyMs");
}
