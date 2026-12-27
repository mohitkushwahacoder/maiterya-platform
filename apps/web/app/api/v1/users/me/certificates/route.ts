import { listForUser } from "@core/repos/certificates";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/users/me/certificates — own participation certificates (docs/12 §2.4, P1). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Not signed in.", details: [] } },
      { status: 401 },
    );
  }
  const certificates = listForUser(user.id);
  return ok({
    certificates,
    verificationUrl: "/verify",
  });
}
