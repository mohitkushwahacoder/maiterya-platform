import { NextResponse } from "next/server";
import { registerSchema } from "@core/validation/schemas";
import { registerUser, audit, notify } from "@core/repos/platform";
import { login, storeCredential, SESSION_COOKIE } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, badRequest } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/register — self-service volunteer-class account (FR-AUTH-001). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, registerSchema);
  if ("response" in parsed) return parsed.response;

  const rec = registerUser(
    parsed.data.email,
    parsed.data.password,
    parsed.data.name,
    parsed.data.preferredLanguage,
  );
  if ("error" in rec) {
    const message =
      rec.error === "exists"
        ? "An account with this email already exists."
        : "Password needs at least 12 characters.";
    return badRequest(message, parsed.requestId);
  }

  audit(null, "user.register", "user", rec.id, `self-registration ${rec.email}`);
  notify(rec.id, "welcome", "Welcome to MAITERYA", "Your volunteer account is ready. Browse campaigns and events, and register for activities.");

  // make the credential resolvable by login() before the immediate sign-in
  storeCredential(parsed.data.email, parsed.data.password);

  // sign the new account straight in (no email verification in demo mode)
  const result = await login(parsed.data.email, parsed.data.password);
  if (result.error) {
    return ok({ userId: rec.id, requiresLogin: true }, parsed.requestId);
  }
  const res = ok({ userId: rec.id, roles: result.user!.roles }, parsed.requestId);
  res.cookies.set(SESSION_COOKIE, result.token!, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  return res;
}
