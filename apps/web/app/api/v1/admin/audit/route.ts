import { NextResponse } from "next/server";
import { listAudit } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/audit — filterable trail (audit.view, docs/16 §3.12). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "audit.view")) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
      { status: 403 },
    );
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const targetType = url.searchParams.get("target");
  const actor = url.searchParams.get("actor");

  let rows = listAudit(300);
  if (action) rows = rows.filter((r) => r.action.includes(action));
  if (targetType) rows = rows.filter((r) => r.targetType === targetType);
  if (actor) rows = rows.filter((r) => r.actorName.toLowerCase().includes(actor.toLowerCase()));

  // list view masks before/after payloads (PII rule); full record view is a
  // separate deliberate action in production
  return ok({ events: rows.map((r) => ({ ...r, before: null, after: null })) });
}
