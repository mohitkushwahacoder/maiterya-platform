import { login, logout, SESSION_COOKIE, extractToken } from "@core/auth/session";
import { loginSchema } from "@core/validation/schemas";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/login-mfa — second step for admin-class logins (FR-AUTH-006). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, loginSchema.extend({ totp: z.string().trim().regex(/^\d{6}$/) }));
  if ("response" in parsed) return parsed.response;

  const result = await login(parsed.data.email, parsed.data.password, parsed.data.totp);
  if ("error" in result) {
    return ok({ error: result.error });
  }
  const res = ok({ userId: result.user!.id, roles: result.user!.roles });
  res.cookies.set(SESSION_COOKIE, result.token!, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  return res;
}

/** POST with action=logout in production; here DELETE revokes the current session. */
export async function DELETE(req: Request) {
  const token = extractToken(req);
  if (token) await logout(token);
  const res = ok({ loggedOut: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

import { z } from "zod";
