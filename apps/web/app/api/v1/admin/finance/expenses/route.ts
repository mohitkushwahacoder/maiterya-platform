import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, badRequest, parseBody } from "@core/http/respond";
import { listExpenses, recordExpense, projectUtilisation } from "@core/repos/finance";
import { expenseRecordSchema } from "@core/validation/schemas";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/finance/expenses — recorded expenses + per-project utilisation. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  const projectId = new URL(req.url).searchParams.get("projectId") ?? undefined;
  return ok({
    expenses: listExpenses(100),
    utilisation: projectId ? projectUtilisation(projectId) : null,
  });
}

/** POST /api/v1/admin/finance/expenses — record an expense with voucher ref
 *  (docs/15 §6/§7); fees recorded as their own category for net/gross reports. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }
  const parsed = await parseBody(req, expenseRecordSchema);
  if ("response" in parsed) return parsed.response;

  const amountPaise = Math.round(parsed.data.amountInRupees * 100);
  const result = recordExpense(user, {
    projectId: parsed.data.projectId ?? null,
    category: parsed.data.category,
    amountPaise,
    voucherRef: parsed.data.voucherRef,
    incurredOn: parsed.data.incurredOn,
    note: parsed.data.note || undefined,
  });
  if ("error" in result) return badRequest("Amount must be a positive whole-paise value.", parsed.requestId);
  return ok({ expense: result, requestId: parsed.requestId });
}
