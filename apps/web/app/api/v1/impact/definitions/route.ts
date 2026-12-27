import { listIndicators } from "@core/repos/platform";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/impact/definitions — indicator definitions, EN/HI (docs/12 §2.1). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);
  return ok({ indicators: listIndicators() });
}
