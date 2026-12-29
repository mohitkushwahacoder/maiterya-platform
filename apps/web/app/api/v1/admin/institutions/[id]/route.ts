import { NextResponse } from "next/server";
import { institutionUpdateSchema } from "@core/validation/schemas";
import { getInstitution, updateInstitution, institutionLinks, institutionNotes } from "@core/repos/institutions";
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
 * GET /api/v1/admin/institutions/:id — full record: contact, geography,
 * programme linkages and engagement history (docs/16 §3.7).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const { id } = await params;
  const record = getInstitution(id);
  if (!record) return notFound("Institution not found.");
  return ok({ institution: record, links: institutionLinks(id), notes: institutionNotes(id) });
}

/**
 * PATCH /api/v1/admin/institutions/:id — contact corrections and lifecycle
 * transitions (active/inactive/archived per the status machine). Reason
 * required; both changes audit-log before/after.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const parsed = await parseBody(req, institutionUpdateSchema);
  if ("response" in parsed) return parsed.response;
  const { reason, ...patch } = parsed.data;

  const { id } = await params;
  const result = updateInstitution(id, patch, actor, reason);
  if ("error" in result) {
    const message =
      result.error === "not_found"
        ? "Institution not found."
        : `Cannot move status from its current state to ${patch.status ?? "the requested state"} (archived is terminal).`;
    return result.error === "not_found"
      ? notFound(message, parsed.requestId)
      : badRequest(message, parsed.requestId);
  }
  return ok({ institution: result }, parsed.requestId);
}
