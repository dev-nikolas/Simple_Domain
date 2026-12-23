using System.Diagnostics;
using ControlPlane.Domain;
using ControlPlane.Endpoints;
using ControlPlane.Infrastructure.Docker;
using ControlPlane.Infrastructure.Postgres;
using Npgsql;

namespace ControlPlane.Infrastructure.Redis;

public sealed class ServerMetricsCollector : BackgroundService
{
    private readonly RedisCacheService _redis;
    private readonly IServerNodeRepository _nodes;
    private readonly DockerStatsService _dockerStats;
    private readonly NpgsqlDataSource? _pgDataSource;
    private readonly ILogger<ServerMetricsCollector> _logger;

    private static int _activeRequests;
    private (long Idle, long Total)? _prevCpuSample;
    private DateTimeOffset _lastReservationReapAt = DateTimeOffset.MinValue;
    private static readonly TimeSpan ReservationReapInterval = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan ReservationMaxAge = TimeSpan.FromMinutes(15);

    public static void TrackRequestStart() => Interlocked.Increment(ref _activeRequests);
    public static void TrackRequestEnd() => Interlocked.Decrement(ref _activeRequests);
    public static int ActiveRequests => Math.Max(0, Volatile.Read(ref _activeRequests));

    public ServerMetricsCollector(
        RedisCacheService redis,
        IServerNodeRepository nodes,
        DockerStatsService dockerStats,
        ILogger<ServerMetricsCollector> logger,
        NpgsqlDataSource? pgDataSource = null)
    {
        _redis = redis;
        _nodes = nodes;
        _dockerStats = dockerStats;
        _logger = logger;
        _pgDataSource = pgDataSource;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await CollectOnceAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogDebug(ex, "ServerMetricsCollector tick failed");
            }

