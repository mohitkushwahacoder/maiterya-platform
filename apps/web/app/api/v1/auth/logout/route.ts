import { logout, SESSION_COOKIE } from "@core/auth/session";
import { ok } from "@core/http/respond";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/logout — drop the session cookie.
 * `?redirect=1` (used by the shell's sign-out form) lands on /login instead of JSON. */
export async function POST(req: Request) {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (match) await logout(decodeURIComponent(match[1]!));

  const wantsRedirect = new URL(req.url).searchParams.get("redirect");
  if (wantsRedirect) {
    const res = NextResponse.redirect(new URL("/login", req.url), { status: 303 });
    res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  }
  const res = ok({ loggedOut: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
