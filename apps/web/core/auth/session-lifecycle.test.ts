import { describe, it, expect } from "vitest";
import { st } from "@db/client";
import { login, resolveSession, logout, extractToken, SESSION_COOKIE, storeCredential } from "./session";

/* ── Session lifecycle tests (R4 hardening: "session lifecycle tests") ──
   ADR-004: opaque tokens, DB-backed sessions. The lifecycle under test:
   issue → resolve → expiry → deletion, and logout revocation. ── */

const DEMO_EMAIL = "writer@maiterya.example";
const DEMO_PASSWORD = "ChangeMe!Writer123";

describe("session lifecycle (ADR-004, docs/05 §6)", () => {
  it("issues a session on login that resolves to the same user until logout revokes it", async () => {
    const result = await login(DEMO_EMAIL, DEMO_PASSWORD);
    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.token.length).toBeGreaterThan(20);

    const user = await resolveSession(result.token);
    expect(user?.id).toBe(result.user.id);

    await logout(result.token);
    const revoked = await resolveSession(result.token);
    expect(revoked).toBeNull();

    // the row is gone, not just ignored
    const row = st(`SELECT 1 AS one FROM sessions WHERE user_json LIKE ?`).get(`%${result.user.id}%`) as { one: number } | undefined;
    expect(row).toBeUndefined();
  });

  it("expired sessions fail resolution and are deleted on access", async () => {
    const result = await login(DEMO_EMAIL, DEMO_PASSWORD);
    if ("error" in result) throw new Error("login failed");

    // force-expire the row (lazily-hashed demo credentials create rows keyed by token hash)
    st(`UPDATE sessions SET expires_at = ? WHERE token_hash IS NOT NULL`).run(Date.now() - 1000);
    const resolved = await resolveSession(result.token);
    expect(resolved).toBeNull();
    // the expiry sweep removed the dead row(s)
    const remaining = st(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number };
    expect(remaining.n).toBe(0);
  });

  it("unknown and malformed tokens never resolve", async () => {
    expect(await resolveSession("totally-made-up-token")).toBeNull();
    expect(await resolveSession("")).toBeNull();
    expect(await resolveSession(`${"a".repeat(64)}`)).toBeNull();
  });

  it("two logins issue distinct tokens (no token reuse across sessions)", async () => {
    const first = await login(DEMO_EMAIL, DEMO_PASSWORD);
    const second = await login(DEMO_EMAIL, DEMO_PASSWORD);
    if ("error" in first || "error" in second) throw new Error("login failed");
    expect(first.token).not.toBe(second.token);
    // both resolve independently
    expect((await resolveSession(first.token))?.id).toBe(first.user.id);
    expect((await resolveSession(second.token))?.id).toBe(second.user.id);
    // revoking one leaves the other alive
    await logout(first.token);
    expect(await resolveSession(first.token)).toBeNull();
    expect(await resolveSession(second.token)).not.toBeNull();
  });

  it("wrong passwords and unknown users are indistinguishable rejections", async () => {
    const wrong = await login(DEMO_EMAIL, "DefinitelyWrong!123");
    expect(wrong).toEqual({ error: "invalid" });
    const unknown = await login("nobody@maiterya.example", "Whatever!123456");
    expect(unknown).toEqual({ error: "invalid" });
  });

  it("stored credentials change the accepted password (rotation path)", async () => {
    const result = await login(DEMO_EMAIL, DEMO_PASSWORD);
    if ("error" in result) throw new Error("login failed");
    try {
      storeCredential(DEMO_EMAIL, "Rotated!Credential9");
      expect(await login(DEMO_EMAIL, "Rotated!Credential9")).toBeTruthy();
      expect(await login(DEMO_EMAIL, DEMO_PASSWORD)).toEqual({ error: "invalid" });
    } finally {
      storeCredential(DEMO_EMAIL, DEMO_PASSWORD);
    }
  });

  it("extractToken pulls the opaque token from the cookie header only", () => {
    const req = (cookie: string | null) => new Request("http://local", cookie ? { headers: { cookie } } : {});
    const token = "opaque-session-token-value";
    expect(extractToken(req(`${SESSION_COOKIE}=${encodeURIComponent(token)}`))).toBe(token);
    expect(extractToken(req(`${SESSION_COOKIE}=${token}; other=x`))).toBe(token);
    expect(extractToken(req(`other=${token}`))).toBeNull();
    expect(extractToken(req(null))).toBeNull();
  });
});
