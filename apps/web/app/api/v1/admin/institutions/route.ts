import { NextResponse } from "next/server";
import { institutionCreateSchema } from "@core/validation/schemas";
import { listInstitutions, createInstitution } from "@core/repos/institutions";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

function forbidden(message = "Not authorised.") {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message, details: [] } },
    { status: 403 },
  );
}

/**
 * GET /api/v1/admin/institutions — partner registry (docs/12 §2.9).
 * institution.manage required (partnership_manager / admin / super_admin).
 * Supports ?type= and ?status= filters.
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? undefined;
  const status = url.searchParams.get("status") ?? undefined;
  const rows = listInstitutions({
    type: (type && ["school", "college", "ngo", "corporate", "government"].includes(type))
      ? type as "school" | "college" | "ngo" | "corporate" | "government"
      : undefined,
    status: (status && ["active", "inactive", "archived"].includes(status))
      ? status as "active" | "inactive" | "archived"
      : undefined,
  });
  return ok({ institutions: rows });
}

/**
 * POST /api/v1/admin/institutions — create an institution record from an
 * enquiry or outreach (docs/06 §9 P1; J11: partnership manager converts a
 * qualified enquiry into a record). Geography is validated against the geo
 * module; the creation is audit-logged `institution.create`.
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const parsed = await parseBody(req, institutionCreateSchema);
  if ("response" in parsed) return parsed.response;

  const result = createInstitution(parsed.data, actor);
  if ("error" in result) {
    return badRequest("State/district must resolve to platform geography.", parsed.requestId);
  }
  return ok({ institution: result }, parsed.requestId);
}
