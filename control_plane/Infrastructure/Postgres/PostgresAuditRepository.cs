using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresAuditRepository : IAuditRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresAuditRepository(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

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
}
