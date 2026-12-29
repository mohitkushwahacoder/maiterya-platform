import { hashPassword, generateSessionToken, hashSessionToken, verifyPassword, verifyTotp } from "@core/auth/crypto";
import { st } from "@db/client";
import type { AuthUser } from "@core/auth/permissions";
import type { RoleKey } from "../domain/enums";

/* ── Session store seam (ADR-004: opaque tokens, DB-backed).
   SQLite is the interim store (ADR-003 amendment); the Postgres sessions
   table in db/schema.ts is the production target. ── */

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // standard role: 8h idle class (docs/05 §6)

/** Demo users seeded for the workspace; production uses DB + invitation flow (FR-AUTH-010). */
const DEMO_USERS = new Map<string, { password: string }>([
  ["admin@maiterya.example", { password: "ChangeMe!Admin123" }],
  ["reviewer@maiterya.example", { password: "ChangeMe!Review123" }],
  ["writer@maiterya.example", { password: "ChangeMe!Writer123" }],
  ["contentreview@maiterya.example", { password: "ChangeMe!CReview123" }],
  ["finance@maiterya.example", { password: "ChangeMe!Finance123" }],
  // programme manager demo login (docs/05 §13: program lifecycle owner)
  ["pm@maiterya.example", { password: "ChangeMe!PM123" }],
  // R5 institution records demo login (partnership manager class)
  ["partnerships@maiterya.example", { password: "ChangeMe!Partner123" }],
  // R5 coordinator demo logins — scoped accounts (db/seed.ts carries the scopes)
  ["raj.coordinator@maiterya.example", { password: "ChangeMe!Coord123" }],
  ["jaipur.coordinator@maiterya.example", { password: "ChangeMe!Dist123" }],
  // R5 field-capture demo login (PWA offline evaluation): district-scoped field worker
  ["meena.field@maiterya.example", { password: "ChangeMe!Field123" }],
]);

interface LoginRecord {
  id: string;
  roles: RoleKey[];
  scopes: { type: string }[];
  passwordHash: string;
  mfa: boolean;
}

function findLogin(email: string): LoginRecord | null {
  // seeded demo logins resolve through the SQLite users registry (db/seed.ts)
  const row = st(`SELECT id, email, roles, scopes, mfa, password_hash FROM users WHERE email = ?`)
    .get(email) as { id: string; email: string; roles: string; scopes: string; mfa: number; password_hash: string | null } | undefined;
  const roles = row ? (JSON.parse(row.roles) as string[]) : [];
  const seeded = DEMO_USERS.get(email);
  const passwordHash = row?.password_hash ?? (seeded ? hashPassword(seeded.password) : null);
  if (!passwordHash) return null;
  const record: LoginRecord = {
    id: row?.id ?? "u-" + email.replace(/[^a-z0-9]/gi, "").slice(0, 24),
    roles: (roles.length > 0 ? roles : ["volunteer"]) as RoleKey[],
    scopes: row ? (JSON.parse(row.scopes) as { type: string }[]) : [{ type: "global" }],
    passwordHash,
    mfa: roles.includes("admin") || roles.includes("super_admin") || roles.includes("finance_manager"),
  };
  // persist the lazily-hashed demo password so future logins re-use the hash
  if (row && !row.password_hash) {
    st(`UPDATE users SET password_hash = ? WHERE id = ?`).run(passwordHash, row.id);
  }
  return record;
}

export function storeCredential(email: string, password: string): void {
  st(`UPDATE users SET password_hash = ? WHERE email = ?`).run(hashPassword(password), email.toLowerCase());
}

export async function login(email: string, password: string, totpCode?: string) {
  const found = findLogin(email.toLowerCase().trim());
  if (!found || !found.passwordHash) {
    return { error: "invalid" as const };
  }
  if (!verifyPassword(password, found.passwordHash)) {
    return { error: "invalid" as const };
  }
  // MFA for admin- and finance-class (FR-AUTH-006 + docs/15 §10 "finance roles +
  // MFA enforced"): production enrolls TOTP; demo accounts share a fixed secret
  if (found.mfa) {
    if (!totpCode) return { error: "mfa_required" as const };
    if (!verifyTotp("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", totpCode)) {
      return { error: "mfa_invalid" as const };
    }
  }
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const user: AuthUser & { email?: string } = { id: found.id, roles: found.roles, scopes: found.scopes as AuthUser["scopes"] };
  st(
    `INSERT INTO sessions (token_hash, user_json, expires_at) VALUES (?, ?, ?)`,
  ).run(tokenHash, JSON.stringify({ ...user, email }), Date.now() + SESSION_TTL_MS);
  return { token, user: { id: found.id, roles: found.roles, scopes: found.scopes as AuthUser["scopes"] } };
}

export async function resolveSession(token: string): Promise<AuthUser | null> {
  const tokenHash = hashSessionToken(token);
  const row = st(`SELECT token_hash, user_json, expires_at FROM sessions WHERE token_hash = ?`)
    .get(tokenHash) as { token_hash: string; user_json: string; expires_at: number } | undefined;
  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    st(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  const user = JSON.parse(row.user_json) as AuthUser & { email?: string };
  // R5: roles/scopes are re-resolved from the users registry on every request
  // so role revocation and scope changes take effect immediately, not at next
  // login (the session snapshot is only a fallback for missing rows).
  const fresh = st(`SELECT roles, scopes FROM users WHERE id = ?`).get(user.id) as
    | { roles: string; scopes: string }
    | undefined;
  if (fresh) {
    return {
      id: user.id,
      roles: JSON.parse(fresh.roles) as AuthUser["roles"],
      scopes: JSON.parse(fresh.scopes) as AuthUser["scopes"],
    };
  }
  return { id: user.id, roles: user.roles, scopes: user.scopes };
}

export async function logout(token: string): Promise<void> {
  st(`DELETE FROM sessions WHERE token_hash = ?`).run(hashSessionToken(token));
}

/** Cookie helper: HTTP-only, Secure, SameSite (docs/13 §2.2). */
export const SESSION_COOKIE = "maiterya_session";

export function extractToken(req: Request): string | null {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]!) : null;
}

export async function requireStaff(req: Request): Promise<AuthUser | null> {
  const token = extractToken(req);
  if (!token) return null;
  return resolveSession(token);
}
