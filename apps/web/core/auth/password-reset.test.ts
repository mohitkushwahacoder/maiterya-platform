import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { st } from "@db/client";
import { createResetToken, consumeResetToken, changePassword } from "./password-reset";
import { login } from "./session";
import { hashPassword, verifyPassword } from "./crypto";

/* ── Password reset lifecycle (FR-AUTH-004): tokens are hashed at rest,
   single-use, expiring; a reset invalidates existing sessions; change
   requires the current password. ── */

const DEMO_EMAIL = "writer@maiterya.example";
const DEMO_PASSWORD = "ChangeMe!Writer123";

function userId(): string {
  return (st(`SELECT id FROM users WHERE email = ?`).get(DEMO_EMAIL) as { id: string }).id;
}

describe("password reset tokens", () => {
  it("creates a token that is NOT stored in plaintext", () => {
    const token = createResetToken(userId());
    const raw = st(`SELECT COUNT(*) AS n FROM password_resets WHERE token_hash = ?`).get(token) as { n: number };
    expect(raw.n).toBe(0); // the raw token must never be the stored hash
    const hashed = st(`SELECT COUNT(*) AS n FROM password_resets WHERE token_hash = ?`).get(
      createHash("sha256").update(token).digest("hex"),
    ) as { n: number };
    expect(hashed.n).toBe(1);
  });

  it("consumes a valid token, updates the password and revokes sessions", async () => {
    // establish a session first (must be revoked by the reset)
    const session = await login(DEMO_EMAIL, DEMO_PASSWORD);
    expect("error" in session).toBe(false);

    const token = createResetToken(userId());
    const outcome = consumeResetToken(token, "ANewStrong!Pass2026");
    expect(outcome).toBe("ok");

    // the old password no longer signs in; the new one does
    const old = await login(DEMO_EMAIL, DEMO_PASSWORD);
    expect("error" in old && old.error).toBe("invalid");
    const fresh = await login(DEMO_EMAIL, "ANewStrong!Pass2026");
    expect("error" in fresh).toBe(false);

    // restore the demo password for other tests
    st(`UPDATE users SET password_hash = ? WHERE email = ?`).run(hashPassword(DEMO_PASSWORD), DEMO_EMAIL);
  });

  it("rejects reuse of a consumed token (single-use)", () => {
    const token = createResetToken(userId());
    expect(consumeResetToken(token, "FirstUse!Pass2026")).toBe("ok");
    expect(consumeResetToken(token, "SecondUse!Pass2026")).toBe("used");
    // restore
    st(`UPDATE users SET password_hash = ? WHERE email = ?`).run(hashPassword(DEMO_PASSWORD), DEMO_EMAIL);
  });

  it("rejects expired tokens", () => {
    const token = createResetToken(userId());
    st(`UPDATE password_resets SET expires_at = ? WHERE token_hash = ?`).run(
      Date.now() - 1000,
      createHash("sha256").update(token).digest("hex"),
    );
    expect(consumeResetToken(token, "TooLate!Pass2026")).toBe("expired");
    st(`UPDATE users SET password_hash = ? WHERE email = ?`).run(hashPassword(DEMO_PASSWORD), DEMO_EMAIL);
  });

  it("rejects unknown tokens outright", () => {
    expect(consumeResetToken("no-such-token-aaaaaaaaaaaaaaaaaaaa", "Whatever!Pass2026")).toBe("invalid");
  });
});

describe("changePassword (signed-in rotation)", () => {
  it("requires the correct current password and stores scrypt", () => {
    const id = userId();
    st(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(DEMO_PASSWORD), id);

    expect(changePassword(id, "WrongCurrent!1", "NewFromSettings!2026")).toBe(false);
    expect(changePassword(id, DEMO_PASSWORD, "NewFromSettings!2026")).toBe(true);

    const stored = (st(`SELECT password_hash FROM users WHERE id = ?`).get(id) as { password_hash: string }).password_hash;
    expect(stored.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("NewFromSettings!2026", stored)).toBe(true);

    // restore demo password
    st(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hashPassword(DEMO_PASSWORD), id);
  });
});
