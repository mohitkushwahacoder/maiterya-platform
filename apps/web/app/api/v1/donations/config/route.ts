import { NextResponse } from "next/server";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";
import { donationsGate, earmarkableProjects, MIN_AMOUNT_PAISE, MAX_AMOUNT_PAISE } from "@core/repos/finance";
import { paymentGateway } from "@core/repos/gateway";

export const dynamic = "force-dynamic";

/** GET /api/v1/donations/config — public donate-page configuration.
 *  Pre-gate (docs/15 §1): enabled=false keeps the page informational; the
 *  deductibility sentence is exposed ONLY from stored gate metadata. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const gate = donationsGate();
  return ok({
    enabled: gate.enabled,
    currency: "INR",
    minAmountPaise: MIN_AMOUNT_PAISE,
    maxAmountPaise: MAX_AMOUNT_PAISE,
    /** sandbox flag surfaces the simulated-pay control in the donate UI only in sandbox mode */
    sandbox: paymentGatewaySafe() === "sandbox",
    deduction80g: gate.enabled && gate.metadata?.deduction80g
      ? { number: gate.metadata.deduction80g.number, validTo: gate.metadata.deduction80g.validTo }
      : null,
    purposes: gate.enabled
      ? [{ type: "general", label: "General fund" }, ...earmarkableProjects().map((p) => ({ type: "project" as const, label: p.title, projectId: p.id }))]
      : [],
  });
}

function paymentGatewaySafe(): string {
  try {
    return paymentGateway().driver;
  } catch {
    return "unknown";
  }
}
