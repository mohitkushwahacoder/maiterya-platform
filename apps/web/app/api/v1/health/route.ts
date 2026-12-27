import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** GET /api/v1/health — liveness + repository mode (sqlite interim | postgres). */
export function GET() {
  return NextResponse.json({
    status: "ok",
    mode: process.env.DATABASE_URL ? "postgres" : "sqlite",
    store: process.env.DATABASE_URL ? "postgres" : (process.env.MAITERYA_DB_FILE || "data/maiterya.db"),
    donationsEnabled: false, // ADR-005: gate is off until metadata exists
    timestamp: new Date().toISOString(),
  });
}
