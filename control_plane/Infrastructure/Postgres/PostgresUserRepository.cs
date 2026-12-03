using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed class PostgresUserRepository : IUserRepository
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresUserRepository(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    private static User ReadUser(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        Email = reader.GetString(1),
        Name = reader.GetString(2),
        PasswordHash = reader.GetString(3),
        Role = reader.GetString(4),
        Plan = reader.GetString(5),
        ActiveAccount = reader.GetBoolean(6),
        CreatedAt = reader.GetFieldValue<DateTimeOffset>(7),
        LastSeenAt = reader.IsDBNull(8) ? null : reader.GetFieldValue<DateTimeOffset>(8)
    };

    public List<User> GetAll()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, email, name, password_hash, role, plan, active_account, created_at, last_seen_at FROM users ORDER BY created_at ASC",
            conn);
        using var reader = cmd.ExecuteReader();
        var list = new List<User>();
        while (reader.Read())
        {
            list.Add(ReadUser(reader));
        }
        return list;
    }

    public User? GetById(string id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, email, name, password_hash, role, plan, active_account, created_at, last_seen_at FROM users WHERE id = @id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadUser(reader) : null;
    }

    public User? GetByIdentifier(string identifier)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, email, name, password_hash, role, plan, active_account, created_at, last_seen_at FROM users WHERE LOWER(email) = LOWER(@ident) OR LOWER(name) = LOWER(@ident) LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("ident", identifier);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadUser(reader) : null;
    }

    public void SaveAll(List<User> users)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var ids = users.Select(u => u.Id).ToArray();
        if (ids.Length == 0)
        {
            using var delAll = new NpgsqlCommand("DELETE FROM users", conn, tx);
            delAll.ExecuteNonQuery();
        }
        else
        {
            using var delCmd = new NpgsqlCommand("DELETE FROM users WHERE NOT (id = ANY(@ids))", conn, tx);
            delCmd.Parameters.AddWithValue("ids", ids);
            delCmd.ExecuteNonQuery();
        }

        const string upsertSql = """
            INSERT INTO users (id, email, name, password_hash, role, plan, active_account, created_at, last_seen_at)
            VALUES (@id, @email, @name, @password_hash, @role, @plan, @active_account, @created_at, @last_seen_at)
            ON CONFLICT (id) DO UPDATE SET
                email = EXCLUDED.email,
                name = EXCLUDED.name,
                password_hash = EXCLUDED.password_hash,
                role = EXCLUDED.role,
                plan = EXCLUDED.plan,
                active_account = EXCLUDED.active_account,
                last_seen_at = EXCLUDED.last_seen_at;
            """;

        foreach (var u in users)
        {
            using var cmd = new NpgsqlCommand(upsertSql, conn, tx);
            cmd.Parameters.AddWithValue("id", u.Id);
            cmd.Parameters.AddWithValue("email", u.Email);
            cmd.Parameters.AddWithValue("name", u.Name);
            cmd.Parameters.AddWithValue("password_hash", u.PasswordHash);
            cmd.Parameters.AddWithValue("role", u.Role);
            cmd.Parameters.AddWithValue("plan", u.Plan);
            cmd.Parameters.AddWithValue("active_account", u.ActiveAccount);
            cmd.Parameters.AddWithValue("created_at", u.CreatedAt);
            cmd.Parameters.AddWithValue("last_seen_at", (object?)u.LastSeenAt ?? DBNull.Value);
            cmd.ExecuteNonQuery();
        }

        tx.Commit();
    }
}
