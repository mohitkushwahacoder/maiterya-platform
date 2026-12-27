import { NextResponse } from "next/server";
import { z } from "zod";
import { usersDb, changeRole, audit, actorLabel, type UserRecord } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { RoleKey } from "@core/domain/enums";import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const roleSchema = z.object({
  role: RoleKey,
  mode: z.enum(["grant", "revoke"]),
  reason: z.string().trim().min(3).max(500),
});

function forbidden(message = "Not authorised.") {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message, details: [] } },
    { status: 403 },
  );
}

/** GET /api/v1/admin/users — registry (users.manage). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "users.manage")) return forbidden();

  const url = new URL(req.url);
  const role = url.searchParams.get("role");
  let rows: UserRecord[] = [...usersDb().values()];
  if (role) rows = rows.filter((r) => r.roles.includes(role));
  rows.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return ok({ users: rows });
}

/**
 * POST /api/v1/admin/users/:id/roles — grant/revoke with reason (docs/16 §3.1).
 * Sensitive role disjointness is enforced in the platform layer; grants with
 * reason are audit-logged with before/after.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor) return forbidden();

  // admin grants only non-sensitive roles; super_admin may grant sensitive (docs/05 §4)
  const parsed = await parseBody(req, roleSchema);
  if ("response" in parsed) return parsed.response;
  const { role, mode, reason } = parsed.data;

  const sensitive = ["finance_manager", "safeguarding_officer", "super_admin"].includes(role);
  if (!can(actor, "users.manage")) return forbidden();
  if (sensitive && !actor.roles.includes("super_admin")) {
    return forbidden("Sensitive roles require a super admin.");
  }

  const { id } = await params;
  const before = usersDb().get(id);
  if (!before) return notFound("User not found.");

  const result = changeRole(id, role, mode);
  if ("error" in result) {
    const message =
      result.error === "not_found"
        ? "User not found."
        : "Sensitive roles (finance, safeguarding, admin) cannot be combined on one account.";
    return badRequest(message, parsed.requestId);
  }

  audit(actor, `user.role.${mode}`, "user", id, `${actorLabel(actor)} ${mode}ed ${role} on ${before.email} — reason: ${reason}`, {
    before: { roles: before.roles },
    after: { roles: result.roles },
  });
  return ok({ id: result.id, roles: result.roles }, parsed.requestId);
}
