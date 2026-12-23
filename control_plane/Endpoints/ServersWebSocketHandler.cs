using System.Net.WebSockets;
using System.Text.Json;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Redis;
using Npgsql;

namespace ControlPlane.Endpoints;

public static partial class ServersEndpoints
{
    private static readonly JsonSerializerOptions WsJsonOptions = new(JsonSerializerDefaults.Web);

    private static async Task StreamSnapshotsAsync(
        WebSocket ws,
        NpgsqlDataSource pgDataSource,
        IServerNodeRepository nodesRepo,
        RedisCacheService redis,
        CancellationToken requestAborted)
    {
        using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(requestAborted);
        var ct = linkedCts.Token;

        var receiveTask = Task.Run(async () =>
        {
            var buffer = new byte[256];
            try
            {
                while (ws.State == WebSocketState.Open && !ct.IsCancellationRequested)
                {
                    var result = await ws.ReceiveAsync(buffer, ct);
                    if (result.MessageType == WebSocketMessageType.Close)
                    {
                        await linkedCts.CancelAsync();
                        break;
                    }
                }
            }
            catch
            {
                await linkedCts.CancelAsync();
            }
        }, CancellationToken.None);

        try
        {
            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(2));
            do
            {
                if (ws.State != WebSocketState.Open || ct.IsCancellationRequested) break;

                var snapshot = await GetOrBuildServersSnapshotAsync(pgDataSource, nodesRepo, redis, ct);
                var payload = JsonSerializer.SerializeToUtf8Bytes(snapshot, WsJsonOptions);
                await ws.SendAsync(payload, WebSocketMessageType.Text, endOfMessage: true, ct);
            }
            while (await timer.WaitForNextTickAsync(ct));
        }
        catch (OperationCanceledException)
        {
        }
        catch (WebSocketException)
        {
        }
        finally
        {
            await linkedCts.CancelAsync();
            try { await receiveTask; } catch { }

            if (ws.State is WebSocketState.Open or WebSocketState.CloseReceived)
            {
                try
                {
                    await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "Closed", CancellationToken.None);
                }
                catch
                {
                }
            }
        }
    }

    private static string? ExtractServiceToken(HttpContext ctx)
    {
        var token = ctx.Request.Headers["X-Node-Token"].FirstOrDefault()?.Trim();
        if (!string.IsNullOrWhiteSpace(token)) return token;

        token = ctx.Request.Headers["x-service-token"].FirstOrDefault()?.Trim();
        if (!string.IsNullOrWhiteSpace(token)) return token;

        var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault()?.Trim();
        if (!string.IsNullOrWhiteSpace(authHeader) &&
            authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return authHeader["Bearer ".Length..].Trim();
        }
        return null;
    }

    private static void UpsertHeartbeatNode(
        IServerNodeRepository nodesRepo,
        ServerNode? matchedNode,
        string nodeId,
        JsonElement body,
        DateTimeOffset now)
    {
        if (matchedNode is null && nodesRepo.GetById(nodeId) is null)
        {
            var maxConcurrency = body.ValueKind == JsonValueKind.Object &&
                                 body.TryGetProperty("maxConcurrency", out var mcEl) &&
                                 mcEl.ValueKind == JsonValueKind.Number &&
                                 mcEl.TryGetInt32(out var mcVal)
                ? Math.Clamp(mcVal, 1, 1024)
                : 16;

            nodesRepo.Upsert(new ServerNode
            {
                Id = nodeId,
                Name = GetOptionalString(body, "name") ?? nodeId,
                Role = GetOptionalString(body, "role")?.ToLowerInvariant() ?? "worker",
                BaseUrl = GetOptionalString(body, "baseUrl") ?? string.Empty,
                Region = GetOptionalString(body, "region") ?? "local",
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
    }
}
