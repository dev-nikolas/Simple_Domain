using System.Text.Json;
using System.Text.Json.Nodes;
using ControlPlane.Infrastructure.Docker;
using ControlPlane.Infrastructure.Redis;

namespace ControlPlane.Endpoints;

public static partial class ServersEndpoints
{
    private static JsonObject BuildServiceBreakdown(
        JsonElement? breakdown,
        List<DockerContainerStat> dockerContainers,
        string pgStatus,
        double? pgLatencyMs,
        RedisCacheService redis,
        string redisStatus,
        double? redisLatencyMs,
        string gatewayStatus,
        double? gwToCpMs,
        JsonElement gatewayMetric,
        string relicEngineStatus,
        double? gwToEngMs,
        EngineHeartbeatMetrics engineMetrics,
        string nowIso)
    {
        JsonObject root;
        if (breakdown is { ValueKind: JsonValueKind.Object } b)
        {
            root = JsonNode.Parse(b.GetRawText())?.AsObject() ?? new JsonObject();
        }
        else
        {
            root = new JsonObject
            {
                ["controlPlane"] = new JsonObject
                {
                    ["status"] = "ok",
                    ["reason"] = "ASP.NET Core (.NET 11) orchestration API, RBAC/JWT/HMAC auth, AES-256-GCM secrets, quota enforcement, and telemetry aggregation."
                },
                ["postgres"] = new JsonObject
                {
                    ["configured"] = true,
                    ["status"] = pgStatus,
                    ["latencyMs"] = ToJsonNum(pgLatencyMs),
                    ["database"] = "relic_db",
                    ["reason"] = "Primary relational store for users, subscriptions, quotas, model/cloud policies, server nodes, usage events, and audit logs."
                },
                ["redis"] = new JsonObject
                {
                    ["configured"] = redis.IsConfigured,
                    ["status"] = redisStatus,
                    ["latencyMs"] = ToJsonNum(redisLatencyMs),
                    ["reason"] = "Low-latency distributed cache for sliding-window rate limiting, live node heartbeats, and cluster telemetry."
                }
            };
        }

        var engineContainer = dockerContainers.FirstOrDefault(c =>
            string.Equals(c.Name, "relic_engine_local", StringComparison.OrdinalIgnoreCase) ||
            c.Name.Contains("relic_engine", StringComparison.OrdinalIgnoreCase));
        var gatewayContainer = dockerContainers.FirstOrDefault(c =>
            string.Equals(c.Name, "agentic_gateway", StringComparison.OrdinalIgnoreCase) ||
            c.Name.Contains("gateway", StringComparison.OrdinalIgnoreCase));

        var activeSseStreams = ExtractInt(gatewayMetric, "activeSseStreams", "gateway")
            ?? ExtractInt(gatewayMetric, "active_sse_streams", "gateway");
        var mcpToolsCount = ExtractInt(gatewayMetric, "mcpToolsCount", "gateway")
            ?? ExtractInt(gatewayMetric, "mcp_tools_count", "gateway");
        var gwCpuPercent = gatewayContainer?.CpuPercent
            ?? ExtractDouble(gatewayMetric, "cpuPercent", "gateway");
        var gwRssMemoryMb = gatewayContainer?.MemoryUsedMb
            ?? ExtractDouble(gatewayMetric, "rssMemoryMb", "gateway")
            ?? ExtractDouble(gatewayMetric, "memoryUsedMb", "gateway");

        root["gateway"] = new JsonObject
        {
            ["status"] = gatewayStatus,
            ["activeSseStreams"] = ToJsonInt(activeSseStreams),
            ["mcpToolsCount"] = ToJsonInt(mcpToolsCount),
            ["cpuPercent"] = ToJsonNum(gwCpuPercent),
            ["rssMemoryMb"] = ToJsonNum(gwRssMemoryMb),
            ["latencyMs"] = ToJsonNum(gwToCpMs),
            ["lastCheckedAt"] = nowIso,
            ["reason"] = "Agentic SSE/MCP gateway active streams, MCP tool registry, and container resource usage."
        };

        var engineBreakdown = new JsonObject
        {
            ["status"] = relicEngineStatus,
            ["activeModel"] = engineMetrics.ActiveModel is not null ? JsonValue.Create(engineMetrics.ActiveModel) : null,
            ["vramMb"] = ToJsonNum(engineMetrics.VramMb),
            ["queueDepth"] = ToJsonInt(engineMetrics.QueueDepth),
            ["slotsBusy"] = ToJsonInt(engineMetrics.SlotsBusy),
            ["slotsTotal"] = ToJsonInt(engineMetrics.SlotsTotal),
            ["tokPerSec"] = ToJsonNum(engineMetrics.TokPerSec),
            ["rssMemoryMb"] = ToJsonNum(engineContainer?.MemoryUsedMb),
            ["latencyMs"] = ToJsonNum(gwToEngMs),
            ["lastCheckedAt"] = nowIso,
            ["reason"] = "RELIC C99/GGUF inference engine VRAM, queue depth, active slots, and token throughput reported by heartbeat."
        };
        root["engine"] = engineBreakdown;
        root["relicEngine"] = engineBreakdown.DeepClone();

        return root;
    }

