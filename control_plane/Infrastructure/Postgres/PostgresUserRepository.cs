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

    private const string UserSelectColumns =
        "id, email, name, password_hash, role, cloud_access, token_limit, active_account, created_at, last_seen_at, must_change_password, token_version, language, avatar_url, email_verified, email_verification_token";

    private static User ReadUser(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        Email = reader.GetString(1),
        Name = reader.GetString(2),
        PasswordHash = reader.GetString(3),
        Role = reader.GetString(4),
        CloudAccess = reader.GetBoolean(5),
        TokenLimit = reader.IsDBNull(6) ? null : reader.GetInt64(6),
        ActiveAccount = reader.GetBoolean(7),
        CreatedAt = reader.GetFieldValue<DateTimeOffset>(8),
        LastSeenAt = reader.IsDBNull(9) ? null : reader.GetFieldValue<DateTimeOffset>(9),
        MustChangePassword = reader.GetBoolean(10),
        TokenVersion = reader.GetInt32(11),
        Language = reader.GetString(12),
        AvatarUrl = reader.GetString(13),
        EmailVerified = reader.GetBoolean(14),
        EmailVerificationToken = reader.IsDBNull(15) ? null : reader.GetString(15)
    };

    public List<User> GetAll()
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            $"SELECT {UserSelectColumns} FROM users ORDER BY created_at ASC",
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
            $"SELECT {UserSelectColumns} FROM users WHERE id = @id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadUser(reader) : null;
    }

    public async Task<User?> GetByIdAsync(string id, CancellationToken ct = default)
    {
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var cmd = new NpgsqlCommand(
            $"SELECT {UserSelectColumns} FROM users WHERE id = @id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? ReadUser(reader) : null;
    }

    public User? GetByIdentifier(string identifier)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            $"SELECT {UserSelectColumns} FROM users WHERE LOWER(email) = LOWER(@ident) OR LOWER(name) = LOWER(@ident) LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("ident", identifier);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadUser(reader) : null;
    }

    public User? GetByEmailVerificationToken(string token)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            $"SELECT {UserSelectColumns} FROM users WHERE email_verification_token = @token LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("token", token);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadUser(reader) : null;
    }

    public void Create(User user)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            INSERT INTO users (id, email, name, password_hash, role, cloud_access, token_limit, active_account, created_at, last_seen_at, must_change_password, token_version, language, avatar_url, email_verified, email_verification_token)
            VALUES (@id, @email, @name, @password_hash, @role, @cloud_access, @token_limit, @active_account, @created_at, @last_seen_at, @must_change_password, @token_version, @language, @avatar_url, @email_verified, @email_verification_token);
            """, conn);
        AddUserParameters(cmd, user);
        cmd.ExecuteNonQuery();
    }

    public void Update(User user)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("""
            UPDATE users SET
                email = @email,
                name = @name,
                password_hash = @password_hash,
                role = @role,
                cloud_access = @cloud_access,
                token_limit = @token_limit,
                active_account = @active_account,
                last_seen_at = @last_seen_at,
                must_change_password = @must_change_password,
                token_version = @token_version,
                language = @language,
                avatar_url = @avatar_url,
                email_verified = @email_verified,
                email_verification_token = @email_verification_token
            WHERE id = @id;
            """, conn);
        AddUserParameters(cmd, user);
        cmd.ExecuteNonQuery();
    }

    public void UpdateLastSeenAt(string id, DateTimeOffset lastSeenAt)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "UPDATE users SET last_seen_at = @last_seen_at WHERE id = @id;",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("last_seen_at", lastSeenAt);
        cmd.ExecuteNonQuery();
    }

    public async Task UpdateLastSeenAtAsync(string id, DateTimeOffset lastSeenAt, CancellationToken ct = default)
    {
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var cmd = new NpgsqlCommand(
            "UPDATE users SET last_seen_at = @last_seen_at WHERE id = @id;",
            conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("last_seen_at", lastSeenAt);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public bool DeleteById(string id)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand("DELETE FROM users WHERE id = @id;", conn);
        cmd.Parameters.AddWithValue("id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    private static void AddUserParameters(NpgsqlCommand cmd, User u)
    {
        cmd.Parameters.AddWithValue("id", u.Id);
        cmd.Parameters.AddWithValue("email", u.Email);
        cmd.Parameters.AddWithValue("name", u.Name);
        cmd.Parameters.AddWithValue("password_hash", u.PasswordHash);
        cmd.Parameters.AddWithValue("role", u.Role);
        cmd.Parameters.AddWithValue("cloud_access", u.CloudAccess);
        cmd.Parameters.AddWithValue("token_limit", (object?)u.TokenLimit ?? DBNull.Value);
        cmd.Parameters.AddWithValue("active_account", u.ActiveAccount);
        cmd.Parameters.AddWithValue("created_at", u.CreatedAt);
        cmd.Parameters.AddWithValue("last_seen_at", (object?)u.LastSeenAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("must_change_password", u.MustChangePassword);
        cmd.Parameters.AddWithValue("token_version", u.TokenVersion);
        cmd.Parameters.AddWithValue("language", u.Language);
        cmd.Parameters.AddWithValue("avatar_url", u.AvatarUrl);
        cmd.Parameters.AddWithValue("email_verified", u.EmailVerified);
        cmd.Parameters.AddWithValue("email_verification_token", (object?)u.EmailVerificationToken ?? DBNull.Value);
    }
}
