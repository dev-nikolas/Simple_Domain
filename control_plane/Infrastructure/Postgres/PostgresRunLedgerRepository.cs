using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresRunLedgerRepository : IRunLedgerRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresRunLedgerRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public List<RunLedgerEntry> List(string? userId)
    {
        var list = new List<RunLedgerEntry>();
        using var conn = _dataSource.OpenConnection();
        var sql = string.IsNullOrWhiteSpace(userId)
            ? """
              SELECT id, user_id, action_type, target, diff_preview, status,
                     rollback_available, rollback_ref, approved_by, rejection_reason,
                     created_at, updated_at
              FROM run_ledger
              ORDER BY created_at DESC
              LIMIT 200
              """
            : """
              SELECT id, user_id, action_type, target, diff_preview, status,
                     rollback_available, rollback_ref, approved_by, rejection_reason,
                     created_at, updated_at
              FROM run_ledger
              WHERE user_id = @userId
              ORDER BY created_at DESC
              LIMIT 200
              """;
        using var cmd = new NpgsqlCommand(sql, conn);
        if (!string.IsNullOrWhiteSpace(userId))
            cmd.Parameters.AddWithValue("userId", userId);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
            list.Add(ReadRow(reader));
        return list;
    }

    public RunLedgerEntry? GetById(string id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, user_id, action_type, target, diff_preview, status,
                   rollback_available, rollback_ref, approved_by, rejection_reason,
                   created_at, updated_at
            FROM run_ledger
            WHERE id = @id
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRow(reader) : null;
    }

    public void Create(RunLedgerEntry e)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO run_ledger (
                id, user_id, action_type, target, diff_preview, status,
                rollback_available, rollback_ref, approved_by, rejection_reason, created_at, updated_at
            )
            VALUES (
                @id, @userId, @actionType, @target, @diff, @status,
                @rbAvail, @rbRef, @approvedBy, @rejReason, @createdAt, @updatedAt
            )
            """, conn);
        cmd.Parameters.AddWithValue("id", e.Id);
        cmd.Parameters.AddWithValue("userId", e.UserId);
        cmd.Parameters.AddWithValue("actionType", e.ActionType);
        cmd.Parameters.AddWithValue("target", e.Target);
        cmd.Parameters.AddWithValue("diff", e.DiffPreview);
        cmd.Parameters.AddWithValue("status", e.Status);
        cmd.Parameters.AddWithValue("rbAvail", e.RollbackAvailable);
        cmd.Parameters.AddWithValue("rbRef", e.RollbackRef);
        cmd.Parameters.AddWithValue("approvedBy", (object?)e.ApprovedBy ?? DBNull.Value);
        cmd.Parameters.AddWithValue("rejReason", (object?)e.RejectionReason ?? DBNull.Value);
        cmd.Parameters.AddWithValue("createdAt", e.CreatedAt);
        cmd.Parameters.AddWithValue("updatedAt", e.UpdatedAt);
        cmd.ExecuteNonQuery();
    }

    public bool UpdateStatus(string id, string newStatus, string? approvedBy = null, string? rejectionReason = null)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            UPDATE run_ledger
            SET status = @status,
                approved_by = COALESCE(@approvedBy, approved_by),
                rejection_reason = COALESCE(@rejReason, rejection_reason),
                updated_at = NOW()
            WHERE id = @id
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("status", newStatus);
        cmd.Parameters.AddWithValue("approvedBy", (object?)approvedBy ?? DBNull.Value);
        cmd.Parameters.AddWithValue("rejReason", (object?)rejectionReason ?? DBNull.Value);
        return cmd.ExecuteNonQuery() > 0;
    }

    private static RunLedgerEntry ReadRow(NpgsqlDataReader r) => new()
    {
        Id = r.GetString(0),
        UserId = r.GetString(1),
        ActionType = r.GetString(2),
        Target = r.GetString(3),
        DiffPreview = r.GetString(4),
        Status = r.GetString(5),
        RollbackAvailable = r.GetBoolean(6),
        RollbackRef = r.GetString(7),
        ApprovedBy = r.IsDBNull(8) ? null : r.GetString(8),
        RejectionReason = r.IsDBNull(9) ? null : r.GetString(9),
        CreatedAt = r.GetFieldValue<DateTimeOffset>(10),
        UpdatedAt = r.GetFieldValue<DateTimeOffset>(11)
    };
}