            try
            {
                await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task CollectOnceAsync(CancellationToken ct)
    {
        var cpuPct = ReadCpuUsagePercent();
        var (memTotalMb, memUsedMb, memUsedPct) = ReadMemoryInfo();
        var (diskTotalGb, diskFreeGb, diskUsedPct) = ReadDiskInfo();
        var diskUsedGb = Math.Round(Math.Max(0, diskTotalGb - diskFreeGb), 2);

        var redisLatencyMs = await _redis.PingLatencyMsAsync();
        var redisInfo = await _redis.GetTelemetryInfoAsync();
        var pgStats = await CollectPostgresStatsAsync(ct);
        var dockerStats = await _dockerStats.CollectAsync(ct);
        var rssMemoryMb = Math.Round(Process.GetCurrentProcess().WorkingSet64 / (1024.0 * 1024.0), 1);
        var now = DateTimeOffset.UtcNow;

        var payload = new
        {
            nodeId = "control_plane",
            status = "online",
            cpuPercent = cpuPct,
            rssMemoryMb,
            activeRequests = ActiveRequests,
            memoryTotalMb = memTotalMb,
            memoryUsedMb = memUsedMb,
            memoryUsedPercent = memUsedPct,
            diskTotalGb = diskTotalGb,
            diskFreeGb = diskFreeGb,
            diskUsedGb = diskUsedGb,
            diskUsedPercent = diskUsedPct,
            postgresLatencyMs = pgStats.LatencyMs,
            redisLatencyMs = redisLatencyMs,
            collectedAt = now,
            recordedAt = now,
            latencyMs = pgStats.LatencyMs ?? redisLatencyMs
        };

        var serviceBreakdown = new
        {
            controlPlane = new
            {
                status = "online",
                rssMemoryMb,
                cpuPercent = cpuPct,
                activeRequests = ActiveRequests,
                memoryUsedMb = memUsedMb,
                memoryTotalMb = memTotalMb,
                memoryUsedPercent = memUsedPct,
                diskUsedGb = diskUsedGb,
                diskUsedPercent = diskUsedPct,
                recordedAt = now,
                reason = "ASP.NET Core (.NET 11) orchestration API, RBAC/JWT/HMAC auth, AES-256-GCM secrets, quota enforcement, and telemetry aggregation."
            },
            postgres = new
            {
                configured = _pgDataSource is not null,
                status = pgStats.Online ? "online" : (_pgDataSource is null ? "unconfigured" : "offline"),
                latencyMs = pgStats.LatencyMs,
                database = "relic_db",
                dbSizeMb = pgStats.DatabaseSizeMb,
                activeConnections = pgStats.ActiveConnections,
                maxConnections = 100,
                usersCount = pgStats.UsersCount,
                usageEventsCount = pgStats.UsageEventsCount,
                reason = "Primary relational store for users, subscriptions, quotas, model/cloud policies, server nodes, usage events, and audit logs."
            },
            redis = new
            {
                configured = _redis.IsConfigured,
                status = redisLatencyMs.HasValue ? "online" : (_redis.IsConfigured ? "offline" : "unconfigured"),
                latencyMs = redisLatencyMs,
                usedMemoryMb = redisInfo.UsedMemoryMb,
                maxMemoryMb = 256,
                keysCount = redisInfo.KeysCount,
                hitRatePercent = redisInfo.HitRatePercent,
                usedMemoryHuman = redisInfo.UsedMemoryHuman ?? "unknown",
                reason = "Low-latency distributed cache for sliding-window rate limiting, live node heartbeats, and cluster telemetry."
            },
            collectedAt = now
        };

        await _redis.SetJsonAsync("cluster:docker_stats", dockerStats, TimeSpan.FromSeconds(30));
        await _redis.SetJsonAsync("node:metrics:control_plane", payload, TimeSpan.FromSeconds(30));
        await _redis.SetJsonAsync("cluster:breakdown", serviceBreakdown, TimeSpan.FromSeconds(30));
        if (_nodes.GetById("control_plane") is null)
        {
            _nodes.Upsert(new ServerNode
            {
                Id = "control_plane",
                Name = "control_plane",
                Role = "control_plane",
                BaseUrl = "http://control_plane:4100",
                Region = "local",
                MaxConcurrency = 16,
                Status = "online",
                LastSeenAt = now,
                CreatedAt = now
            });
        }
        else
        {
            _nodes.UpdateLastSeen("control_plane", "online", now);
        }

        if (_pgDataSource is not null)
        {
            var snapshot = await ServersEndpoints.BuildServersSnapshotAsync(_pgDataSource, _nodes, _redis, ct);
            await _redis.SetJsonAsync("cluster:snapshot", snapshot, TimeSpan.FromSeconds(3));

            if (now - _lastReservationReapAt >= ReservationReapInterval)
            {
                _lastReservationReapAt = now;
                try
                {
                    var quotaStore = new PostgresQuotaStore(_pgDataSource);
                    var released = quotaStore.ReleaseExpiredReservations(ReservationMaxAge);
                    if (released > 0)
                    {
                        _logger.LogInformation("Released {ReleasedCount} expired quota reservations", released);
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    _logger.LogWarning(ex, "Failed to release expired quota reservations");
                }
            }
        }
    }

    private sealed record PostgresStats(
        bool Online,
        double? LatencyMs,
        double DatabaseSizeMb,
        long ActiveConnections,
        long UsersCount,
        long UsageEventsCount);

    private async Task<PostgresStats> CollectPostgresStatsAsync(CancellationToken ct)
    {
        if (_pgDataSource is null)
            return new PostgresStats(false, null, 0, 0, 0, 0);

        try
        {
            var sw = Stopwatch.StartNew();
            await using var conn = await _pgDataSource.OpenConnectionAsync(ct);
            await using (var pingCmd = new NpgsqlCommand("SELECT 1", conn))
                await pingCmd.ExecuteScalarAsync(ct);
            sw.Stop();
            var latencyMs = Math.Round(sw.Elapsed.TotalMilliseconds, 2);

            await using var statsCmd = new NpgsqlCommand("""
                SELECT
                    COALESCE((SELECT pg_database_size(datname) FROM pg_database WHERE datname = current_database()), 0),
                    (SELECT COUNT(*) FROM pg_stat_activity WHERE state = 'active'),
                    COALESCE((SELECT GREATEST(reltuples::bigint, 0) FROM pg_class WHERE oid = 'public.users'::regclass), 0),
                    COALESCE((SELECT GREATEST(reltuples::bigint, 0) FROM pg_class WHERE oid = 'public.usage_events'::regclass), 0)
                """, conn);
            await using var reader = await statsCmd.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct))
            {
                var dbBytes = reader.IsDBNull(0) ? 0L : reader.GetInt64(0);
                var activeConns = reader.IsDBNull(1) ? 0L : reader.GetInt64(1);
                var usersCount = reader.IsDBNull(2) ? 0L : reader.GetInt64(2);
                var usageCount = reader.IsDBNull(3) ? 0L : reader.GetInt64(3);
                return new PostgresStats(true, latencyMs, Math.Round(dbBytes / (1024.0 * 1024.0), 2), activeConns, usersCount, usageCount);
            }
            return new PostgresStats(true, latencyMs, 0, 0, 0, 0);
        }
        catch { return new PostgresStats(false, null, 0, 0, 0, 0); }
    }

