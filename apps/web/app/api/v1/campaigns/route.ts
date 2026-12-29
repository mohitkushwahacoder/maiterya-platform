import { NextResponse } from "next/server";
import { campaignCreateSchema } from "@core/validation/schemas";
import { listCampaigns, createCampaign } from "@core/repos/programs";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, serverError } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** GET /api/v1/campaigns — management list (all states). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  return ok({ campaigns: listCampaigns() });
}

/** POST /api/v1/campaigns — create (project.create class). Starts as draft. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user || !can(user, "project.create")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const parsed = await parseBody(req, campaignCreateSchema);
  if ("response" in parsed) return parsed.response;
  try {
    return ok({ campaign: createCampaign(user, parsed.data) }, parsed.requestId);
  } catch {
    return serverError(parsed.requestId);
  }
}
