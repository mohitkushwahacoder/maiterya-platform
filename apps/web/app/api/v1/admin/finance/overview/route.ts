import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";
import { donationsGate, listPaymentOrders, listDonations, listReceipts, listRefunds, listExpenses, earmarkableProjects, REFUND_DUAL_CONTROL_THRESHOLD_PAISE } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/finance/overview — finance console data (donations.manage).
 *  Donor PII is visible to the finance class only (docs/15 §9); this surface
 *  is finance_manager-only by capability. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }

  const gate = donationsGate();
  return ok({
    gate: { enabled: gate.enabled, metadata: gate.metadata, updatedAt: gate.updatedAt },
    refundDualControlThresholdPaise: REFUND_DUAL_CONTROL_THRESHOLD_PAISE,
    earmarkableProjects: earmarkableProjects(),
    paymentOrders: listPaymentOrders(50),
    donations: listDonations(50),
    receipts: listReceipts(50),
    refunds: listRefunds(50),
    expenses: listExpenses(50),
  });
}
