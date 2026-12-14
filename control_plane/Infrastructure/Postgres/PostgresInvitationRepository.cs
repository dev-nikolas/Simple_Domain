using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresInvitationRepository : IInvitationRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresInvitationRepository(NpgsqlDataSource dataSource) => _dataSource = dataSource;

    public List<UserInvitation> ListAll()
    {
        var list = new List<UserInvitation>();
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, email, role, token_hash, cloud_access, token_limit, invited_by,
                   expires_at, used_at, revoked_at, created_at
            FROM user_invitations
            ORDER BY created_at DESC
            """, conn);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
            list.Add(ReadRow(reader));
        return list;
    }

    public UserInvitation? GetById(Guid id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, email, role, token_hash, cloud_access, token_limit, invited_by,
                   expires_at, used_at, revoked_at, created_at
            FROM user_invitations
            WHERE id = @id
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRow(reader) : null;
    }

    public UserInvitation? FindByTokenHash(string tokenHash)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            SELECT id, email, role, token_hash, cloud_access, token_limit, invited_by,
                   expires_at, used_at, revoked_at, created_at
            FROM user_invitations
            WHERE token_hash = @hash
            LIMIT 1
            """, conn);
        cmd.Parameters.AddWithValue("hash", tokenHash);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRow(reader) : null;
    }

    public void Create(UserInvitation inv)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO user_invitations (
                id, email, role, token_hash, cloud_access, token_limit, invited_by, expires_at, created_at
            )
            VALUES (@id, @email, @role, @hash, @cloudAccess, @tokenLimit, @invitedBy, @expiresAt, @createdAt)
            """, conn);
        cmd.Parameters.AddWithValue("id", inv.Id);
        cmd.Parameters.AddWithValue("email", inv.Email);
        cmd.Parameters.AddWithValue("role", inv.Role);
        cmd.Parameters.AddWithValue("hash", inv.TokenHash);
        cmd.Parameters.AddWithValue("cloudAccess", inv.CloudAccess);
        cmd.Parameters.AddWithValue("tokenLimit", (object?)inv.TokenLimit ?? DBNull.Value);
        cmd.Parameters.AddWithValue("invitedBy", inv.InvitedBy);
        cmd.Parameters.AddWithValue("expiresAt", inv.ExpiresAt);
        cmd.Parameters.AddWithValue("createdAt", inv.CreatedAt);
        cmd.ExecuteNonQuery();
    }

    public bool Revoke(Guid id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "UPDATE user_invitations SET revoked_at = NOW() WHERE id = @id AND used_at IS NULL AND revoked_at IS NULL",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    public bool AcceptAtomic(Guid invitationId, User newUser, AuditEntry auditEntry)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        using (var markCmd = new NpgsqlCommand("""
            UPDATE user_invitations
            SET used_at = NOW()
            WHERE id = @id AND used_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
            """, conn, tx))
        {
            markCmd.Parameters.AddWithValue("id", invitationId);
            if (markCmd.ExecuteNonQuery() != 1)
            {
                tx.Rollback();
                return false;
            }
        }

        using (var userCmd = new NpgsqlCommand("""
            INSERT INTO users (
                id, email, name, password_hash, role, cloud_access, token_limit,
                active_account, must_change_password, token_version, language,
                avatar_url, email_verified, created_at
            )
            VALUES (
                @id, @email, @name, @pwd, @role, @cloud, @limit,
                TRUE, FALSE, 1, @lang, '', TRUE, @createdAt
            )
            """, conn, tx))
        {
            userCmd.Parameters.AddWithValue("id", newUser.Id);
            userCmd.Parameters.AddWithValue("email", newUser.Email);
            userCmd.Parameters.AddWithValue("name", newUser.Name);
            userCmd.Parameters.AddWithValue("pwd", newUser.PasswordHash);
            userCmd.Parameters.AddWithValue("role", newUser.Role);
            userCmd.Parameters.AddWithValue("cloud", newUser.CloudAccess);
            userCmd.Parameters.AddWithValue("limit", (object?)newUser.TokenLimit ?? DBNull.Value);
            userCmd.Parameters.AddWithValue("lang", newUser.Language);
            userCmd.Parameters.AddWithValue("createdAt", newUser.CreatedAt);
            userCmd.ExecuteNonQuery();
        }

        using (var audCmd = new NpgsqlCommand("""
            INSERT INTO audit_logs (id, timestamp, action, actor_id, target_id, ip_address, success, detail)
            VALUES (@id, @ts, @action, @actorId, @targetId, @ip, @success, @detail)
            """, conn, tx))
        {
            audCmd.Parameters.AddWithValue("id", auditEntry.Id);
            audCmd.Parameters.AddWithValue("ts", auditEntry.Timestamp);
            audCmd.Parameters.AddWithValue("action", auditEntry.Action);
            audCmd.Parameters.AddWithValue("actorId", auditEntry.ActorId);
            audCmd.Parameters.AddWithValue("targetId", (object?)auditEntry.TargetId ?? DBNull.Value);
            audCmd.Parameters.AddWithValue("ip", (object?)auditEntry.IpAddress ?? DBNull.Value);
            audCmd.Parameters.AddWithValue("success", auditEntry.Success);
            audCmd.Parameters.AddWithValue("detail", (object?)auditEntry.Detail ?? DBNull.Value);
            audCmd.ExecuteNonQuery();
        }

        tx.Commit();
        return true;
    }

    private static UserInvitation ReadRow(NpgsqlDataReader r) => new()
    {
        Id = r.GetGuid(0),
        Email = r.GetString(1),
        Role = r.GetString(2),
        TokenHash = r.GetString(3),
        CloudAccess = r.GetBoolean(4),
        TokenLimit = r.IsDBNull(5) ? null : r.GetInt64(5),
        InvitedBy = r.GetString(6),
        ExpiresAt = r.GetFieldValue<DateTimeOffset>(7),
        UsedAt = r.IsDBNull(8) ? null : r.GetFieldValue<DateTimeOffset>(8),
        RevokedAt = r.IsDBNull(9) ? null : r.GetFieldValue<DateTimeOffset>(9),
        CreatedAt = r.GetFieldValue<DateTimeOffset>(10)
    };
}
