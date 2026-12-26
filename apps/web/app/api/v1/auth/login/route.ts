import { NextResponse } from "next/server";
import { loginSchema } from "@core/validation/schemas";
import { login, SESSION_COOKIE } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/login — rate-limited; generic errors (no user enumeration). MFA for admin-class. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "auth");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, loginSchema);
  if ("response" in parsed) return parsed.response;

  const result = await login(parsed.data.email, parsed.data.password, undefined);
  if (result.error === "invalid") {
    return NextResponse.json(
      { error: { code: "AUTH_INVALID", message: "Email or password is incorrect.", details: [] } },
      { status: 401 },
    );
  }
  if (result.error === "mfa_required") {
    return ok({ mfaRequired: true, message: "Enter your authenticator code." });
  }

  const res = ok({ userId: result.user!.id, roles: result.user!.roles });
  res.cookies.set(SESSION_COOKIE, result.token!, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_COOKIE,
  });
  return res;
}

const SESSION_TTL_COOKIE = 8 * 60 * 60;
