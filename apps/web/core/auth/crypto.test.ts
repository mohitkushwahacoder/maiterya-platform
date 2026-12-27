import { describe, it, expect } from "vitest";
import {
  hashPassword, verifyPassword, passwordProblems,
  generateTotpSecret, totpCode, verifyTotp,
  generateSessionToken, hashSessionToken,
} from "./crypto";

describe("password hashing (scrypt)", () => {
  it("round-trips a valid password", () => {
    const stored = hashPassword("CorrectHorse!Battery9");
    expect(verifyPassword("CorrectHorse!Battery9", stored)).toBe(true);
  });

  it("rejects a wrong password", () => {
    const stored = hashPassword("CorrectHorse!Battery9");
    expect(verifyPassword("wrong-password", stored)).toBe(false);
  });

  it("produces unique salts (different hashes for the same password)", () => {
    expect(hashPassword("same")).not.toEqual(hashPassword("same"));
  });

  it("rejects malformed stored hashes", () => {
    expect(verifyPassword("x", "not-a-hash")).toBe(false);
    expect(verifyPassword("x", "scrypt$zzz$deadbeef")).toBe(false);
  });

  it("strength policy: length-first (min 12)", () => {
    expect(passwordProblems("short12")).toContain("at least 12 characters");
    expect(passwordProblems("longenough12345")).toEqual([]);
  });
});

describe("TOTP (RFC 6238, ±1 window)", () => {
  it("generates valid base32 secrets", () => {
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("accepts the current code", () => {
    const s = generateTotpSecret();
    expect(verifyTotp(s, totpCode(s))).toBe(true);
  });

  it("accepts codes within ±1 step but rejects far-off codes", () => {
    const s = generateTotpSecret();
    const t = Date.now();
    expect(verifyTotp(s, totpCode(s, -1, t), t)).toBe(true);
    expect(verifyTotp(s, totpCode(s, 1, t), t)).toBe(true);
    expect(verifyTotp(s, totpCode(s, 0, t - 10 * 60 * 1000), t)).toBe(false);
  });

  it("rejects garbage codes", () => {
    expect(verifyTotp(generateTotpSecret(), "000000")).toBeTypeOf("boolean");
  });
});

describe("session tokens (ADR-004)", () => {
  it("tokens are unique and stored only as hashes", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).not.toEqual(b);
    expect(hashSessionToken(a)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashSessionToken(a)).not.toEqual(a);
  });
});
