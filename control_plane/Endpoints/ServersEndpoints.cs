using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using Npgsql;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static partial class ServersEndpoints
{
    public static void MapServersEndpoints(this WebApplication app, NpgsqlDataSource pgDataSource, string hmacSecret)
    {
        app.MapGet("/health", () => Results.Ok(new { status = "ok", service = "control_plane" }));

        app.MapGet("/ready", async (RedisCacheService redis) =>
        {
            var (pgStatus, _) = await CheckPostgresAsync(pgDataSource, CancellationToken.None);
            var pgOk = pgStatus == "ok";
            var redisLatencyMs = await redis.PingLatencyMsAsync();
            var redisOk = !redis.IsConfigured || redisLatencyMs.HasValue;
            var ready = pgOk && redisOk;
            var body = new { status = ready ? "ready" : "not_ready" };

            return ready
                ? Results.Ok(body)
                : Results.Json(body, statusCode: StatusCodes.Status503ServiceUnavailable);
        });

        app.MapGet("/api/admin/servers", async (
            HttpContext ctx,
            AuthService auth,
            IServerNodeRepository nodesRepo,
            RedisCacheService redis) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            var snapshot = await BuildServersSnapshotAsync(pgDataSource, nodesRepo, redis, ctx.RequestAborted);
            return Results.Ok(snapshot);
        });

        app.MapGet("/ws/servers", async (
            HttpContext ctx,
            IServerNodeRepository nodesRepo,
            RedisCacheService redis) =>
        {
            var ticket = ctx.Request.Query["ticket"].FirstOrDefault()?.Trim();
            if (string.IsNullOrWhiteSpace(ticket))
                return Results.Unauthorized();

            var ticketPayload = await redis.ConsumeOnceAsync<WsTicketPayload>($"ws:ticket:{ticket}");
            if (ticketPayload is null)
                return Results.Unauthorized();

            if (!string.Equals(ticketPayload.Role, "admin", StringComparison.OrdinalIgnoreCase))
                return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            if (!ctx.WebSockets.IsWebSocketRequest)
                return Results.BadRequest(new { error = "WebSocket connection expected." });

            using var ws = await ctx.WebSockets.AcceptWebSocketAsync();
            await StreamSnapshotsAsync(ws, pgDataSource, nodesRepo, redis, ctx.RequestAborted);
            return Results.Empty;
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
            var providedToken = ExtractServiceToken(ctx);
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

            var nodeId = matchedNode?.Id ?? GetOptionalString(body, "nodeId");
            if (string.IsNullOrWhiteSpace(nodeId))
                return Results.BadRequest(new { error = "nodeId is required." });

            var now = DateTimeOffset.UtcNow;
            UpsertHeartbeatNode(nodesRepo, matchedNode, nodeId, body, now);
            await redis.SetJsonAsync($"node:metrics:{nodeId}", body, TimeSpan.FromSeconds(30));

            return Results.Ok(new { ok = true, nodeId, lastSeenAt = now });
        });
    }
}
