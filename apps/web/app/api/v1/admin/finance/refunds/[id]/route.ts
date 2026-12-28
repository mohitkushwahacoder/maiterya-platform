import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest } from "@core/http/respond";
import { approveRefund } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/admin/finance/refunds/:id — second-approval execution for
 * dual-control refunds (docs/15 §5): must be a finance user OTHER than the
 * one who recorded it.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  const { id } = await params;
  const result = approveRefund(user, id);
  if (!result.ok) {
    switch (result.reason) {
      case "not_found":
        return badRequest("Refund not found.");
      case "not_pending":
        return badRequest("Refund is not awaiting approval.");
      case "same_approver":
        return badRequest("Dual control requires a second, different finance user to execute this refund.");
      case "gateway_failed":
        return badRequest("The gateway rejected the refund; parked as dead-letter — reconcile manually.");
    }
  }
  return ok({ refund: result.refund });
}
