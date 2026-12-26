import { NextResponse } from "next/server";
import { concernReportSchema } from "@core/validation/schemas";
import { repos } from "@core/repos/demo";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/concerns — public, rate-limited; ticket returned, contact never public (FR-FLD-005). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, concernReportSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const row = await repos().concerns.create(parsed.data);
    return ok({ ticketNo: row.ticketNo, status: row.status }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}
