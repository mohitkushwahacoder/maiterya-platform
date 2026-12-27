import { NextResponse } from "next/server";
import { totpCode } from "@core/auth/crypto";
import { rateLimit, tooMany } from "@core/http/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/auth/demo-totp — preview-only helper that returns the current
 * TOTP code for the seeded admin demo account. Disabled unless DEMO_MODE is set,
 * so it can never leak a real secret in production.
 */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  if (process.env.DEMO_MODE !== "1") {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Not available.", details: [] } },
      { status: 404 },
    );
  }
  const code = totpCode("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP");
  return NextResponse.json({ code, expiresIn: 30 - (Math.floor(Date.now() / 1000) % 30) });
}
