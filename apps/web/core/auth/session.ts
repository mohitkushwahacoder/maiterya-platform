import { hashPassword, generateSessionToken, hashSessionToken, verifyPassword, verifyTotp } from "@core/auth/crypto";
import type { AuthUser } from "@core/auth/permissions";

/* ── Session store seam (ADR-004: opaque tokens, DB-backed in production).
   Demo mode uses an in-process store; Postgres sessions table exists in the schema. ── */

interface DemoUser extends AuthUser {
  email: string;
  passwordHash: string;
  totpSecret?: string | null;
}

interface SessionRecord {
  tokenHash: string;
  user: DemoUser;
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

export async function login(email: string, password: string, totpCode?: string) {
  const user = demoLogin(email.toLowerCase().trim());
  if (!user || !user.passwordHash) {
    return { error: "invalid" as const };
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return { error: "invalid" as const };
  }
  // MFA for admin-class (FR-AUTH-006): production enrolls TOTP; demo admin has a fixed secret
  if (user.roles.includes("admin") || user.roles.includes("super_admin")) {
    if (!totpCode) return { error: "mfa_required" as const };
    if (!verifyTotp("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP", totpCode)) {
      return { error: "mfa_invalid" as const };
    }
  }
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  sessions.set(tokenHash, {
    tokenHash,
    user: { ...user, email },
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return { token, user: { id: user.id, roles: user.roles, scopes: user.scopes } };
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
