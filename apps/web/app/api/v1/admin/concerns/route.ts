import { NextResponse } from "next/server";
import { z } from "zod";
import { repos } from "@core/repos/demo";
import { audit } from "@core/repos/platform";
import { can, canOnRecord, inScope } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

/** Concern workflow (docs/06 §6.3): submitted → under_review → needs_info | assigned → action_recorded → closed. */
const CONCERN_TRANSITIONS: Record<string, string[]> = {
  submitted: ["under_review"],
  under_review: ["needs_info", "assigned"],
  needs_info: ["under_review"],
  assigned: ["action_recorded"],
  action_recorded: ["closed"],
  closed: [],
};

const statusSchema = z.object({
  status: z.enum(["submitted", "under_review", "needs_info", "assigned", "action_recorded", "closed"]),
  note: z.string().trim().max(2000).optional().or(z.literal("")),
});

function forbidden() {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
    { status: 403 },
  );
}

/** GET /api/v1/admin/concerns — review queue, scope-filtered (R5):
 * coordinators see concerns from their state/district only. Contact e-mail
 * masked in list view. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "concern.review")) return forbidden();

  const all = await repos().concerns.listAll();
  const rows = all.filter((c) => inScope(user, { scope: { stateId: c.stateId, districtId: c.districtId } }));
  return ok({ concerns: rows });
}

/** POST /api/v1/admin/concerns?id= — advance the workflow with a note. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "concern.review")) return forbidden();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return notFound("Concern id required.");

  const parsed = await parseBody(req, statusSchema);
  if ("response" in parsed) return parsed.response;

  const all = await repos().concerns.listAll();
  const current = all.find((c) => c.id === id);
  if (!current) return notFound("Concern not found.");

  // R5 scope gate: coordinators can only advance concerns inside their geography
  if (!canOnRecord(user, "concern.review", { scope: { stateId: current.stateId, districtId: current.districtId } })) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Your scope does not cover this state/district.", details: [] } },
      { status: 403 },
    );
  }

  const allowed = CONCERN_TRANSITIONS[current.status] ?? [];
  if (!allowed.includes(parsed.data.status)) {
    return badRequest(
      `Cannot move a ${current.status} concern to ${parsed.data.status} (allowed: ${allowed.join(", ") || "none"}).`,
    );
  }

  const row = await repos().concerns.updateStatus(id, parsed.data.status, parsed.data.note ?? "");
  if (!row) return notFound("Concern not found.");
  audit(user, "concern.status", "concern", id, `concern ${current.ticketNo} → ${parsed.data.status}${parsed.data.note ? ` (${parsed.data.note})` : ""}`);
  return ok({ id: row.id, ticketNo: row.ticketNo, status: row.status }, parsed.requestId);
}
