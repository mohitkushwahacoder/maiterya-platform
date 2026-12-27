import { hashPassword, generateSessionToken, hashSessionToken, verifyPassword, verifyTotp } from "@core/auth/crypto";
import type { AuthUser } from "@core/auth/permissions";
import type { RoleKey } from "../domain/enums";

/* ── Session store seam (ADR-004: opaque tokens, DB-backed in production).
   Demo mode uses an in-process store; Postgres sessions table exists in the schema. ── */

interface DemoUser extends AuthUser {
  email: string;
  passwordHash: string;
  totpSecret?: string | null;
}

interface SessionRecord {
  tokenHash: string;
  user: AuthUser & { email?: string; passwordHash?: string; totpSecret?: string | null };
  expiresAt: number;
}

const globalForSessions = globalThis as unknown as { __maiteryaSessions?: Map<string, SessionRecord> };
const sessions: Map<string, SessionRecord> = (globalForSessions.__maiteryaSessions ??= new Map());

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // standard role: 8h idle class (docs/05 §6)

/** Demo users seeded for the workspace; production uses DB + invitation flow (FR-AUTH-010). */
const DEMO_USERS = new Map<string, DemoUser>([
  [
    "admin@maiterya.example",
    {
      id: "u-admin", email: "admin@maiterya.example", passwordHash: hashPassword("ChangeMe!Admin123"),
      roles: ["admin"], scopes: [{ type: "global" }], totpSecret: null,
    },
  ],
  [
    "reviewer@maiterya.example",
    {
      id: "u-rev", email: "reviewer@maiterya.example", passwordHash: hashPassword("ChangeMe!Review123"),
      roles: ["programme_manager"], scopes: [{ type: "global" }], totpSecret: null,
    },
  ],
  [
    "writer@maiterya.example",
    {
      id: "u-writer", email: "writer@maiterya.example", passwordHash: hashPassword("ChangeMe!Writer123"),
      roles: ["content_editor"], scopes: [{ type: "global" }], totpSecret: null,
    },
  ],
  [
    "contentreview@maiterya.example",
    {
      id: "u-crev", email: "contentreview@maiterya.example", passwordHash: hashPassword("ChangeMe!CReview123"),
      roles: ["content_reviewer"], scopes: [{ type: "global" }], totpSecret: null,
    },
  ],
]);

// expose password hashes through a typed view for login
const demoLogin = (email: string) => DEMO_USERS.get(email);

/** Password store for self-registered accounts (demo: same map as the registry). */
const globalForCreds = globalThis as unknown as { __maiteryaCreds?: Map<string, string> };
const credentials = (): Map<string, string> => (globalForCreds.__maiteryaCreds ??= new Map());

export function storeCredential(email: string, password: string): void {
  credentials().set(email.toLowerCase(), hashPassword(password));
}

// id lookup for self-registered accounts without importing platform.ts (cycle-free)
const globalForReg = globalThis as unknown as { __maiteryaUsers?: Map<string, { id: string; email: string }> };
const registeredUsers = (): Map<string, { id: string; email: string }> =>
  (globalForReg.__maiteryaUsers ??= new Map());
function findRegisteredUser(email: string): { id: string; email: string } | undefined {
  return [...registeredUsers().values()].find((u) => u.email === email.toLowerCase());
}

function findLogin(email: string): { id: string; roles: RoleKey[]; scopes: { type: string }[]; passwordHash: string; mfa: boolean } | null {
  const seeded = demoLogin(email);
  if (seeded) return { id: seeded.id, roles: seeded.roles, scopes: seeded.scopes, passwordHash: seeded.passwordHash, mfa: seeded.roles.includes("admin") || seeded.roles.includes("super_admin") };
  const hash = credentials().get(email);
  if (hash) {
    // self-registered account: reuse the users-registry record so ids (and
    // notification routing) stay stable across logins
    const rec = findRegisteredUser(email);
    return { id: rec?.id ?? "u-" + email.replace(/[^a-z0-9]/gi, "").slice(0, 24), roles: ["volunteer"], scopes: [{ type: "global" }], passwordHash: hash, mfa: false };
  }
  return null;
}

export async function login(email: string, password: string, totpCode?: string) {
  const found = findLogin(email.toLowerCase().trim());
  if (!found || !found.passwordHash) {
    return { error: "invalid" as const };
  }
  if (!verifyPassword(password, found.passwordHash)) {
    return { error: "invalid" as const };
  }
  // MFA for admin-class (FR-AUTH-006): production enrolls TOTP; demo admin has a fixed secret
  if (found.mfa) {
    if (!totpCode) return { error: "mfa_required" as const };
    if (!verifyTotp("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", totpCode)) {
      return { error: "mfa_invalid" as const };
    }
  }
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const user: AuthUser & { email?: string } = { id: found.id, roles: found.roles, scopes: found.scopes as AuthUser["scopes"] };
  sessions.set(tokenHash, {
    tokenHash,
    user: { ...user, email },
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return { token, user: { id: found.id, roles: found.roles, scopes: found.scopes as AuthUser["scopes"] } };
}

export async function resolveSession(token: string): Promise<AuthUser | null> {
  const tokenHash = hashSessionToken(token);
  const rec = sessions.get(tokenHash);
  if (!rec || rec.expiresAt <= Date.now()) {
    if (rec) sessions.delete(tokenHash);
    return null;
  }
  return { id: rec.user.id, roles: rec.user.roles, scopes: rec.user.scopes };
}

export async function logout(token: string): Promise<void> {
  sessions.delete(hashSessionToken(token));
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
