import { NextResponse } from "next/server";
import { z } from "zod";
import { repos } from "@core/repos/demo";
import { audit } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, notFound, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const statusSchema = z.object({
  status: z.enum(["new", "in_progress", "responded", "closed"]),
  note: z.string().trim().max(2000).optional().or(z.literal("")),
});

function forbidden() {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
    { status: 403 },
  );
}

/** GET /api/v1/admin/enquiries — queue by type with SLA aging (docs/16 §3.7). */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "enquiry.manage")) return forbidden();

  const rows = await repos().enquiries.listAll();
  const slaDays = 3;
  const enriched = rows.map((r) => {
    const ageDays = Math.floor((Date.now() - new Date(r.submittedAt).getTime()) / 86400000);
    return {
      ...r,
      // PII visible only to enquiry managers on the record view, not list exports
      fromEmail: undefined,
      fromPhone: undefined,
      ageDays,
      slaBreached: ageDays > slaDays && r.status !== "closed" && r.status !== "responded",
    };
  });
  return ok({ enquiries: enriched, slaDays });
}

/** POST /api/v1/admin/enquiries?id= — assign/respond/close with note trail. */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "enquiry.manage")) return forbidden();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return notFound("Enquiry id required.");

  const parsed = await parseBody(req, statusSchema);
  if ("response" in parsed) return parsed.response;

  const row = await repos().enquiries.updateStatus(id, parsed.data.status, parsed.data.note ?? "");
  if (!row) return notFound("Enquiry not found.");
  audit(user, "enquiry.status", "enquiry", id, `enquiry ${id} → ${parsed.data.status}${parsed.data.note ? ` (${parsed.data.note})` : ""}`);
  return ok({ id: row.id, status: row.status }, parsed.requestId);
}
