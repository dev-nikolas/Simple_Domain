using ControlPlane.Domain;
using Npgsql;

namespace ControlPlane.Infrastructure.Postgres;

public sealed record QuotaReservationResult(
    Subscription Subscription,
    TokenLedgerEntry? LedgerEntry,
    long ReservedTokens,
    bool Allowed,
    bool IdempotentReplay);

public sealed record QuotaSettlementResult(
    Subscription? Subscription,
    TokenLedgerEntry? LedgerEntry,
    long ReservedTokens,
    long ActualTokens,
    long Delta,
    bool Found,
    bool IdempotentReplay);

public sealed class PostgresQuotaStore : IQuotaStore
{
    private readonly NpgsqlDataSource _dataSource;

    public PostgresQuotaStore(NpgsqlDataSource dataSource)
    {
        _dataSource = dataSource;
    }

    private static Subscription ReadSub(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        UserId = reader.GetString(1),
        PeriodStart = reader.GetFieldValue<DateTimeOffset>(2),
        PeriodEnd = reader.GetFieldValue<DateTimeOffset>(3),
        TokensUsed = reader.GetInt64(4)
    };

    public Subscription EnsureAndGet(User user, Func<Subscription> defaultFactory)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var now = DateTimeOffset.UtcNow;
        var candidate = defaultFactory();
        EnsureSubscriptionRow(conn, tx, user.Id, now, candidate.Id, candidate.PeriodStart, candidate.PeriodEnd);

