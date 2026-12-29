import { NextResponse } from "next/server";
import { beneficiaryCreateSchema } from "@core/validation/schemas";
import { listBeneficiaries, createBeneficiary } from "@core/repos/programs";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** Beneficiary module access (privacy-by-design): managers/admin/safeguarding/
 * coordinators — coordinators are geography-scoped inside the repo layer. */
const BENEFICIARY_ROLES = [
  "programme_manager", "admin", "super_admin", "safeguarding_officer",
  "district_coordinator", "state_coordinator",
];

function mayView(user: { roles: string[] }): boolean {
  return user.roles.some((r) => BENEFICIARY_ROLES.includes(r));
}
function mayManage(user: { roles: string[] }): boolean {
  return user.roles.some((r) => ["programme_manager", "admin", "super_admin"].includes(r));
}

/** GET /api/v1/beneficiaries — scope-filtered registry (name shown to authorised staff only). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user || !mayView(user)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  return ok({ beneficiaries: listBeneficiaries(user) });
}

/** POST /api/v1/beneficiaries — register (managers+ only; audit-logged). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user || !mayManage(user)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const parsed = await parseBody(req, beneficiaryCreateSchema);
  if ("response" in parsed) return parsed.response;
  try {
    return ok({ beneficiary: createBeneficiary(user, parsed.data) }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}
