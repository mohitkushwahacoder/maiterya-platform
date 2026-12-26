import { NextResponse } from "next/server";

/* ── Per-route-class rate limiting (docs/12 §7: public forms 5/min/IP, auth 10/min/IP, reads 60/min) ── */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

const LIMITS = {
  form: { limit: 5, windowMs: 60_000 },
  auth: { limit: 10, windowMs: 60_000 },
  read: { limit: 60, windowMs: 60_000 },
} as const;

export type LimitClass = keyof typeof LIMITS;

export function clientKey(req: Request, cls: LimitClass): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "local";
  return `${cls}:${ip}`;
}

export function rateLimit(req: Request, cls: LimitClass): { ok: boolean; retryAfter?: number } {
  const { limit, windowMs } = LIMITS[cls];
  const key = clientKey(req, cls);
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  b.count += 1;
  if (b.count > limit) {
    return { ok: false, retryAfter: Math.ceil((b.resetAt - now) / 1000) };
  }
  return { ok: true };
}

/** Periodic sweep so the map does not grow unbounded. */
if (typeof setInterval === "function" && !(globalThis as Record<string, unknown>).__rlSweep) {
  (globalThis as Record<string, unknown>).__rlSweep = true;
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }, 120_000).unref?.();
}

export function tooMany(retryAfter?: number) {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Too many requests — please wait a moment.", details: [] } },
    { status: 429, headers: retryAfter ? { "Retry-After": String(retryAfter) } : undefined },
  );
}
