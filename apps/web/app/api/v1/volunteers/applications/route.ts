import { NextResponse } from "next/server";
import { volunteerApplicationSchema } from "@core/validation/schemas";
import { repos } from "@core/repos/demo";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/volunteers/applications — public, rate-limited, honeypot-checked (FR-VOL-001). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const parsed = await parseBody(req, volunteerApplicationSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  try {
    const row = await repos().volunteerApplications.create(input);
    return ok({ id: row.id, status: row.status }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}

export function GET() {
  return NextResponse.json(
    { error: { code: "METHOD_NOT_ALLOWED", message: "Use the application form.", details: [] } },
    { status: 405 },
  );
}
