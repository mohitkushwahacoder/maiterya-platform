import { NextResponse } from "next/server";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";
import { listDonationsForUser } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/** GET /api/v1/users/me/donations — the signed-in donor's own donation history
 *  with receipt numbers (receipt PDFs live at .../receipt). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Sign in to see your donations.", details: [] } }, { status: 403 });
  }
  return ok({ donations: listDonationsForUser(user.id) });
}
