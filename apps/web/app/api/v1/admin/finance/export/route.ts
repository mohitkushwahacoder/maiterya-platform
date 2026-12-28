import { NextResponse } from "next/server";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { export10bd } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/finance/export?year=YYYY — 10BD/10BE-shaped CSV of
 * donations for statutory filing prep (docs/15 §8). Finance class only.
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "donations.manage")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Finance class only.", details: [] } }, { status: 403 });
  }

  const yearParam = new URL(req.url).searchParams.get("year");
  const year = yearParam && /^\d{4}$/.test(yearParam) ? Number(yearParam) : new Date().getFullYear();
  const csv = export10bd(year, user);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="maiterya-10bd-${year}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
