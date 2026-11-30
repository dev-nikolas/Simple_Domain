using ControlPlane.Domain;

namespace ControlPlane.Application;

public sealed class ModelsService
{
    private readonly IModelPolicyRepository _policies;

    public ModelsService(IModelPolicyRepository policies)
    {
        _policies = policies;
    }

    public ServiceResult GetAvailable(User caller)
    {
        if (!caller.ActiveAccount && !string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase))
            return new ServiceResult(403, new { error = "Account is inactive." });

        var policy = _policies.Get();
        if (string.Equals(caller.Role, "admin", StringComparison.OrdinalIgnoreCase))
        {
            return new ServiceResult(200, new
            {
                enabledModels = policy.EnabledModels,
                globalRecommended = policy.GlobalRecommended,
                recommendedByUser = policy.RecommendedByUser
            });
        }

        var userRecs = policy.RecommendedByUser.TryGetValue(caller.Id, out var list)
            ? list
            : new List<string>();
        var recommended = policy.GlobalRecommended
            .Concat(userRecs)
            .Where(m => policy.EnabledModels.Contains(m))
            .Distinct()
            .ToList();

        return new ServiceResult(200, new
        {
            enabledModels = policy.EnabledModels,
            recommended
        });
    }
}
