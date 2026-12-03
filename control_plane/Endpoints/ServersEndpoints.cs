using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using Npgsql;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class ServersEndpoints
{
    public static void MapServersEndpoints(this WebApplication app, NpgsqlDataSource pgDataSource, string hmacSecret)
    {
        app.MapGet("/api/admin/servers", async (
            HttpContext ctx,
            AuthService auth,
            IServerNodeRepository nodesRepo,
            RedisCacheService redis) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            double? pgLatencyMs = null;
            string pgStatus = "offline";
            try
            {
                var sw = Stopwatch.StartNew();
                await using var conn = await pgDataSource.OpenConnectionAsync();
                await using var cmd = new NpgsqlCommand("SELECT 1", conn);
                await cmd.ExecuteScalarAsync();
                sw.Stop();
                pgLatencyMs = Math.Round(sw.Elapsed.TotalMilliseconds, 2);
                pgStatus = "online";
            }
            catch
            {
                pgStatus = "offline";
            }

            var redisLatencyMs = await redis.PingLatencyMsAsync();
            var redisStatus = !redis.IsConfigured ? "unconfigured" : (redisLatencyMs.HasValue ? "online" : "offline");

            var liveMetrics = await redis.GetAllMetricsByPrefixAsync("node:metrics:");
            var breakdown = await redis.GetJsonAsync<JsonElement?>("cluster:breakdown");
            var now = DateTimeOffset.UtcNow;

            var dbNodes = nodesRepo.GetAll();
            var nodes = dbNodes.Select(n =>
            {
                liveMetrics.TryGetValue(n.Id, out var metricEl);
                var hasMetrics = metricEl.ValueKind != JsonValueKind.Undefined && metricEl.ValueKind != JsonValueKind.Null;
                var isRecent = n.LastSeenAt.HasValue && (now - n.LastSeenAt.Value).TotalSeconds <= 35;
                var effectiveStatus = (hasMetrics || isRecent) ? "online" : n.Status;
                if (!hasMetrics && !isRecent && effectiveStatus == "online")
                {
                    effectiveStatus = "offline";
                }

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
                    metrics = hasMetrics ? (object)metricEl : null
                };
            }).ToList();

            liveMetrics.TryGetValue("agentic_gateway", out var gatewayMetric);
            var interServiceLatencies = new
            {
                controlPlaneToPostgresMs = pgLatencyMs,
                controlPlaneToRedisMs = redisLatencyMs,
                gatewayToControlPlaneMs = ExtractLatencyMs(gatewayMetric, "gatewayToControlPlaneMs"),
                gatewayToEngineMs = ExtractLatencyMs(gatewayMetric, "gatewayToEngineMs"),
                gatewayToRedisMs = ExtractLatencyMs(gatewayMetric, "gatewayToRedisMs"),
                gatewayToMcpMs = ExtractLatencyMs(gatewayMetric, "gatewayToMcpMs")
            };

            object serviceBreakdown = breakdown is { ValueKind: JsonValueKind.Object } b
                ? b
                : new
                {
                    controlPlane = new
                    {
                        status = "online",
                        reason = "ASP.NET Core (.NET 11) orchestration API, RBAC/JWT/HMAC auth, AES-256-GCM secrets, quota enforcement, and telemetry aggregation."
                    },
                    postgres = new
                    {
                        configured = true,
                        status = pgStatus,
                        latencyMs = pgLatencyMs,
                        database = "relic_db",
                        reason = "Primary relational store for users, subscriptions, quotas, model/cloud policies, server nodes, usage events, and audit logs."
                    },
                    redis = new
                    {
                        configured = redis.IsConfigured,
                        status = redisStatus,
                        latencyMs = redisLatencyMs,
                        reason = "Low-latency distributed cache for sliding-window rate limiting, live node heartbeats, and cluster telemetry."
                    }
                };

            return Results.Ok(new
            {
                services = new
                {
                    postgres = new { configured = true, status = pgStatus, latencyMs = pgLatencyMs },
                    redis = new { configured = redis.IsConfigured, status = redisStatus, latencyMs = redisLatencyMs },
                    controlPlane = new { status = "online" }
                },
                serviceBreakdown,
                interServiceLatencies,
                nodes
            });
        });

        app.MapPost("/api/admin/servers", async (
            HttpContext ctx,
            AuthService auth,
            IServerNodeRepository nodesRepo,
            IAuditRepository audit) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var body = await ctx.Request.ReadFromJsonAsync<RegisterServerNodeRequest>();
            if (body is null || string.IsNullOrWhiteSpace(body.Name) || string.IsNullOrWhiteSpace(body.Role))
                return Results.BadRequest(new { error = "name and role are required." });

            var nodeToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
            var node = new ServerNode
            {
                Id = $"node_{Guid.NewGuid():N}"[..16],
                Name = body.Name.Trim(),
                Role = body.Role.Trim().ToLowerInvariant(),
                BaseUrl = body.BaseUrl?.Trim() ?? string.Empty,
                Region = string.IsNullOrWhiteSpace(body.Region) ? "local" : body.Region.Trim(),
                MaxConcurrency = Math.Clamp(body.MaxConcurrency ?? 4, 1, 1024),
                TokenHash = Sha256Hex(nodeToken),
                Status = "offline",
                CreatedAt = DateTimeOffset.UtcNow
            };

            nodesRepo.Upsert(node);
            audit.Append(new AuditEntry
            {
                Id = $"aud_{Guid.NewGuid():N}"[..16],
                Timestamp = DateTimeOffset.UtcNow,
                Action = "admin.server.create",
                ActorId = caller.Id,
                TargetId = node.Id,
                IpAddress = GetClientIp(ctx),
                Success = true,
                Detail = $"name={node.Name}, role={node.Role}, region={node.Region}"
            });

            return Results.Created($"/api/admin/servers/{node.Id}", new
            {
                node = new
                {
                    id = node.Id,
                    name = node.Name,
                    role = node.Role,
                    baseUrl = node.BaseUrl,
                    region = node.Region,
                    maxConcurrency = node.MaxConcurrency,
                    status = node.Status,
                    lastSeenAt = node.LastSeenAt,
                    createdAt = node.CreatedAt
                },
                nodeToken
            });
        });

        app.MapDelete("/api/admin/servers/{id}", async (
            string id,
            HttpContext ctx,
            AuthService auth,
            IServerNodeRepository nodesRepo,
            RedisCacheService redis,
            IAuditRepository audit) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var deleted = nodesRepo.Delete(id);
            if (!deleted) return Results.NotFound(new { error = "Server node not found." });

            await redis.DeleteAsync($"node:metrics:{id}");
            audit.Append(new AuditEntry
            {
                Id = $"aud_{Guid.NewGuid():N}"[..16],
                Timestamp = DateTimeOffset.UtcNow,
                Action = "admin.server.delete",
                ActorId = caller.Id,
                TargetId = id,
                IpAddress = GetClientIp(ctx),
                Success = true
            });

            return Results.Ok(new { deleted = true, id });
        });

        app.MapPost("/api/servers/heartbeat", async (
            HttpContext ctx,
            IServerNodeRepository nodesRepo,
            RedisCacheService redis) =>
        {
            var providedToken = ctx.Request.Headers["X-Node-Token"].FirstOrDefault()?.Trim();
            if (string.IsNullOrWhiteSpace(providedToken))
                providedToken = ctx.Request.Headers["x-service-token"].FirstOrDefault()?.Trim();
            if (string.IsNullOrWhiteSpace(providedToken))
            {
                var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault()?.Trim();
                if (!string.IsNullOrWhiteSpace(authHeader) &&
                    authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
                {
                    providedToken = authHeader["Bearer ".Length..].Trim();
                }
            }
            if (string.IsNullOrWhiteSpace(providedToken))
                return Results.Unauthorized();

            var tokenHash = Sha256Hex(providedToken);
            var matchedNode = nodesRepo.GetByTokenHash(tokenHash);
            var isSharedSecret = CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(providedToken),
                Encoding.UTF8.GetBytes(hmacSecret));

            if (matchedNode is null && !isSharedSecret)
                return Results.Unauthorized();

            JsonElement body;
            try
            {
                body = await ctx.Request.ReadFromJsonAsync<JsonElement>();
            }
            catch (JsonException)
            {
                return Results.BadRequest(new { error = "Invalid JSON payload." });
            }

            var bodyNodeId = GetOptionalString(body, "nodeId");
            var nodeId = matchedNode?.Id ?? bodyNodeId;
            if (string.IsNullOrWhiteSpace(nodeId))
                return Results.BadRequest(new { error = "nodeId is required." });

            var now = DateTimeOffset.UtcNow;
            if (matchedNode is null && nodesRepo.GetById(nodeId) is null)
            {
                var role = GetOptionalString(body, "role")?.ToLowerInvariant() ?? "worker";
                var name = GetOptionalString(body, "name") ?? nodeId;
                var baseUrl = GetOptionalString(body, "baseUrl") ?? string.Empty;
                var region = GetOptionalString(body, "region") ?? "local";
                var maxConcurrency = body.ValueKind == JsonValueKind.Object &&
                                     body.TryGetProperty("maxConcurrency", out var mcEl) &&
                                     mcEl.ValueKind == JsonValueKind.Number &&
                                     mcEl.TryGetInt32(out var mcVal)
                    ? Math.Clamp(mcVal, 1, 1024)
                    : 16;

                nodesRepo.Upsert(new ServerNode
                {
                    Id = nodeId,
                    Name = name,
                    Role = role,
                    BaseUrl = baseUrl,
                    Region = region,
                    MaxConcurrency = maxConcurrency,
                    Status = "online",
                    LastSeenAt = now,
                    CreatedAt = now
                });
            }
            else
            {
                nodesRepo.UpdateLastSeen(nodeId, "online", now);
            }

            await redis.SetJsonAsync($"node:metrics:{nodeId}", body, TimeSpan.FromSeconds(30));

            return Results.Ok(new { ok = true, nodeId, lastSeenAt = now });
        });
    }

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

    private static double? ExtractLatencyMs(JsonElement root, string propertyName)
    {
        if (root.ValueKind != JsonValueKind.Object) return null;

        if (root.TryGetProperty(propertyName, out var el) && el.ValueKind == JsonValueKind.Number)
            return Math.Round(el.GetDouble(), 2);

        foreach (var nestedName in new[] { "interServiceLatencies", "latencies" })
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
}
