using ControlPlane.Domain;

namespace ControlPlane.Infrastructure;

public sealed class JsonUserRepository : IUserRepository
{
    private readonly string _usersPath;
    private readonly JsonStorage _storage;
    private readonly IPasswordHasher _hasher;

    public JsonUserRepository(string dataDir, JsonStorage storage, IPasswordHasher hasher)
    {
        _usersPath = Path.Combine(dataDir, "users.json");
        _storage = storage;
        _hasher = hasher;
        EnsureSeededAccounts();
    }

    private void EnsureSeededAccounts()
    {
        var users = _storage.ReadOrDefault(_usersPath, () => new List<User>());
        var now = DateTimeOffset.UtcNow;
        var changed = false;

        var seeds = new (string Id, string Email, string Name, string Password, string Role, string Plan)[]
        {
            ("usr_admin_001", "admin", "admin", "admin", "admin", "enterprise"),
            ("usr_usuario_001", "usuario", "usuario", "usuario", "user", "pro"),
            ("usr_analista_001", "analista", "analista", "analista", "analyst", "pro")
        };

        foreach (var seed in seeds)
        {
            var existing = users.FirstOrDefault(u =>
                u.Email.Equals(seed.Email, StringComparison.OrdinalIgnoreCase) ||
                u.Id == seed.Id);
            if (existing is null)
            {
                users.Add(new User
                {
                    Id = seed.Id,
                    Email = seed.Email,
                    Name = seed.Name,
                    PasswordHash = _hasher.Hash(seed.Password),
                    Role = seed.Role,
                    Plan = seed.Plan,
                    ActiveAccount = true,
                    CreatedAt = now
                });
                changed = true;
            }
            else if (!_hasher.Verify(seed.Password, existing.PasswordHash) || !existing.ActiveAccount || string.IsNullOrWhiteSpace(existing.Plan))
            {
                existing.PasswordHash = _hasher.Hash(seed.Password);
                existing.ActiveAccount = true;
                if (string.IsNullOrWhiteSpace(existing.Plan))
                    existing.Plan = seed.Plan;
                changed = true;
            }
        }

        if (changed || !File.Exists(_usersPath))
        {
            _storage.WriteAtomic(_usersPath, users);
        }
    }

    public List<User> GetAll() => _storage.ReadOrDefault(_usersPath, () => new List<User>());

    public User? GetById(string id) => GetAll().FirstOrDefault(u => u.Id == id);

    public User? GetByIdentifier(string identifier) =>
        GetAll().FirstOrDefault(u =>
            u.Email.Equals(identifier, StringComparison.OrdinalIgnoreCase) ||
            u.Name.Equals(identifier, StringComparison.OrdinalIgnoreCase));

    public void SaveAll(List<User> users) => _storage.WriteAtomic(_usersPath, users);
}