    private static JsonNode? ToJsonNum(double? val) => val.HasValue ? JsonValue.Create(val.Value) : null;
    private static JsonNode? ToJsonInt(int? val) => val.HasValue ? JsonValue.Create(val.Value) : null;

    private static string? GetOptionalString(JsonElement root, string propertyName)
    {
        if (root.ValueKind == JsonValueKind.Object &&
            root.TryGetProperty(propertyName, out var el) &&
            el.ValueKind == JsonValueKind.String)
        {
            var val = el.GetString()?.Trim();
            return string.IsNullOrWhiteSpace(val) ? null : val;
        }
        return null;
    }

    private static string? GetNestedString(JsonElement root, string propertyName, params string[] nestedObjects)
    {
        var direct = GetOptionalString(root, propertyName);
        if (direct is not null) return direct;
        if (root.ValueKind != JsonValueKind.Object) return null;

        foreach (var nestedName in nestedObjects)
        {
            if (root.TryGetProperty(nestedName, out var nested))
            {
                var val = GetOptionalString(nested, propertyName);
                if (val is not null) return val;
            }
        }
        return null;
    }

    private static double? ExtractLatencyMs(JsonElement root, string propertyName) =>
        ExtractDouble(root, propertyName, "interServiceLatencies", "latencies");

    private static double? ExtractDouble(JsonElement root, string propertyName, params string[] nestedObjects)
    {
        if (root.ValueKind != JsonValueKind.Object) return null;

        if (root.TryGetProperty(propertyName, out var el) && el.ValueKind == JsonValueKind.Number)
            return Math.Round(el.GetDouble(), 2);

        foreach (var nestedName in nestedObjects)
        {
            if (root.TryGetProperty(nestedName, out var nested) &&
                nested.ValueKind == JsonValueKind.Object &&
                nested.TryGetProperty(propertyName, out var nestedEl) &&
                nestedEl.ValueKind == JsonValueKind.Number)
            {
                return Math.Round(nestedEl.GetDouble(), 2);
            }
        }

        return null;
    }

    private static int? ExtractInt(JsonElement root, string propertyName, params string[] nestedObjects)
    {
        if (root.ValueKind != JsonValueKind.Object) return null;

        if (root.TryGetProperty(propertyName, out var el) &&
            el.ValueKind == JsonValueKind.Number &&
            el.TryGetInt32(out var val))
            return val;

        foreach (var nestedName in nestedObjects)
        {
            if (root.TryGetProperty(nestedName, out var nested) &&
                nested.ValueKind == JsonValueKind.Object &&
                nested.TryGetProperty(propertyName, out var nestedEl) &&
                nestedEl.ValueKind == JsonValueKind.Number &&
                nestedEl.TryGetInt32(out var nestedVal))
            {
                return nestedVal;
            }
        }

        return null;
    }

    private static bool? ExtractBool(JsonElement root, string propertyName)
    {
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty(propertyName, out var el))
            return null;

        return el.ValueKind switch
        {
            JsonValueKind.True => true,
            JsonValueKind.False => false,
            _ => null
        };
    }
}
