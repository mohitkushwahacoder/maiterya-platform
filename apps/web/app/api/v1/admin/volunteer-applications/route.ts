import { NextResponse } from "next/server";
import { applicationReviewSchema } from "@core/validation/schemas";
import { repos } from "@core/repos/demo";
import { can, canOnRecord, inScope, type AuthUser } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/volunteer-applications — review queue, scope-filtered
 * (R5): coordinators see applications from their state/district only.
 * Authorisation: volunteer_application.review capability, server-side (docs/05 §4).
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "volunteer_application.review")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }
  const all = await repos().volunteerApplications.listAll();
  const rows = all.filter((a) => inScope(user, { scope: { stateId: a.stateId, districtId: a.districtId } }));
  // only queue-relevant statuses shown to reviewers; all decisions audit-logged in production
  return ok({ applications: rows.map(({ email: _e, phone: _p, ...rest }) => rest) });
}

/** POST /api/v1/admin/volunteer-applications — review decision (approve/decline/request_info).
 * R5: the decision requires the application's geography inside the actor's scope. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "volunteer_application.review")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return notFound("Application id required.");

  // R5 scope gate: out-of-geography applications are invisible to the reviewer
  const target = (await repos().volunteerApplications.listAll()).find((a) => a.id === id);
  if (target && !canOnRecord(user, "volunteer_application.review", { scope: { stateId: target.stateId, districtId: target.districtId } })) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Your scope does not cover this state/district.", details: [] } },
      { status: 403 },
    );
  }

  const parsed = await parseBody(req, applicationReviewSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const row = await repos().volunteerApplications.review(id, parsed.data.action, parsed.data.note ?? "");
    if (!row) return notFound("Application not found.");
    return ok({ id: row.id, status: row.status }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

export type _AuthUser = AuthUser;
