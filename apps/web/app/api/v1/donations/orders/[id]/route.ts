import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok, notFound } from "@core/http/respond";
import { paymentOrderStatus } from "@core/repos/finance";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/donations/orders/:id — order status polling (docs/15 §3).
 * The status page polls this and never trusts the gateway redirect alone.
 * Public-safe view: status/amount/purpose only, no donor PII.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { id } = await params;
  const status = paymentOrderStatus(id);
  if (!status) return notFound("Order not found.");
  return ok({ order: status });
}
