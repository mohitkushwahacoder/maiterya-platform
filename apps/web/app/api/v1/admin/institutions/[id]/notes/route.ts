import { NextResponse } from "next/server";
import { institutionNoteSchema } from "@core/validation/schemas";
import { addInstitutionNote } from "@core/repos/institutions";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

function forbidden(message = "Not authorised.") {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message, details: [] } },
    { status: 403 },
  );
}

/**
 * POST /api/v1/admin/institutions/:id/notes — engagement history entries
 * (J11: partnership manager records follow-ups). Audit-logged per note.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const parsed = await parseBody(req, institutionNoteSchema);
  if ("response" in parsed) return parsed.response;

  const { id } = await params;
  const result = addInstitutionNote(id, parsed.data.note, actor);
  if ("error" in result) return notFound("Institution not found.", parsed.requestId);
  return ok({ note: result }, parsed.requestId);
}
