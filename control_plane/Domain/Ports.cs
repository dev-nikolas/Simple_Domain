namespace ControlPlane.Domain;

public interface IUserRepository
{
    List<User> GetAll();
    User? GetById(string id);
    User? GetByIdentifier(string identifier);
    void SaveAll(List<User> users);
}

public interface IModelPolicyRepository
{
    ModelsPolicy Get();
    void Save(ModelsPolicy policy);
}

public interface IUsageRepository
{
    List<UsageEvent> GetAll();
    void Append(UsageEvent usageEvent);
}

public interface IAuditRepository
{
    void Append(AuditEntry entry);
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string storedHash);
}

public interface ITokenService
{
    string CreateToken(User user);
    string? ValidateTokenAndGetUserId(string token);
}
