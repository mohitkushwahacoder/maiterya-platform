import { NextResponse } from "next/server";
import { institutionLinkSchema, institutionUnlinkSchema } from "@core/validation/schemas";
import { linkProject, unlinkProject } from "@core/repos/institutions";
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
 * POST /api/v1/admin/institutions/:id/links — link the institution to a
 * programme project (docs/11 §institutions: institution_programmes).
 * Project must exist; duplicates rejected; audit-logged `institution.link`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const parsed = await parseBody(req, institutionLinkSchema);
  if ("response" in parsed) return parsed.response;

  const { id } = await params;
  const result = linkProject(id, parsed.data.projectId, parsed.data.linkageNote || undefined, actor);
  if ("error" in result) {
    const message =
      result.error === "not_found"
        ? "Institution not found."
        : result.error === "bad_project"
          ? "Project not found."
          : "The institution is already linked to this project.";
    return result.error === "not_found"
      ? notFound(message, parsed.requestId)
      : badRequest(message, parsed.requestId);
  }
  return ok({ link: result }, parsed.requestId);
}

/**
 * DELETE /api/v1/admin/institutions/:id/links — unlink a project.
 * Reason required (dangerous-action protocol, docs/16 §4 rule 2).
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const actor = await requireStaff(req);
  if (!actor || !can(actor, "institution.manage")) return forbidden();

  const parsed = await parseBody(req, institutionUnlinkSchema);
  if ("response" in parsed) return parsed.response;

  const { id } = await params;
  const result = unlinkProject(id, parsed.data.projectId, actor, parsed.data.reason);
  if ("error" in result) {
    const message = result.error === "not_found" ? "Institution not found." : "That project is not linked to this institution.";
    return result.error === "not_found"
      ? notFound(message, parsed.requestId)
      : badRequest(message, parsed.requestId);
  }
  return ok({ unlinked: parsed.data.projectId }, parsed.requestId);
}
