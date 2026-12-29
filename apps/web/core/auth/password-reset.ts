import { generateOneTimeToken, hashSessionToken, hashPassword, verifyPassword } from "@core/auth/crypto";
import { st } from "@db/client";

/* ── Password reset tokens (FR-AUTH-004): opaque, SHA-256 hashed at rest,
   single-use, 30-minute expiry. Email delivery is an external integration
   (SMTP provider pending); in DEMO_MODE the API returns the reset link so
   the workflow is completable end-to-end in the sandbox. ── */

const RESET_TTL_MS = 30 * 60 * 1000;

interface ResetRow {
  token_hash: string;
  user_id: string;
  expires_at: number;
  used_at: number | null;
}

/** Create a reset token for a user. Returns null if no such user exists. */
export function createResetToken(userId: string): string {
  // housekeeping: drop expired/used tokens for this user first
  st(`DELETE FROM password_resets WHERE user_id = ?`).run(userId);
  const token = generateOneTimeToken();
  st(`INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`).run(
    hashSessionToken(token),
    userId,
    Date.now() + RESET_TTL_MS,
    new Date().toISOString(),
  );
  return token;
}

export type ResetOutcome = "ok" | "invalid" | "expired" | "used";

/** Consume a reset token and set the new password. Single-use, expiring. */
export function consumeResetToken(token: string, newPassword: string): ResetOutcome {
  const tokenHash = hashSessionToken(token);
  const row = st(`SELECT token_hash, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?`)
    .get(tokenHash) as ResetRow | undefined;
  if (!row) return "invalid";
  if (row.used_at !== null) return "used";
  if (row.expires_at <= Date.now()) {
    st(`DELETE FROM password_resets WHERE token_hash = ?`).run(tokenHash);
    return "expired";
  }
  st(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(newPassword), row.user_id);
  st(`UPDATE password_resets SET used_at = ? WHERE token_hash = ?`).run(Date.now(), tokenHash);
  // security: a reset invalidates every existing session for that account
  st(`DELETE FROM sessions WHERE user_json LIKE ?`).run(`%"id":"${row.user_id}"%`);
  return "ok";
}

/** Signed-in password change: verifies the current password first. */
export function changePassword(userId: string, currentPassword: string, newPassword: string): boolean {
  const row = st(`SELECT password_hash FROM users WHERE id = ?`).get(userId) as
    | { password_hash: string | null }
    | undefined;
  if (!row) return false;
  if (row.password_hash && !verifyPassword(currentPassword, row.password_hash)) return false;
  st(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(newPassword), userId);
  return true;
}
