using ControlPlane.Domain;

namespace ControlPlane.Infrastructure;

public sealed class JsonModelPolicyRepository : IModelPolicyRepository
{
    private readonly string _policyPath;
    private readonly JsonStorage _storage;

    public JsonModelPolicyRepository(string dataDir, JsonStorage storage)
    {
        _policyPath = Path.Combine(dataDir, "models_policy.json");
        _storage = storage;
        if (!File.Exists(_policyPath))
        {
            _storage.WriteAtomic(_policyPath, new ModelsPolicy());
        }
    }

    public ModelsPolicy Get() => _storage.ReadOrDefault(_policyPath, () => new ModelsPolicy());

    public void Save(ModelsPolicy policy) => _storage.WriteAtomic(_policyPath, policy);
}
