import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** GET /api/v1/health — liveness + repository mode (demo vs postgres). */
export function GET() {
  return NextResponse.json({
    status: "ok",
    mode: process.env.DATABASE_URL ? "postgres" : "demo",
    donationsEnabled: false, // ADR-005: gate is off until metadata exists
    timestamp: new Date().toISOString(),
  });
}
