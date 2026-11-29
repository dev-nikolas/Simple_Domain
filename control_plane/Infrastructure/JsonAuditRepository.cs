using ControlPlane.Domain;

namespace ControlPlane.Infrastructure;

public sealed class JsonAuditRepository : IAuditRepository
{
    private readonly string _auditPath;
    private readonly JsonStorage _storage;

    public JsonAuditRepository(string dataDir, JsonStorage storage)
    {
        _auditPath = Path.Combine(dataDir, "audit_log.json");
        _storage = storage;
        if (!File.Exists(_auditPath))
        {
            _storage.WriteAtomic(_auditPath, new List<AuditEntry>());
        }
    }

    public void Append(AuditEntry entry)
    {
        var entries = _storage.ReadOrDefault(_auditPath, () => new List<AuditEntry>());
        entries.Add(entry);
        _storage.WriteAtomic(_auditPath, entries);
    }
}
