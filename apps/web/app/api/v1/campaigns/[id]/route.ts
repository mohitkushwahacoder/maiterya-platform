import { NextResponse } from "next/server";
import { campaignTransitionSchema } from "@core/validation/schemas";
import { transitionCampaign, listCampaigns } from "@core/repos/programs";
import { can } from "@core/auth/permissions";
import { requireStaff } from "@core/auth/session";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest } from "@core/http/respond";

export const dynamic = "force-dynamic";

/** POST /api/v1/campaigns/[id] — lifecycle transition (state machine). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);
  const user = await requireStaff(req);
  if (!user || !can(user, "project.create")) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } }, { status: 403 });
  }
  const { id } = await params;
  const parsed = await parseBody(req, campaignTransitionSchema);
  if ("response" in parsed) return parsed.response;
  const row = transitionCampaign(user, id, parsed.data.to);
  if (!row) return notFound("Campaign not found.", parsed.requestId);
  if ("error" in row) {
    return badRequest("That status change is not allowed (state machine).", parsed.requestId);
  }
  return ok({ campaign: row }, parsed.requestId);
}
