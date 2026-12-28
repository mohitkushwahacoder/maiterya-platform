import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest, parseBody } from "@core/http/respond";
import { listRefunds, recordRefund, REFUND_DUAL_CONTROL_THRESHOLD_PAISE } from "@core/repos/finance";
import { refundRecordSchema } from "@core/validation/schemas";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/finance/refunds — refund queue (finance class). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  return ok({ refunds: listRefunds(100), dualControlThresholdPaise: REFUND_DUAL_CONTROL_THRESHOLD_PAISE });
}

/**
 * POST /api/v1/admin/finance/refunds — record a refund (docs/15 §5): a
 * single finance_manager can execute; refunds at/above the threshold are
 * parked 'recorded' until a second finance user approves (dual control).
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  const parsed = await parseBody(req, refundRecordSchema);
  if ("response" in parsed) return parsed.response;

  const amountPaise = Math.round(parsed.data.amountInRupees * 100);
  const result = recordRefund(user, parsed.data.donationId, amountPaise, parsed.data.reason);
  if (!result.ok) {
    switch (result.reason) {
      case "not_found":
        return badRequest("Donation not found.", parsed.requestId);
      case "not_active":
        return badRequest("Donation is not active (already fully refunded).", parsed.requestId);
      case "exceeds_donation":
        return badRequest("Refund amount exceeds the donation amount.", parsed.requestId);
      case "gateway_failed":
        return badRequest("The gateway rejected the refund; refund parked as dead-letter — reconcile manually.", parsed.requestId);
    }
  }
  return ok({
    refund: result.refund,
    requiresSecondApproval: result.requiresSecondApproval,
    requestId: parsed.requestId,
  });
}
