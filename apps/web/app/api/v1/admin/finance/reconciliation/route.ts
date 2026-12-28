import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";
import { runReconciliation } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/finance/reconciliation — run the daily match
 * (reconciliation.manage: finance_manager; docs/15 §6). Zero-match is the
 * acceptance target (FR-FIN-003); anything unmatched alerts via the audit
 * trail and shows in this view.
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "reconciliation.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  return ok({ summary: runReconciliation(user) });
}

/** GET runs the same cross-check read-only (view the latest state without a new audit row). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "reconciliation.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  return ok({ summary: runReconciliation(null) });
}
