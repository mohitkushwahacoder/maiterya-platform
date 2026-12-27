import { NextResponse } from "next/server";
import { z } from "zod";
import { createObservation, listObservations, verifyObservation, audit } from "@core/repos/platform";
import { can } from "@core/auth/permissions";
import { rateLimit, tooMany } from "@core/http/rate-limit";
import { parseBody, ok, badRequest } from "@core/http/respond";
import { requireStaff } from "@core/auth/session";

export const dynamic = "force-dynamic";

const observationSchema = z.object({
  indicatorId: z.string().min(1),
  period: z.string().trim().min(3).max(40),
  value: z.number().min(0).max(1e9),
  sourceRef: z.string().trim().min(1).max(120),
});

const verifySchema = z.object({
  decision: z.enum(["verify", "reject"]),
});

function forbidden() {
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message: "Not authorised.", details: [] } },
    { status: 403 },
  );
}

/** GET /api/v1/admin/observations?status= — list / verification queue. */
export async function GET(req: Request) {
  const rl = rateLimit(req, "read");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user) return forbidden();

  const status = new URL(req.url).searchParams.get("status") ?? undefined;
  const typed = status as "submitted" | "verified" | "rejected" | undefined;
  return ok({ observations: listObservations(typed) });
}

/** POST /api/v1/admin/observations — submit an observation (impact.observation.submit). */
export async function POST(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "impact.observation.submit")) return forbidden();

  const parsed = await parseBody(req, observationSchema);
  if ("response" in parsed) return parsed.response;

  const rec = createObservation(
    parsed.data.indicatorId,
    parsed.data.period,
    parsed.data.value,
    parsed.data.sourceRef,
    user,
  );
  if ("error" in rec) return badRequest("Indicator not found.", parsed.requestId);
  audit(user, "observation.submit", "observation", rec.id, `observation ${parsed.data.value} for ${parsed.data.period}`);
  return ok({ observation: rec }, parsed.requestId);
}

/** PUT /api/v1/admin/observations?id= — verify or reject (impact.verify). */
export async function PUT(req: Request) {
  const rl = rateLimit(req, "form");
  if (!rl.ok) return tooMany(rl.retryAfter);

  const user = await requireStaff(req);
  if (!user || !can(user, "impact.verify")) return forbidden();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("Observation id required.");

  const parsed = await parseBody(req, verifySchema);
  if ("response" in parsed) return parsed.response;

  const rec = verifyObservation(id, parsed.data.decision, user);
  if (!rec) return badRequest("Observation not found or already decided.");
  audit(user, `observation.${parsed.data.decision}`, "observation", id, `observation ${id} ${parsed.data.decision}d`);
  return ok({ observation: rec }, parsed.requestId);
}
