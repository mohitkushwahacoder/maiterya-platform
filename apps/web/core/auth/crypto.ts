import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/* ── Password hashing (scrypt, salted; FR-AUTH-003) ── */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = parts[1]!;
  const expected = Buffer.from(parts[2]!, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Strength policy: length-first (docs/06 §1.3). */
export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < 12) problems.push("at least 12 characters");
  return problems;
}

/* ── Opaque session tokens (ADR-004): random, hashed at rest ── */

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/* ── One-time tokens (email verification / password reset: FR-AUTH-002/004) ── */

export function generateOneTimeToken(): string {
  return randomBytes(32).toString("base64url");
}

/* ── TOTP (RFC 6238) for admin-class MFA (FR-AUTH-006) ── */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateTotpSecret(): string {
  const buf = randomBytes(20);
  let bits = "";
  for (const byte of buf) bits += byte.toString(2).padStart(8, "0");
  let out = "";
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    out += B32[parseInt(bits.slice(i, i + 5), 2)];
  }
  return out;
}

function b32decode(secret: string): Buffer {
  let bits = "";
  for (const c of secret.toUpperCase().replace(/=+$/, "")) {
    const idx = B32.indexOf(c);
    if (idx < 0) throw new Error("invalid base32");
    bits += idx.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totpCode(secret: string, timeStepOffset = 0, timestamp = Date.now()): string {
  const counter = Math.floor(timestamp / 30000) + timeStepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", b32decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const bin =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return (bin % 1_000_000).toString().padStart(6, "0");
}

/** Verify with ±1 window tolerance. */
export function verifyTotp(secret: string, code: string, timestamp = Date.now()): boolean {
  for (const off of [-1, 0, 1]) {
    if (totpCode(secret, off, timestamp) === code) return true;
  }
  return false;
}