    private double ReadCpuUsagePercent()
    {
        try
        {
            if (!File.Exists("/proc/stat")) return 0;
            var firstLine = File.ReadLines("/proc/stat").FirstOrDefault();
            if (string.IsNullOrWhiteSpace(firstLine) || !firstLine.StartsWith("cpu ", StringComparison.Ordinal))
                return 0;

            var parts = firstLine.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length < 5) return 0;

            long total = 0;
            for (var i = 1; i < parts.Length; i++)
            {
                if (long.TryParse(parts[i], out var v)) total += v;
            }
            var idle = long.TryParse(parts[4], out var idleVal) ? idleVal : 0;
            if (parts.Length > 5 && long.TryParse(parts[5], out var ioWait)) idle += ioWait;

            var current = (Idle: idle, Total: total);
            if (_prevCpuSample is null)
            {
                _prevCpuSample = current;
                return 0;
            }

            var prev = _prevCpuSample.Value;
            _prevCpuSample = current;

            var totalDelta = current.Total - prev.Total;
            var idleDelta = current.Idle - prev.Idle;
            if (totalDelta <= 0) return 0;

            var usage = (1.0 - (double)idleDelta / totalDelta) * 100.0;
            return Math.Round(Math.Clamp(usage, 0, 100), 1);
        }
        catch
        {
            return 0;
        }
    }

    private static (double TotalMb, double UsedMb, double UsedPct) ReadMemoryInfo()
    {
        try
        {
            if (!File.Exists("/proc/meminfo")) return (0, 0, 0);
            long totalKb = 0;
            long availKb = 0;
            foreach (var line in File.ReadLines("/proc/meminfo"))
            {
                if (line.StartsWith("MemTotal:", StringComparison.Ordinal))
                {
                    totalKb = ParseMemInfoKb(line);
                }
                else if (line.StartsWith("MemAvailable:", StringComparison.Ordinal))
                {
                    availKb = ParseMemInfoKb(line);
                }
                if (totalKb > 0 && availKb > 0) break;
            }
            if (totalKb <= 0) return (0, 0, 0);
            var usedKb = Math.Max(0, totalKb - availKb);
            var totalMb = Math.Round(totalKb / 1024.0, 1);
            var usedMb = Math.Round(usedKb / 1024.0, 1);
            var pct = Math.Round((double)usedKb * 100.0 / totalKb, 1);
            return (totalMb, usedMb, pct);
        }
        catch
        {
            return (0, 0, 0);
        }
    }

    private static long ParseMemInfoKb(string line)
    {
        var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length >= 2 && long.TryParse(parts[1], out var val) ? val : 0;
    }

    private static (double TotalGb, double FreeGb, double UsedPct) ReadDiskInfo()
    {
        try
        {
            var drive = DriveInfo.GetDrives().FirstOrDefault(d => d.IsReady && d.Name == "/")
                ?? DriveInfo.GetDrives().FirstOrDefault(d => d.IsReady);
            if (drive is null || drive.TotalSize <= 0) return (0, 0, 0);

            var totalGb = Math.Round(drive.TotalSize / (1024.0 * 1024.0 * 1024.0), 2);
            var freeGb = Math.Round(drive.AvailableFreeSpace / (1024.0 * 1024.0 * 1024.0), 2);
            var usedPct = Math.Round((double)(drive.TotalSize - drive.AvailableFreeSpace) * 100.0 / drive.TotalSize, 1);
            return (totalGb, freeGb, usedPct);
        }
        catch
        {
            return (0, 0, 0);
        }
    }
}
