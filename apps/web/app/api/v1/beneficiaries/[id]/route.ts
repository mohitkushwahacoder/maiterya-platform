import { NextResponse } from "next/server";
import { beneficiaryUpdateSchema } from "@core/validation/schemas";
import { updateBeneficiary } from "@core/repos/programs";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** PATCH /api/v1/beneficiaries/[id] — support note / status / program / consent. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  const roles = user?.roles ?? [];
  const mayManage = user && roles.some((r) =>
    ["programme_manager", "admin", "super_admin", "safeguarding_officer"].includes(r) ||
    ["district_coordinator", "state_coordinator"].includes(r));
  if (!user || !mayManage) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const { id } = await params;
  const parsed = await parseBody(req, beneficiaryUpdateSchema);
  if ("response" in parsed) return parsed.response;
  const row = updateBeneficiary(user, id, parsed.data);
  if (!row) return notFound("Beneficiary not found.", parsed.requestId);
  if ("error" in row) {
    return badRequest(
      row.error === "out_of_scope"
        ? "Your scope does not cover this beneficiary's district."
        : "Update failed.",
      parsed.requestId,
    );
  }
  return ok({ beneficiary: row }, parsed.requestId);
}
