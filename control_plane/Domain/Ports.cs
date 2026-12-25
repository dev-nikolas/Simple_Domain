namespace ControlPlane.Domain;

public interface IUserRepository
{
    List<User> GetAll();
    User? GetById(string id);
    Task<User?> GetByIdAsync(string id, CancellationToken ct = default) => Task.FromResult(GetById(id));
    User? GetByIdentifier(string identifier);
    void Create(User user);
    void Update(User user);
    void UpdateLastSeenAt(string id, DateTimeOffset lastSeenAt);
    Task UpdateLastSeenAtAsync(string id, DateTimeOffset lastSeenAt, CancellationToken ct = default)
    {
        UpdateLastSeenAt(id, lastSeenAt);
        return Task.CompletedTask;
    }
    bool DeleteById(string id);
}

public interface IModelPolicyRepository
{
    ModelsPolicy Get();
    Task<ModelsPolicy> GetAsync(CancellationToken ct = default) => Task.FromResult(Get());
    void Save(ModelsPolicy policy);
    ModelsPolicy TogglePolicyAtomic(string modelId, string scope, bool enabled, string? targetUserId = null);
}

public interface IUsageRepository
{
    List<UsageEvent> GetAll();
    void Append(UsageEvent usageEvent);
}

public interface IAuditRepository
{
    void Append(AuditEntry entry);
    AuditQueryPage Query(AuditQueryFilter filter) => new(new List<AuditEntry>(), 0, filter.Page, filter.PageSize);
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string storedHash);
}

public sealed record TokenClaims(string UserId, int TokenVersion);

public interface ITokenService
{
    string CreateToken(User user);
    TokenClaims? ValidateToken(string token);
    string? ValidateTokenAndGetUserId(string token) => ValidateToken(token)?.UserId;
}

public interface IUserConfigRepository
{
    UserConfig? GetByUserId(string userId);
    Task<UserConfig?> GetByUserIdAsync(string userId, CancellationToken ct = default) => Task.FromResult(GetByUserId(userId));
    UserConfig Upsert(UserConfig config);
}

public interface IServerNodeRepository
{
    List<ServerNode> GetAll();
    ServerNode? GetById(string id);
    ServerNode? GetByTokenHash(string tokenHash);
    void Upsert(ServerNode node);
    bool Delete(string id);
    void UpdateLastSeen(string id, string status, DateTimeOffset lastSeenAt);
}

public sealed record QuotaAdjustmentResult(
    Subscription Subscription,
    TokenLedgerEntry LedgerEntry,
    bool IdempotentReplay);

public interface IQuotaStore
{
    Subscription EnsureAndGet(User user, Func<Subscription> defaultFactory);
    Task<Subscription> EnsureAndGetAsync(User user, Func<Subscription> defaultFactory, CancellationToken ct = default) =>
        Task.FromResult(EnsureAndGet(user, defaultFactory));
    Subscription? GetByUserId(string userId);
    void Save(Subscription subscription);
    bool TryConsumeTokensAtomic(string userId, long delta, long? limit, bool isAdmin, out Subscription updated);
    QuotaAdjustmentResult? AdjustQuotaWithLedger(
        string targetUserId,
        long? deltaTokens,
        long? customQuotaLimit,
        bool clearCustomQuotaLimit,
        bool resetUsed,
        string reason,
        string actorId,
        string referenceId);
}

public interface ICloudPolicyRepository
{
    CloudPolicy Get();
    void Save(CloudPolicy policy);
}
