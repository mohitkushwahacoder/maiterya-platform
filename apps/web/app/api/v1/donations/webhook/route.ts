import { NextResponse } from "next/server";
import { processWebhook } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/donations/webhook — gateway callback (docs/15 §3).
 * Verify signature → dedupe by event id → re-fetch order from the gateway
 * API → match amount+currency → transition. The response body never echoes
 * internal state; only the outcome code for the gateway's retry logic.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  if (rawBody.length > 64 * 1024) {
    return NextResponse.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Rejected.", details: [] } }, { status: 413 });
  }
  const signature = req.headers.get("x-maiterya-signature");
  const result = processWebhook(rawBody, signature);
  return NextResponse.json({ received: true, outcome: result.outcome }, { status: result.http });
}
