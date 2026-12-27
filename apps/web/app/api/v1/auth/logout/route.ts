import { logout, SESSION_COOKIE } from "@core/auth/session";
import { ok } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/auth/logout — drop the session cookie. */
export async function POST(req: Request) {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (match) await logout(decodeURIComponent(match[1]!));
  const res = ok({ loggedOut: true });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
