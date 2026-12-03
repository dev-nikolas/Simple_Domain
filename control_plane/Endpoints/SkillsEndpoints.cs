using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ControlPlane.Application;
using ControlPlane.Domain;
using ControlPlane.Infrastructure.Postgres;
using Npgsql;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class SkillsEndpoints
{
    private static readonly JsonSerializerOptions JsonOpts = new() { PropertyNameCaseInsensitive = true };

    public static void MapSkillsEndpoints(this WebApplication app, string serviceSecret)
    {
        app.MapGet("/api/skills", (HttpContext ctx, AuthService auth, PostgresSkillRepository repo, IModelPolicyRepository policies) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var policy = policies.Get();
            var availableModels = AdminService.IsAdmin(caller)
                ? policy.EnabledModels.Concat(policy.GlobalRecommended).Distinct(StringComparer.Ordinal).ToList()
                : policy.EnabledModels.ToList();

            var skills = repo.GetEffectiveSkillsForUser(caller.Id);
            return Results.Ok(new { skills, availableModels });
        });

        app.MapPost("/api/skills", async (HttpContext ctx, AuthService auth, PostgresSkillRepository repo) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var req = await ctx.Request.ReadFromJsonAsync<CreateSkillRequest>(JsonOpts);
            if (req is null || string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Skill name is required." });

            try
            {
                var skill = repo.CreateUserSkill(
                    caller.Id,
                    req.Slug,
                    req.Name,
                    req.Description,
                    req.InstructionsMd,
                    req.AllowedModels,
                    req.Enabled ?? true);
                return Results.Json(new { skill }, statusCode: StatusCodes.Status201Created);
            }
            catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Results.Conflict(new { error = "A skill with this slug already exists." });
            }
        });

        app.MapPut("/api/skills/{id}", async (string id, HttpContext ctx, AuthService auth, PostgresSkillRepository repo) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var req = await ctx.Request.ReadFromJsonAsync<UpdateSkillRequest>(JsonOpts);
            if (req is null) return Results.BadRequest(new { error = "Invalid request body." });

            var (status, skill, error) = repo.UpdateSkillOrOverride(
                caller,
                id,
                req.Enabled,
                req.AllowedModels,
                req.Name,
                req.Description,
                req.InstructionsMd,
                req.GlobalAdminEdit ?? false);

            return status == 200
                ? Results.Ok(new { skill })
                : Results.Json(new { error }, statusCode: status);
        });

        app.MapDelete("/api/skills/{id}", (string id, HttpContext ctx, AuthService auth, PostgresSkillRepository repo) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            var (status, error) = repo.DeleteUserSkill(caller, id);
            return status == 200
                ? Results.Ok(new { deleted = true, id })
                : Results.Json(new { error }, statusCode: status);
        });

        app.MapPost("/api/internal/skills/seed", async (HttpContext ctx, PostgresSkillRepository repo) =>
        {
            if (!IsValidServiceToken(ctx, serviceSecret))
                return Results.Unauthorized();

            var body = await ctx.Request.ReadFromJsonAsync<JsonElement>();
            List<SkillSeedItem>? items = null;
            if (body.ValueKind == JsonValueKind.Array)
            {
                items = JsonSerializer.Deserialize<List<SkillSeedItem>>(body.GetRawText(), JsonOpts);
            }
            else if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("skills", out var skillsProp))
            {
                items = JsonSerializer.Deserialize<List<SkillSeedItem>>(skillsProp.GetRawText(), JsonOpts);
            }

            if (items is null)
                return Results.BadRequest(new { error = "Expected skills array." });

            var valid = items.Where(i => !string.IsNullOrWhiteSpace(i.Name) && !string.IsNullOrWhiteSpace(i.Slug)).ToList();
            var seeded = repo.SeedDefaultSkills(valid);
            return Results.Ok(new { seeded });
        });

        app.MapGet("/api/connectors/state", (HttpContext ctx, AuthService auth, PostgresSkillRepository repo) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            return Results.Ok(new { connectors = repo.GetConnectorsState() });
        });

        app.MapPut("/api/connectors/state/{id}", async (string id, HttpContext ctx, AuthService auth, PostgresSkillRepository repo) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();

            if (!AdminService.IsAdmin(caller))
                return Results.Json(new { error = "Forbidden." }, statusCode: StatusCodes.Status403Forbidden);

            var req = await ctx.Request.ReadFromJsonAsync<SetConnectorStateRequest>(JsonOpts);
            if (req is null) return Results.BadRequest(new { error = "Invalid request body." });

            var connector = repo.SetConnectorState(id, req.Enabled, caller.Id);
            return Results.Ok(new { connector });
        });
    }

    private static bool IsValidServiceToken(HttpContext ctx, string expectedSecret)
    {
        var token = ctx.Request.Headers["X-Service-Token"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(token))
        {
            var authHeader = ctx.Request.Headers.Authorization.FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(authHeader) &&
                authHeader.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            {
                token = authHeader["Bearer ".Length..].Trim();
            }
        }

        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(expectedSecret))
            return false;

        var providedBytes = Encoding.UTF8.GetBytes(token);
        var expectedBytes = Encoding.UTF8.GetBytes(expectedSecret);
        return providedBytes.Length == expectedBytes.Length &&
               CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes);
    }
}

public sealed record CreateSkillRequest(
    string? Slug,
    string? Name,
    string? Description,
    string? InstructionsMd,
    List<string>? AllowedModels,
    bool? Enabled);

public sealed record UpdateSkillRequest(
    bool? Enabled,
    List<string>? AllowedModels,
    string? Name,
    string? Description,
    string? InstructionsMd,
    bool? GlobalAdminEdit);

public sealed record SetConnectorStateRequest(bool Enabled);
