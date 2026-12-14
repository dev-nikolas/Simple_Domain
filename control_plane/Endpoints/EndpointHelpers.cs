using System.Security.Cryptography;
using System.Text;
using ControlPlane.Application;
using ControlPlane.Domain;

namespace ControlPlane.Endpoints;

internal static class EndpointHelpers
{
    public const string AuthenticatedUserItemKey = "auth.user";
    public const string AuthResolvedItemKey = "auth.resolved";

    public static string GetClientIp(HttpContext ctx) =>
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    public static string Sha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    public static IResult ToResult(ServiceResult res) =>
        Results.Json(res.Body, statusCode: res.StatusCode);

    public static void SetAuthenticatedUser(HttpContext ctx, User? user)
    {
        ctx.Items[AuthenticatedUserItemKey] = user;
        ctx.Items[AuthResolvedItemKey] = true;
    }

    public static User? GetAuthenticatedUser(HttpContext ctx) =>
        ctx.Items.TryGetValue(AuthenticatedUserItemKey, out var value) ? value as User : null;

    /// <summary>
    /// Returns the request-authenticated user. The auth middleware resolves the Bearer token once
    /// per request and stores it in HttpContext.Items; this helper reads that cached context and
    /// only falls back to token validation when no middleware-populated user is present.
    /// </summary>
    public static User? Authenticate(HttpContext ctx, AuthService auth)
    {
        if (ctx.Items.ContainsKey(AuthResolvedItemKey))
            return GetAuthenticatedUser(ctx);

        // Defensive fallback (e.g. middleware not executed). Resolve once and cache.
        var user = auth.AuthenticateToken(ctx.Request.Headers.Authorization.FirstOrDefault());
        SetAuthenticatedUser(ctx, user);
        return user;
    }
}

public sealed record RegisterRequest(string Email, string Password, string? Name);
public sealed record LoginRequest(string Email, string Password);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword);
public sealed record CreateUserRequest(string Email, string Password, string? Name, string? Role, bool? CloudAccess, long? TokenLimit);
public sealed record PatchUserRequest(bool? ActiveAccount, string? Role, bool? CloudAccess, long? TokenLimit, string? Name, string? Email, string? Password);
public sealed record RecordUsageRequest(string? UserId, string ModelId, long PromptTokens, long CompletionTokens, double LatencyMs, double TokPerSec, string? Origin = null, string? Provider = null);
public sealed record QuotaCheckRequest(int MaxTokens);
public sealed record QuotaConsumeRequest(long TotalTokens);
public sealed record AdminQuotaRequest(long? DeltaTokens, long? TokenLimit, bool? ClearTokenLimit, bool? ResetUsed, string? Reason, string? ReferenceId);
public sealed record VerifyEmailRequest(string? Token, string? VerificationToken = null);
public sealed record UpdateUserConfigRequest(bool? EnableRelicAgent, string? SystemPrompt, int? MaxTokens, List<string>? AllowedPaths = null);
public sealed record UpdateProfileRequest(string? Name, string? Language, string? AvatarUrl);
public sealed record DeleteAccountRequest(string? Password);
public sealed record RegisterServerNodeRequest(string Name, string Role, string? BaseUrl, string? Region, int? MaxConcurrency);
public sealed record ToggleModelPolicyRequest(string ModelId, string Scope, bool Enabled, string? UserId = null);
public sealed record WsTicketPayload(string UserId, string Role);
