import { z } from "zod";
import { requireStaff } from "@core/auth/session";
import { st } from "@db/client";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok } from "@core/http/respond";
import { audit } from "@core/repos/platform";

export const dynamic = "force-dynamic";

const preferencesSchema = z.object({
  preferredLanguage: z.enum(["en", "hi"]),
});

/** POST /api/v1/users/me/preferences — set UI language preference (Settings). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) {
    return Response.json({ error: { code: "FORBIDDEN", message: "Sign in first.", details: [] } }, { status: 401 });
  }
  const parsed = await parseBody(req, preferencesSchema);
  if ("response" in parsed) return parsed.response;

  st(`UPDATE users SET preferred_language = ? WHERE id = ?`).run(parsed.data.preferredLanguage, user.id);
  audit(user, "user.preferences", "user", user.id, `Preferred language set to ${parsed.data.preferredLanguage}`);
  return ok({ preferredLanguage: parsed.data.preferredLanguage }, parsed.requestId);
}
