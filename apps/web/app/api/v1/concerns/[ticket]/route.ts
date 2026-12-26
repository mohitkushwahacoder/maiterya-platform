import { repos } from "@core/repos/demo";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { notFound, ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/concerns/:ticket — status only, no PII (FR-FLD-005 acceptance). */
export async function GET(req: Request, ctx: { params: Promise<{ ticket: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { ticket } = await ctx.params;
  const row = await repos().concerns.findByTicket(decodeURIComponent(ticket));
  if (!row) return notFound("Ticket not found.");
  // deliberately minimal payload: no contact details, no description
  return ok({ ticketNo: row.ticketNo, status: row.status, submittedAt: row.submittedAt });
}
