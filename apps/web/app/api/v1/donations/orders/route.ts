import { NextResponse } from "next/server";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest, parseBody } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";
import { createPaymentOrder } from "@core/repos/finance";
import { donationOrderSchema } from "@core/validation/schemas";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/donations/orders — create a payment order (docs/15 §3).
 * Public (guest donors allowed); the donor's account is attached when the
 * session cookie is present. Pre-gate the API refuses with
 * DONATIONS_NOT_ENABLED. Idempotent on the client-generated key.
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req); // optional for guests
  const parsed = await parseBody(req, donationOrderSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const amountPaise = Math.round(input.amountInRupees * 100);
  const result = createPaymentOrder({
    idempotencyKey: input.idempotencyKey,
    purpose: input.purpose,
    projectId: input.projectId,
    amountPaise,
    currency: input.currency,
    donorName: input.donor.name,
    donorEmail: input.donor.email,
    donorPan: input.donor.pan || undefined,
  }, user);

  if (!result.ok) {
    switch (result.reason) {
      case "not_enabled":
        return NextResponse.json(
          { error: { code: "DONATIONS_NOT_ENABLED", message: "Online donations are not enabled yet; see /donate for how to support right now.", details: [] } },
          { status: 403 },
        );
      case "foreign_source_rejected":
        return badRequest("Only Indian Rupee (INR) online donations are accepted at this stage; foreign contributions cannot be accepted online (pre-FCRA).", parsed.requestId);
      case "amount_out_of_range":
        return badRequest("Amount must be between ₹100 and ₹10,00,000 per online order.", parsed.requestId);
      case "not_earmarkable":
        return badRequest("Project-earmarked giving is only available for projects flagged earmarkable; choose the general fund or an earmarked project.", parsed.requestId);
      case "duplicate_idempotency_conflict":
        return NextResponse.json(
          { error: { code: "IDEMPOTENCY_CONFLICT", message: "This idempotency key was already used for a different order.", details: [] } },
          { status: 409 },
        );
    }
  }

  return ok({
    order: {
      id: result.order.id,
      status: result.order.status,
      amountPaise: result.order.amountPaise,
      currency: result.order.currency,
      purpose: result.order.purpose,
      projectId: result.order.projectId,
    },
    checkoutUrl: result.checkoutUrl,
    requestId: parsed.requestId,
  });
}
