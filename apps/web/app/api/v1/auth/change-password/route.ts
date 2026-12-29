import { z } from "zod";
import { changePassword } from "@core/auth/password-reset";
import { requireStaff } from "@core/auth/session";
import { st } from "@db/client";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, badRequest } from "@core/http/respond";
import { randomUUID } from "node:crypto";

export const dynamic = "force-dynamic";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
});

/** POST /api/v1/auth/change-password — signed-in password change (Settings).
 * Verifies the current password; audit-logged. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return Response.json(
      { error: { code: "FORBIDDEN", message: "Sign in first.", details: [] } },
      { status: 401 },
    );
  }

  const parsed = await parseBody(req, changePasswordSchema);
  if ("response" in parsed) return parsed.response;

  const done = changePassword(user.id, parsed.data.currentPassword, parsed.data.newPassword);
  if (!done) {
    return badRequest("Your current password is not correct.");
  }

  st(`INSERT INTO audit_log (id, at, actor_id, actor_name, action, target_type, target_id, summary)
      VALUES (?, ?, ?, ?, 'auth.password_change', 'user', ?, 'Password changed from Settings')`).run(
    "al-" + randomUUID().slice(0, 8),
    new Date().toISOString(),
    user.id,
    user.roles.join(","),
    user.id,
  );

  return ok({ changed: true });
}
