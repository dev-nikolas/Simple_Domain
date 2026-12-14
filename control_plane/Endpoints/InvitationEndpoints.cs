using System.Text.Json;
using ControlPlane.Application;
using static ControlPlane.Endpoints.EndpointHelpers;

namespace ControlPlane.Endpoints;

public static class InvitationEndpoints
{
    public static void MapInvitationEndpoints(this WebApplication app)
    {
        app.MapGet("/api/admin/invitations", (HttpContext ctx, AuthService auth, InvitationService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return Results.Ok(svc.ListAll());
        });

        app.MapPost("/api/admin/invitations", async (HttpContext ctx, AuthService auth, InvitationService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);

            CreateInvitationRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<CreateInvitationRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

            return ToResult(svc.Create(caller, body, GetClientIp(ctx)));
        });

        app.MapDelete("/api/admin/invitations/{id:guid}", (HttpContext ctx, Guid id, AuthService auth, InvitationService svc) =>
        {
            var caller = Authenticate(ctx, auth);
            if (caller is null) return Results.Unauthorized();
            if (!AdminService.IsAdmin(caller)) return Results.Json(new { error = "Forbidden." }, statusCode: 403);
            return ToResult(svc.Revoke(caller, id, GetClientIp(ctx)));
        });

        app.MapPost("/api/auth/accept-invite", async (HttpContext ctx, InvitationService svc) =>
        {
            ctx.Response.Headers["Cache-Control"] = "no-store";
            AcceptInvitationRequest? body;
            try { body = await ctx.Request.ReadFromJsonAsync<AcceptInvitationRequest>(); }
            catch (JsonException) { return Results.BadRequest(new { error = "Invalid JSON payload." }); }
            if (body is null) return Results.BadRequest(new { error = "Invalid JSON payload." });

            return ToResult(svc.Accept(body, GetClientIp(ctx)));
        });
    }
}
