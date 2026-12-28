import { NextResponse } from "next/server";
import { scopeSetSchema } from "@core/validation/schemas";
import { usersDb, setUserScopes } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

function forbidden(message = "Not authorised.") {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message, details: [] } },
    { status: 403 },
  );
}

/**
 * POST /api/v1/admin/users/:id/scopes — set the authoritative scope list
 * (R5: coordinator scope enforcement, docs/05 §4 rule 2). users.manage
 * required; the global scope (all geography) needs a super admin. Every
 * change is audit-logged with before/after and takes effect on the target's
 * next request (sessions re-resolve roles/scopes from the registry).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "users.manage")) return forbidden();

  const parsed = await parseBody(req, scopeSetSchema);
  if ("response" in parsed) return parsed.response;
  const { scopes, reason } = parsed.data;

  // global scope = every state/district: super-admin only
  if (scopes.some((s) => s.type === "global") && !actor.roles.includes("super_admin")) {
    return forbidden("Setting a global scope requires a super admin.");
  }

  const { id } = await params;
  const before = usersDb().get(id);
  if (!before) return notFound("User not found.");

  const result = setUserScopes(id, scopes, actor, reason);
  if ("error" in result) {
    const message =
      result.error === "not_found"
        ? "User not found."
        : result.error === "empty_scope"
          ? "At least one scope is required."
          : "Scope refs must resolve to a real state, district or project.";
    return badRequest(message, parsed.requestId);
  }

  return ok({ id: result.id, scopes: result.scopes }, parsed.requestId);
}
