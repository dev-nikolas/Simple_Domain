using ControlPlane.Domain;

namespace ControlPlane.Infrastructure;

public sealed class JsonUsageRepository : IUsageRepository
{
    private readonly string _usagePath;
    private readonly JsonStorage _storage;

    public JsonUsageRepository(string dataDir, JsonStorage storage)
    {
        _usagePath = Path.Combine(dataDir, "usage_events.json");
        _storage = storage;
        if (!File.Exists(_usagePath))
        {
            _storage.WriteAtomic(_usagePath, new List<UsageEvent>());
        }
    }

    public List<UsageEvent> GetAll() => _storage.ReadOrDefault(_usagePath, () => new List<UsageEvent>());

    public void Append(UsageEvent usageEvent)
    {
        var events = GetAll();
        events.Add(usageEvent);
        _storage.WriteAtomic(_usagePath, events);
    }
}