        var sub = FindSubscriptionForUpdate(conn, tx, user.Id)!;
        if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
            InsertOrUpdate(conn, tx, sub);
        }

        tx.Commit();
        return sub;
    }

    public async Task<Subscription> EnsureAndGetAsync(User user, Func<Subscription> defaultFactory, CancellationToken ct = default)
    {
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        var now = DateTimeOffset.UtcNow;
        var candidate = defaultFactory();
        await EnsureSubscriptionRowAsync(conn, tx, user.Id, now, candidate.Id, candidate.PeriodStart, candidate.PeriodEnd, ct);

        var sub = (await FindSubscriptionForUpdateAsync(conn, tx, user.Id, ct))!;
        if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
            await InsertOrUpdateAsync(conn, tx, sub, ct);
        }

        await tx.CommitAsync(ct);
        return sub;
    }

    public async Task<Subscription?> GetByUserIdAsync(string userId, CancellationToken ct = default)
    {
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, period_start, period_end, tokens_used FROM subscriptions WHERE user_id = @user_id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("user_id", userId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? ReadSub(reader) : null;
    }

    public Subscription? GetByUserId(string userId)
    {
        using var conn = _dataSource.OpenConnection();
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, period_start, period_end, tokens_used FROM subscriptions WHERE user_id = @user_id LIMIT 1",
            conn);
        cmd.Parameters.AddWithValue("user_id", userId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadSub(reader) : null;
    }

    public void Save(Subscription subscription)
    {
        using var conn = _dataSource.OpenConnection();
        InsertOrUpdate(conn, null, subscription);
    }

    public bool TryConsumeTokensAtomic(string userId, long delta, long? limit, bool isAdmin, out Subscription updated)
    {
        if (delta < 0)
            throw new ArgumentOutOfRangeException(nameof(delta), "Token delta must be non-negative.");

        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var now = DateTimeOffset.UtcNow;
        EnsureSubscriptionRow(conn, tx, userId, now);

        var sub = FindSubscriptionForUpdate(conn, tx, userId)!;
        var rolledOver = false;
        if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
            rolledOver = true;
        }

        if (!isAdmin && limit.HasValue && (sub.TokensUsed >= limit.Value || delta > limit.Value - sub.TokensUsed))
        {
            if (rolledOver)
            {
                InsertOrUpdate(conn, tx, sub);
                tx.Commit();
            }
            else
            {
                tx.Rollback();
            }
            updated = sub;
            return false;
        }

        sub.TokensUsed = long.MaxValue - sub.TokensUsed < delta ? long.MaxValue : sub.TokensUsed + delta;
        InsertOrUpdate(conn, tx, sub);
        tx.Commit();
        updated = sub;
        return true;
    }

    public async Task<QuotaReservationResult> TryReserveTokensAtomicAsync(
        string userId,
        long requestedTokens,
        long? limit,
        bool isAdmin,
        string referenceId,
        bool capToRemaining,
        CancellationToken ct = default)
    {
        if (requestedTokens < 0)
            throw new ArgumentOutOfRangeException(nameof(requestedTokens), "Requested tokens must be non-negative.");
        if (string.IsNullOrWhiteSpace(referenceId))
            throw new ArgumentException("referenceId is required.", nameof(referenceId));

        var reserveRef = $"reserve:{referenceId.Trim()}";
        await using var conn = await _dataSource.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        var now = DateTimeOffset.UtcNow;
        await EnsureSubscriptionRowAsync(conn, tx, userId, now, ct: ct);

        var existing = await FindLedgerByReferenceAsync(conn, tx, reserveRef, ct);
        if (existing is not null)
        {
            var existingSub = (await FindSubscriptionForUpdateAsync(conn, tx, userId, ct))!;
            var existingReserved = Math.Max(0, -existing.Delta);
            await tx.CommitAsync(ct);
            return new QuotaReservationResult(existingSub, existing, existingReserved, Allowed: true, IdempotentReplay: true);
        }

        var sub = (await FindSubscriptionForUpdateAsync(conn, tx, userId, ct))!;
        var rolledOver = false;
        if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
            rolledOver = true;
        }

        var reservedTokens = requestedTokens;
        if (!isAdmin && limit.HasValue)
        {
            var remaining = Math.Max(0, limit.Value - sub.TokensUsed);
            if (remaining <= 0)
            {
                if (rolledOver)
                {
                    await InsertOrUpdateAsync(conn, tx, sub, ct);
                    await tx.CommitAsync(ct);
                }
                else
                {
                    await tx.RollbackAsync(ct);
                }
                return new QuotaReservationResult(sub, null, 0, Allowed: false, IdempotentReplay: false);
            }

            if (reservedTokens > remaining)
            {
                if (!capToRemaining)
                {
                    if (rolledOver)
                    {
                        await InsertOrUpdateAsync(conn, tx, sub, ct);
                        await tx.CommitAsync(ct);
                    }
                    else
                    {
                        await tx.RollbackAsync(ct);
                    }
                    return new QuotaReservationResult(sub, null, 0, Allowed: false, IdempotentReplay: false);
                }
                reservedTokens = remaining;
            }
        }

        var balanceBefore = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : 0;
        sub.TokensUsed = long.MaxValue - sub.TokensUsed < reservedTokens ? long.MaxValue : sub.TokensUsed + reservedTokens;
        var balanceAfter = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : 0;

        var entry = new TokenLedgerEntry
        {
            Id = $"ldg_{Guid.NewGuid():N}"[..16],
            UserId = userId,
            Delta = -reservedTokens,
            BalanceBefore = balanceBefore,
            BalanceAfter = balanceAfter,
            Reason = "quota_reserve",
            ActorId = userId,
            ReferenceId = reserveRef,
            CreatedAt = now
        };

        await InsertOrUpdateAsync(conn, tx, sub, ct);
        if (!await TryInsertLedgerEntryAsync(conn, tx, entry, ct))
        {
            await tx.RollbackAsync(ct);
            var conflictLedger = (await FindLedgerByReferenceAsync(conn, null, reserveRef, ct))!;
            var conflictSub = (await GetByUserIdAsync(userId, ct)) ?? sub;
            return new QuotaReservationResult(conflictSub, conflictLedger, Math.Max(0, -conflictLedger.Delta), Allowed: true, IdempotentReplay: true);
        }

        await tx.CommitAsync(ct);
        return new QuotaReservationResult(sub, entry, reservedTokens, Allowed: true, IdempotentReplay: false);
    }

    public bool TryReserveTokensAtomic(
        string userId,
        long requestedTokens,
        long? limit,
        bool isAdmin,
        string referenceId,
        bool capToRemaining,
        out QuotaReservationResult result)
    {
        if (requestedTokens < 0)
            throw new ArgumentOutOfRangeException(nameof(requestedTokens), "Requested tokens must be non-negative.");
        if (string.IsNullOrWhiteSpace(referenceId))
            throw new ArgumentException("referenceId is required.", nameof(referenceId));

        var reserveRef = $"reserve:{referenceId.Trim()}";
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var now = DateTimeOffset.UtcNow;
        EnsureSubscriptionRow(conn, tx, userId, now);

        var existing = FindLedgerByReference(conn, tx, reserveRef);
        if (existing is not null)
        {
            var existingSub = FindSubscriptionForUpdate(conn, tx, userId)!;
            var existingReserved = Math.Max(0, -existing.Delta);
            tx.Commit();
            result = new QuotaReservationResult(existingSub, existing, existingReserved, Allowed: true, IdempotentReplay: true);
            return true;
        }

        var sub = FindSubscriptionForUpdate(conn, tx, userId)!;
        var rolledOver = false;
        if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
            rolledOver = true;
        }

        var reservedTokens = requestedTokens;
        if (!isAdmin && limit.HasValue)
        {
            var remaining = Math.Max(0, limit.Value - sub.TokensUsed);
            if (remaining <= 0)
            {
                if (rolledOver)
                {
                    InsertOrUpdate(conn, tx, sub);
                    tx.Commit();
                }
                else
                {
                    tx.Rollback();
                }
                result = new QuotaReservationResult(sub, null, 0, Allowed: false, IdempotentReplay: false);
                return false;
            }

            if (reservedTokens > remaining)
            {
                if (!capToRemaining)
                {
                    if (rolledOver)
                    {
                        InsertOrUpdate(conn, tx, sub);
                        tx.Commit();
                    }
                    else
                    {
                        tx.Rollback();
                    }
                    result = new QuotaReservationResult(sub, null, 0, Allowed: false, IdempotentReplay: false);
                    return false;
                }
                reservedTokens = remaining;
            }
        }

        var balanceBefore = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : 0;
        sub.TokensUsed = long.MaxValue - sub.TokensUsed < reservedTokens ? long.MaxValue : sub.TokensUsed + reservedTokens;
        var balanceAfter = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : 0;

        var entry = new TokenLedgerEntry
        {
            Id = $"ldg_{Guid.NewGuid():N}"[..16],
            UserId = userId,
            Delta = -reservedTokens,
            BalanceBefore = balanceBefore,
            BalanceAfter = balanceAfter,
            Reason = "quota_reserve",
            ActorId = userId,
            ReferenceId = reserveRef,
            CreatedAt = now
        };

        InsertOrUpdate(conn, tx, sub);
        if (!TryInsertLedgerEntry(conn, tx, entry))
        {
            tx.Rollback();
            var conflictLedger = FindLedgerByReference(conn, null, reserveRef)!;
            var conflictSub = GetByUserId(userId) ?? sub;
            result = new QuotaReservationResult(conflictSub, conflictLedger, Math.Max(0, -conflictLedger.Delta), Allowed: true, IdempotentReplay: true);
            return true;
        }

        tx.Commit();
        result = new QuotaReservationResult(sub, entry, reservedTokens, Allowed: true, IdempotentReplay: false);
        return true;
    }

    public bool SettleReservationAtomic(
        string userId,
        string referenceId,
        long actualTokens,
        long? limit,
        out QuotaSettlementResult result)
    {
        if (actualTokens < 0)
            throw new ArgumentOutOfRangeException(nameof(actualTokens), "Actual tokens must be non-negative.");
        if (string.IsNullOrWhiteSpace(referenceId))
            throw new ArgumentException("referenceId is required.", nameof(referenceId));

        var trimmedRef = referenceId.Trim();
        var reserveRef = $"reserve:{trimmedRef}";
        var settleRef = $"settle:{trimmedRef}";

        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        var reserveEntry = FindLedgerByReference(conn, tx, reserveRef);
        if (reserveEntry is null || !string.Equals(reserveEntry.UserId, userId, StringComparison.Ordinal))
        {
            tx.Rollback();
            result = new QuotaSettlementResult(null, null, 0, actualTokens, 0, Found: false, IdempotentReplay: false);
            return false;
        }

        var reservedTokens = Math.Max(0, -reserveEntry.Delta);
        var existingSettle = FindLedgerByReference(conn, tx, settleRef);
        if (existingSettle is not null)
        {
            var existingSub = FindSubscriptionForUpdate(conn, tx, userId);
            tx.Commit();
            result = new QuotaSettlementResult(existingSub, existingSettle, reservedTokens, actualTokens, existingSettle.Delta, Found: true, IdempotentReplay: true);
            return true;
        }

        var now = DateTimeOffset.UtcNow;
        EnsureSubscriptionRow(conn, tx, userId, now);
        var sub = FindSubscriptionForUpdate(conn, tx, userId)!;
        if (now >= sub.PeriodEnd)
        {
            sub.PeriodStart = now;
            sub.PeriodEnd = now.AddMonths(1);
            sub.TokensUsed = 0;
        }

        var balanceBefore = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : 0;
        long delta;
        if (actualTokens >= reservedTokens)
        {
            var extra = actualTokens - reservedTokens;
            sub.TokensUsed = long.MaxValue - sub.TokensUsed < extra ? long.MaxValue : sub.TokensUsed + extra;
            delta = -extra;
        }
        else
        {
            var refund = reservedTokens - actualTokens;
            sub.TokensUsed = Math.Max(0, sub.TokensUsed - refund);
            delta = refund;
        }
        var balanceAfter = limit.HasValue ? Math.Max(0, limit.Value - sub.TokensUsed) : 0;

        var settleEntry = new TokenLedgerEntry
        {
            Id = $"ldg_{Guid.NewGuid():N}"[..16],
            UserId = userId,
            Delta = delta,
            BalanceBefore = balanceBefore,
            BalanceAfter = balanceAfter,
            Reason = "quota_settle",
            ActorId = userId,
            ReferenceId = settleRef,
            CreatedAt = now
        };

        InsertOrUpdate(conn, tx, sub);
        if (!TryInsertLedgerEntry(conn, tx, settleEntry))
        {
            tx.Rollback();
            var conflictSettle = FindLedgerByReference(conn, null, settleRef)!;
            var conflictSub = GetByUserId(userId) ?? sub;
            result = new QuotaSettlementResult(conflictSub, conflictSettle, reservedTokens, actualTokens, conflictSettle.Delta, Found: true, IdempotentReplay: true);
            return true;
        }

        tx.Commit();
        result = new QuotaSettlementResult(sub, settleEntry, reservedTokens, actualTokens, delta, Found: true, IdempotentReplay: false);
        return true;
    }

    public int ReleaseExpiredReservations(TimeSpan maxAge, int batchSize = 100)
    {
        if (maxAge <= TimeSpan.Zero || batchSize <= 0)
            return 0;

        var cutoff = DateTimeOffset.UtcNow - maxAge;
        var candidates = new List<(string UserId, string RawReferenceId, long? TokenLimit)>();

        using (var conn = _dataSource.OpenConnection())
        using (var cmd = new NpgsqlCommand("""
            SELECT r.user_id, SUBSTRING(r.reference_id FROM 9) AS raw_ref, u.token_limit
            FROM token_ledger r
            LEFT JOIN users u ON u.id = r.user_id
            WHERE r.reason = 'quota_reserve'
              AND r.reference_id LIKE 'reserve:%'
              AND r.created_at < @cutoff
              AND NOT EXISTS (
                  SELECT 1 FROM token_ledger s
                  WHERE s.reference_id = 'settle:' || SUBSTRING(r.reference_id FROM 9)
              )
            ORDER BY r.created_at ASC
            LIMIT @batch_size;
            """, conn))
        {
            cmd.Parameters.AddWithValue("cutoff", cutoff);
            cmd.Parameters.AddWithValue("batch_size", batchSize);
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                var userId = reader.GetString(0);
                var rawRef = reader.GetString(1);
                long? limit = reader.IsDBNull(2) ? null : reader.GetInt64(2);
                if (!string.IsNullOrWhiteSpace(rawRef))
                {
                    candidates.Add((userId, rawRef, limit));
                }
            }
        }

        var released = 0;
        foreach (var (userId, rawRef, limit) in candidates)
        {
            if (SettleReservationAtomic(userId, rawRef, 0, limit, out var settled) && settled.Found && !settled.IdempotentReplay)
            {
                released++;
            }
        }

        return released;
    }

    private static async Task<TokenLedgerEntry?> FindLedgerByReferenceAsync(
        NpgsqlConnection conn, NpgsqlTransaction? tx, string referenceId, CancellationToken ct = default)
    {
        await using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at FROM token_ledger WHERE reference_id = @reference_id LIMIT 1",
            conn, tx);
        cmd.Parameters.AddWithValue("reference_id", referenceId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? ReadLedger(reader) : null;
    }

    private static async Task<Subscription?> FindSubscriptionForUpdateAsync(
        NpgsqlConnection conn, NpgsqlTransaction tx, string userId, CancellationToken ct = default)
    {
        await using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, period_start, period_end, tokens_used FROM subscriptions WHERE user_id = @user_id FOR UPDATE",
            conn, tx);
        cmd.Parameters.AddWithValue("user_id", userId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? ReadSub(reader) : null;
    }

    private static async Task EnsureSubscriptionRowAsync(
        NpgsqlConnection conn,
        NpgsqlTransaction tx,
        string userId,
        DateTimeOffset now,
        string? id = null,
        DateTimeOffset? periodStart = null,
        DateTimeOffset? periodEnd = null,
        CancellationToken ct = default)
    {
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO subscriptions (id, user_id, period_start, period_end, tokens_used)
            VALUES (@id, @user_id, @period_start, @period_end, 0)
            ON CONFLICT (user_id) DO NOTHING;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", id ?? $"sub_{Guid.NewGuid():N}"[..16]);
        cmd.Parameters.AddWithValue("user_id", userId);
        cmd.Parameters.AddWithValue("period_start", periodStart ?? now);
        cmd.Parameters.AddWithValue("period_end", periodEnd ?? now.AddMonths(1));
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task<bool> TryInsertLedgerEntryAsync(
        NpgsqlConnection conn, NpgsqlTransaction tx, TokenLedgerEntry entry, CancellationToken ct = default)
    {
        await using var ins = new NpgsqlCommand("""
            INSERT INTO token_ledger (id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at)
            VALUES (@id, @user_id, @delta, @balance_before, @balance_after, @reason, @actor_id, @reference_id, @created_at)
            ON CONFLICT (reference_id) DO NOTHING;
            """, conn, tx);
        ins.Parameters.AddWithValue("id", entry.Id);
        ins.Parameters.AddWithValue("user_id", entry.UserId);
        ins.Parameters.AddWithValue("delta", entry.Delta);
        ins.Parameters.AddWithValue("balance_before", entry.BalanceBefore);
        ins.Parameters.AddWithValue("balance_after", entry.BalanceAfter);
        ins.Parameters.AddWithValue("reason", entry.Reason);
        ins.Parameters.AddWithValue("actor_id", entry.ActorId);
        ins.Parameters.AddWithValue("reference_id", entry.ReferenceId);
        ins.Parameters.AddWithValue("created_at", entry.CreatedAt);
        return await ins.ExecuteNonQueryAsync(ct) > 0;
    }

    private static async Task InsertOrUpdateAsync(
        NpgsqlConnection conn, NpgsqlTransaction? tx, Subscription sub, CancellationToken ct = default)
    {
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO subscriptions (id, user_id, period_start, period_end, tokens_used)
            VALUES (@id, @user_id, @period_start, @period_end, @tokens_used)
            ON CONFLICT (user_id) DO UPDATE SET
                period_start = EXCLUDED.period_start,
                period_end = EXCLUDED.period_end,
                tokens_used = EXCLUDED.tokens_used;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", sub.Id);
        cmd.Parameters.AddWithValue("user_id", sub.UserId);
        cmd.Parameters.AddWithValue("period_start", sub.PeriodStart);
        cmd.Parameters.AddWithValue("period_end", sub.PeriodEnd);
        cmd.Parameters.AddWithValue("tokens_used", sub.TokensUsed);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static TokenLedgerEntry ReadLedger(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        UserId = reader.GetString(1),
        Delta = reader.GetInt64(2),
        BalanceBefore = reader.GetInt64(3),
        BalanceAfter = reader.GetInt64(4),
        Reason = reader.GetString(5),
        ActorId = reader.GetString(6),
        ReferenceId = reader.GetString(7),
        CreatedAt = reader.GetFieldValue<DateTimeOffset>(8)
    };

    private static TokenLedgerEntry? FindLedgerByReference(NpgsqlConnection conn, NpgsqlTransaction? tx, string referenceId)
    {
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at FROM token_ledger WHERE reference_id = @reference_id LIMIT 1",
            conn, tx);
        cmd.Parameters.AddWithValue("reference_id", referenceId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadLedger(reader) : null;
    }

    private static Subscription? FindSubscriptionForUpdate(NpgsqlConnection conn, NpgsqlTransaction tx, string userId)
    {
        using var cmd = new NpgsqlCommand(
            "SELECT id, user_id, period_start, period_end, tokens_used FROM subscriptions WHERE user_id = @user_id FOR UPDATE",
            conn, tx);
        cmd.Parameters.AddWithValue("user_id", userId);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadSub(reader) : null;
    }

    public QuotaAdjustmentResult? AdjustQuotaWithLedger(
        string targetUserId,
        long? deltaTokens,
        long? tokenLimit,
        bool clearTokenLimit,
        bool resetUsed,
        string reason,
        string actorId,
        string referenceId)
    {
        using var conn = _dataSource.OpenConnection();
        using var tx = conn.BeginTransaction();

        long? currentLimit;
        using (var userCmd = new NpgsqlCommand("SELECT token_limit FROM users WHERE id = @user_id FOR UPDATE", conn, tx))
        {
            userCmd.Parameters.AddWithValue("user_id", targetUserId);
            var obj = userCmd.ExecuteScalar();
            if (obj is null || obj is DBNull)
            {
                // Distinguish "row not found" from "token_limit is NULL".
                using var existsCmd = new NpgsqlCommand("SELECT 1 FROM users WHERE id = @user_id", conn, tx);
                existsCmd.Parameters.AddWithValue("user_id", targetUserId);
                if (existsCmd.ExecuteScalar() is null)
                {
                    tx.Rollback();
                    return null;
                }
                currentLimit = null;
            }
            else
            {
                currentLimit = Convert.ToInt64(obj);
            }
        }

        var existingLedger = FindLedgerByReference(conn, tx, referenceId);
        if (existingLedger is not null)
        {
            var existingSub = FindSubscriptionForUpdate(conn, tx, existingLedger.UserId) ?? new Subscription { UserId = existingLedger.UserId };
            tx.Commit();
            return new QuotaAdjustmentResult(existingSub, existingLedger, IdempotentReplay: true);
        }

        var now = DateTimeOffset.UtcNow;
        var sub = FindSubscriptionForUpdate(conn, tx, targetUserId) ?? new Subscription
        {
            Id = $"sub_{Guid.NewGuid():N}"[..16],
            UserId = targetUserId,
            PeriodStart = now,
            PeriodEnd = now.AddMonths(1)
        };

        var limitBefore = currentLimit;
        var balanceBefore = limitBefore.HasValue ? Math.Max(0, limitBefore.Value - sub.TokensUsed) : 0;

        if (clearTokenLimit)
            currentLimit = null;

        if (tokenLimit.HasValue)
            currentLimit = Math.Max(0, tokenLimit.Value);

        if (deltaTokens.HasValue)
        {
            if (currentLimit.HasValue)
                currentLimit = Math.Max(0, currentLimit.Value + deltaTokens.Value);
            else if (deltaTokens.Value != 0)
                currentLimit = Math.Max(0, deltaTokens.Value);
        }

        if (resetUsed)
            sub.TokensUsed = 0;

        using (var updateLimit = new NpgsqlCommand(
            "UPDATE users SET token_limit = @token_limit WHERE id = @user_id", conn, tx))
        {
            updateLimit.Parameters.AddWithValue("user_id", targetUserId);
            updateLimit.Parameters.AddWithValue("token_limit", (object?)currentLimit ?? DBNull.Value);
            updateLimit.ExecuteNonQuery();
        }

        var balanceAfter = currentLimit.HasValue ? Math.Max(0, currentLimit.Value - sub.TokensUsed) : 0;
        var entry = new TokenLedgerEntry
        {
            Id = $"ldg_{Guid.NewGuid():N}"[..16],
            UserId = targetUserId,
            Delta = balanceAfter - balanceBefore,
            BalanceBefore = balanceBefore,
            BalanceAfter = balanceAfter,
            Reason = reason,
            ActorId = actorId,
            ReferenceId = referenceId,
            CreatedAt = now
        };

        InsertOrUpdate(conn, tx, sub);

        using var ins = new NpgsqlCommand("""
            INSERT INTO token_ledger (id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at)
            VALUES (@id, @user_id, @delta, @balance_before, @balance_after, @reason, @actor_id, @reference_id, @created_at)
            ON CONFLICT (reference_id) DO NOTHING;
            """, conn, tx);
        ins.Parameters.AddWithValue("id", entry.Id);
        ins.Parameters.AddWithValue("user_id", entry.UserId);
        ins.Parameters.AddWithValue("delta", entry.Delta);
        ins.Parameters.AddWithValue("balance_before", entry.BalanceBefore);
        ins.Parameters.AddWithValue("balance_after", entry.BalanceAfter);
        ins.Parameters.AddWithValue("reason", entry.Reason);
        ins.Parameters.AddWithValue("actor_id", entry.ActorId);
        ins.Parameters.AddWithValue("reference_id", entry.ReferenceId);
        ins.Parameters.AddWithValue("created_at", entry.CreatedAt);

        if (ins.ExecuteNonQuery() == 0)
        {
            tx.Rollback();
            var conflictLedger = FindLedgerByReference(conn, null, referenceId)!;
            var conflictSub = GetByUserId(conflictLedger.UserId) ?? new Subscription { UserId = conflictLedger.UserId };
            return new QuotaAdjustmentResult(conflictSub, conflictLedger, IdempotentReplay: true);
        }

        tx.Commit();
        return new QuotaAdjustmentResult(sub, entry, IdempotentReplay: false);
    }

    private static void EnsureSubscriptionRow(
        NpgsqlConnection conn,
        NpgsqlTransaction tx,
        string userId,
        DateTimeOffset now,
        string? id = null,
        DateTimeOffset? periodStart = null,
        DateTimeOffset? periodEnd = null)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO subscriptions (id, user_id, period_start, period_end, tokens_used)
            VALUES (@id, @user_id, @period_start, @period_end, 0)
            ON CONFLICT (user_id) DO NOTHING;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", id ?? $"sub_{Guid.NewGuid():N}"[..16]);
        cmd.Parameters.AddWithValue("user_id", userId);
        cmd.Parameters.AddWithValue("period_start", periodStart ?? now);
        cmd.Parameters.AddWithValue("period_end", periodEnd ?? now.AddMonths(1));
        cmd.ExecuteNonQuery();
    }

    private static bool TryInsertLedgerEntry(NpgsqlConnection conn, NpgsqlTransaction tx, TokenLedgerEntry entry)
    {
        using var ins = new NpgsqlCommand("""
            INSERT INTO token_ledger (id, user_id, delta, balance_before, balance_after, reason, actor_id, reference_id, created_at)
            VALUES (@id, @user_id, @delta, @balance_before, @balance_after, @reason, @actor_id, @reference_id, @created_at)
            ON CONFLICT (reference_id) DO NOTHING;
            """, conn, tx);
        ins.Parameters.AddWithValue("id", entry.Id);
        ins.Parameters.AddWithValue("user_id", entry.UserId);
        ins.Parameters.AddWithValue("delta", entry.Delta);
        ins.Parameters.AddWithValue("balance_before", entry.BalanceBefore);
        ins.Parameters.AddWithValue("balance_after", entry.BalanceAfter);
        ins.Parameters.AddWithValue("reason", entry.Reason);
        ins.Parameters.AddWithValue("actor_id", entry.ActorId);
        ins.Parameters.AddWithValue("reference_id", entry.ReferenceId);
        ins.Parameters.AddWithValue("created_at", entry.CreatedAt);
        return ins.ExecuteNonQuery() > 0;
    }

    private static void InsertOrUpdate(NpgsqlConnection conn, NpgsqlTransaction? tx, Subscription sub)
    {
        using var cmd = new NpgsqlCommand("""
            INSERT INTO subscriptions (id, user_id, period_start, period_end, tokens_used)
            VALUES (@id, @user_id, @period_start, @period_end, @tokens_used)
            ON CONFLICT (user_id) DO UPDATE SET
                period_start = EXCLUDED.period_start,
                period_end = EXCLUDED.period_end,
                tokens_used = EXCLUDED.tokens_used;
            """, conn, tx);
        cmd.Parameters.AddWithValue("id", sub.Id);
        cmd.Parameters.AddWithValue("user_id", sub.UserId);
        cmd.Parameters.AddWithValue("period_start", sub.PeriodStart);
        cmd.Parameters.AddWithValue("period_end", sub.PeriodEnd);
        cmd.Parameters.AddWithValue("tokens_used", sub.TokensUsed);
        cmd.ExecuteNonQuery();
    }
}
