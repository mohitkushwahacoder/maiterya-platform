import { repos } from "@core/repos/demo";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/help/contacts — verified help directory (docs/12 §2.1). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const rows = await repos().content.helpContacts();
  return ok({ contacts: rows });
}
