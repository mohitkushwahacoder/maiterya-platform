import { enquirySchema } from "@core/validation/schemas";
import { repos } from "@core/repos/demo";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/enquiries — routed to internal queues by type (FR-PART-001). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, enquirySchema);
  if ("response" in parsed) return parsed.response;

  try {
    const row = await repos().enquiries.create(parsed.data);
    return ok({ id: row.id, status: row.status }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}
