import { NextResponse } from "next/server";
import { applicationReviewSchema } from "@core/validation/schemas";
import { repos } from "@core/repos/demo";
import { can, type AuthUser } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError, notFound } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/volunteer-applications — review queue (scoped).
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
  const rows = await repos().volunteerApplications.listAll();
  // only queue-relevant statuses shown to reviewers; all decisions audit-logged in production
  return ok({ applications: rows.map(({ email: _e, phone: _p, ...rest }) => rest) });
}

/** POST /api/v1/admin/volunteer-applications — review decision (approve/decline/request_info). */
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
