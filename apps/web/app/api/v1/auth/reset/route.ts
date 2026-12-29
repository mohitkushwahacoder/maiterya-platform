import { passwordResetSchema } from "@core/validation/schemas";
import { consumeResetToken } from "@core/auth/password-reset";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, badRequest } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/reset — set a new password with a valid reset token. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, passwordResetSchema);
  if ("response" in parsed) return parsed.response;

  const outcome = consumeResetToken(parsed.data.token, parsed.data.password);
  if (outcome === "ok") {
    return ok({ reset: true, message: "Password updated — sign in with your new password." });
  }
  const messages: Record<string, string> = {
    invalid: "This reset link is not valid. Request a new one.",
    expired: "This reset link has expired. Request a new one.",
    used: "This reset link was already used. Request a new one.",
  };
  return badRequest(messages[outcome] ?? "Reset failed.");
}
