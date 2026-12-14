using System.Text;
using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresAuditRepository : IAuditRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresAuditRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public void Append(AuditEntry entry)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO audit_logs (id, timestamp, action, actor_id, target_id, ip_address, success, detail)
            VALUES (@id, @timestamp, @action, @actor_id, @target_id, @ip_address, @success, @detail)
            ON CONFLICT (id) DO NOTHING;
            """, conn);
        cmd.Parameters.AddWithValue("id", entry.Id);
        cmd.Parameters.AddWithValue("timestamp", entry.Timestamp);
        cmd.Parameters.AddWithValue("action", entry.Action);
        cmd.Parameters.AddWithValue("actor_id", entry.ActorId);
        cmd.Parameters.AddWithValue("target_id", (object?)entry.TargetId ?? DBNull.Value);
        cmd.Parameters.AddWithValue("ip_address", (object?)entry.IpAddress ?? DBNull.Value);
        cmd.Parameters.AddWithValue("success", entry.Success);
        cmd.Parameters.AddWithValue("detail", (object?)entry.Detail ?? DBNull.Value);
        cmd.ExecuteNonQuery();
    }

    public AuditQueryPage Query(AuditQueryFilter filter)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 500);
        var offset = (page - 1) * pageSize;

        var where = new StringBuilder("WHERE 1=1");
        if (!string.IsNullOrWhiteSpace(filter.UserId)) where.Append(" AND actor_id = @userId");
        if (!string.IsNullOrWhiteSpace(filter.Action)) where.Append(" AND action ILIKE @action");
        if (filter.From.HasValue) where.Append(" AND timestamp >= @from");
        if (filter.To.HasValue) where.Append(" AND timestamp <= @to");

        using var conn = _dataSource.OpenConnection();
        int total;
        using (var countCmd = new NpgsqlCommand($"SELECT COUNT(*)::int FROM audit_logs {where}", conn))
        {
            BindFilterParams(countCmd, filter);
            total = (int)(countCmd.ExecuteScalar() ?? 0);
        }

        var items = new List<AuditEntry>();
        using (var dataCmd = new NpgsqlCommand($"""
            SELECT id, timestamp, action, actor_id, target_id, ip_address, success, detail
            FROM audit_logs
            {where}
            ORDER BY timestamp DESC
            LIMIT @limit OFFSET @offset
            """, conn))
        {
            BindFilterParams(dataCmd, filter);
            dataCmd.Parameters.AddWithValue("limit", pageSize);
            dataCmd.Parameters.AddWithValue("offset", offset);
            using var reader = dataCmd.ExecuteReader();
            while (reader.Read())
            {
                items.Add(new AuditEntry
                {
                    Id = reader.GetString(0),
                    Timestamp = reader.GetFieldValue<DateTimeOffset>(1),
                    Action = reader.GetString(2),
                    ActorId = reader.GetString(3),
                    TargetId = reader.IsDBNull(4) ? null : reader.GetString(4),
                    IpAddress = reader.IsDBNull(5) ? null : reader.GetString(5),
                    Success = reader.GetBoolean(6),
                    Detail = reader.IsDBNull(7) ? null : reader.GetString(7)
                });
            }
        }

        return new AuditQueryPage(items, total, page, pageSize);
    }

    private static void BindFilterParams(NpgsqlCommand cmd, AuditQueryFilter filter)
    {
        if (!string.IsNullOrWhiteSpace(filter.UserId))
            cmd.Parameters.AddWithValue("userId", filter.UserId.Trim());
        if (!string.IsNullOrWhiteSpace(filter.Action))
            cmd.Parameters.AddWithValue("action", $"%{filter.Action.Trim()}%");
        if (filter.From.HasValue)
            cmd.Parameters.AddWithValue("from", filter.From.Value);
        if (filter.To.HasValue)
            cmd.Parameters.AddWithValue("to", filter.To.Value);
    }
}
