using System.Security.Cryptography;
using System.Text;
using ControlPlane.Application;
using ControlPlane.Domain;

namespace ControlPlane.Endpoints;

internal static class EndpointHelpers
{
    public static string GetClientIp(HttpContext ctx) =>
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    public static string Sha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    public static IResult ToResult(ServiceResult res) =>
        Results.Json(res.Body, statusCode: res.StatusCode);

    public static User? Authenticate(HttpContext ctx, AuthService auth) =>
        auth.AuthenticateToken(ctx.Request.Headers.Authorization.FirstOrDefault());
}

public sealed record RegisterRequest(string Email, string Password, string? Name);
public sealed record LoginRequest(string Email, string Password);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
public sealed record CreateUserRequest(string Email, string Password, string? Name, string? Role, string? Plan);
public sealed record PatchUserRequest(bool? ActiveAccount, string? Role, string? Plan, string? Name, string? Email, string? Password);
public sealed record UpgradePlanRequest(string? Plan, string? PlanId);
public sealed record RecordUsageRequest(string? UserId, string ModelId, long PromptTokens, long CompletionTokens, double LatencyMs, double TokPerSec);
public sealed record QuotaCheckRequest(int MaxTokens);
public sealed record QuotaConsumeRequest(long TotalTokens);
public sealed record AdminQuotaRequest(long? CustomQuotaLimit, bool? ResetUsed);
public sealed record UpdateUserConfigRequest(bool? EnableRelicAgent, string? SystemPrompt, int? MaxTokens);
public sealed record UpdateProfileRequest(string? Name, string? Language, string? AvatarUrl);
public sealed record DeleteAccountRequest(string? Password);
public sealed record RegisterServerNodeRequest(string Name, string Role, string? BaseUrl, string? Region, int? MaxConcurrency);
public sealed record WsTicketPayload(string UserId, string Role);
