import { passwordResetRequestSchema } from "@core/validation/schemas";
import { createResetToken } from "@core/auth/password-reset";
import { st } from "@db/client";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/auth/forgot — request a password reset link.
 * Always 200 (no account enumeration). Rate limited (auth class: brute force).
 * Email delivery is an external integration (SMTP provider pending): in
 * DEMO_MODE the response carries the reset link so the workflow is
 * completable in the sandbox; production must not expose the token.
 */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, passwordResetRequestSchema);
  if ("response" in parsed) return parsed.response;

  const row = st(`SELECT id FROM users WHERE email = ?`).get(parsed.data.email) as
    | { id: string }
    | undefined;

  let demoResetUrl: string | undefined;
  if (row) {
    const token = createResetToken(row.id);
    // demo-only surface (documented limitation): the sandbox has no SMTP; the
    // link is returned so the reset flow can be exercised end-to-end.
    if (process.env.DEMO_MODE === "1") {
      demoResetUrl = `/login/reset?token=${encodeURIComponent(token)}`;
    }
  }

  return ok({
    message:
      "If an account exists for that email, a reset link has been sent. The link expires in 30 minutes.",
    ...(demoResetUrl ? { demoResetUrl } : {}),
  });
}
