import { NextResponse } from "next/server";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest } from "@core/http/respond";
import { sandboxSimulatePayment, sandboxEmitWebhook, sandboxMarkForeignIssuer, paymentGateway } from "@core/repos/gateway";
import { processWebhook } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/donations/sandbox-pay — SANDBOX GATEWAY ONLY.
 * Simulates the donor completing payment on the hosted checkout: flips the
 * sandbox order to paid, then emits the signed webhook exactly as the
 * gateway would, so the real webhook path (verify → dedupe → re-fetch →
 * match → materialise) runs end-to-end. 404 whenever the configured driver
 * is not the sandbox.
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  if (paymentGateway().driver !== "sandbox") {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Not found.", details: [] } }, { status: 404 });
  }

  let payload: { gatewayOrderRef?: string; foreign?: boolean };
  try {
    payload = (await req.json()) as typeof payload;
  } catch {
    return badRequest("Invalid JSON body.");
  }
  const ref = payload.gatewayOrderRef?.trim();
  if (!ref) return badRequest("gatewayOrderRef is required.");

  // test hook: simulate a foreign-issuer card to exercise the pre-FCRA path
  if (payload.foreign) sandboxMarkForeignIssuer(ref);

  const paid = sandboxSimulatePayment(ref);
  if (!paid.ok) return badRequest("Unknown sandbox gateway order ref.");

  const { rawBody, signature } = sandboxEmitWebhook({
    eventId: `sbxevt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
    orderRef: ref,
    eventType: "payment.captured",
    amountPaise: paid.order?.amountPaise,
    currency: paid.order?.currency,
  });
  const result = processWebhook(rawBody, signature);
  return ok({ outcome: result.outcome, http: result.http });
}
