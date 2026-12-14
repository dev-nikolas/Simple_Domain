using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class CloudProviderEndpoints
{
    public static void MapCloudProviderEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/cloud-providers", (HttpContext ctx, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return Results.Ok(svc.ListAdminProviders());
        });

        app.MapPut("/api/admin/cloud-providers/{provider}", async (HttpContext ctx, string provider, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            UpsertCloudProviderRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<UpsertCloudProviderRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

            return ToResult(svc.UpsertAdminProvider(caller, provider, body, GetClientIp(ctx)));
        });

        app.MapDelete("/api/admin/cloud-providers/{provider}", (HttpContext ctx, string provider, AuthService auth, ExternalCredentialService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return ToResult(svc.DeleteAdminProvider(caller, provider, GetClientIp(ctx)));
        });
    }
}
