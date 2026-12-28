import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest, parseBody } from "@core/http/respond";
import { donationsGate, setDonationsGate } from "@core/repos/finance";
import { donationGateSchema } from "@core/validation/schemas";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/finance/gate — donations gate state + stored L-1 metadata. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  return ok({ gate: donationsGate() });
}

/**
 * POST /api/v1/admin/finance/gate — enable/disable online donations
 * (settings.manage: admin/super_admin; ADR-005 stored metadata). Enabling
 * requires complete L-1 evidence; disabling is always allowed.
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "settings.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Only admin-class users can change the donations gate.", details: [] } }, { status: 403 });
  }
  const parsed = await parseBody(req, donationGateSchema);
  if ("response" in parsed) return parsed.response;

  const result = setDonationsGate(user, parsed.data.enabled, parsed.data.metadata);
  if (!result.ok) {
    return badRequest(result.reason, parsed.requestId);
  }
  return ok({ gate: donationsGate(), requestId: parsed.requestId });
}
